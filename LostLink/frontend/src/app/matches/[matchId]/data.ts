
import "server-only";
import { z } from "zod";
import { apiJson } from "@/lib/api";

export const uuid = z.uuid();

export const matchStatus = z.enum([
  "PENDING",
  "CONFIRMED",
  "REJECTED",
]);

const reportType = z.enum(["LOST", "FOUND"]);

const previewSchema = z.object({
  id: uuid,
  status: matchStatus,
  matchScore: z.number().min(0).max(100),
  lostConfirmed: z.boolean(),
  foundConfirmed: z.boolean(),
  createdAt: z.iso.datetime(),
  ownReport: z.object({
    id: uuid,
    title: z.string(),
    reportType,
  }),
  counterpart: z.object({
    reportType,
    category: z.string(),
    eventDate: z.iso.date(),
  }),
});

const previewResponse = z.object({
  matches: z.array(previewSchema).max(1),
  total: z.number().int().min(0).max(1),
  page: z.literal(1),
  limit: z.literal(1),
});

const reportSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string(),
  reportType,
  eventDate: z.iso.date(),
  areas: z.array(
    z.object({
      areaName: z.string(),
      specificPlace: z.string().nullable(),
    })
  ),
  attributes: z.array(
    z.object({
      fieldKey: z.string(),
      value: z.string(),
    })
  ),
});

const paymentSchema = z.object({
  matchId: uuid,
  matchStatus,
  amount: z.literal("10.00"),
  currency: z.literal("BDT"),
  unlocked: z.boolean(),
  paymentStatus: z.enum([
    "PENDING",
    "SUCCESS",
    "FAILED",
    "CANCELLED",
  ]).nullable(),
});

const unlockedSchema = z.object({
  matchId: uuid,
  reportId: uuid,
  title: z.string(),
  description: z.string(),
});

export const decisionSchema = z.object({
  matchId: uuid,
  status: matchStatus,
  lostConfirmed: z.boolean(),
  foundConfirmed: z.boolean(),
});

export type MatchPreview = z.infer<typeof previewSchema>;

export async function getMatchPreview(matchId: string) {
  uuid.parse(matchId);

  const result = previewResponse.parse(
    await apiJson("/matches/mine", {
      query: {
        matchId,
        page: 1,
        limit: 1,
      },
    })
  );

  if (result.total !== result.matches.length) {
    throw new Error("Invalid match list");
  }

  const match = result.matches[0];

  if (!match) return null;

  if (
    match.id !== matchId ||
    match.ownReport.reportType ===
      match.counterpart.reportType ||
    (match.status === "CONFIRMED" &&
      !(match.lostConfirmed && match.foundConfirmed)) ||
    (match.status === "PENDING" &&
      match.lostConfirmed && match.foundConfirmed)
  ) {
    throw new Error("Invalid match response");
  }

  return match;
}

export async function getMatchDetails(matchId: string) {
  const match = await getMatchPreview(matchId);

  if (!match) return null;

  const [own, payment] = await Promise.all([
    apiJson(`/reports/${match.ownReport.id}`)
      .then(value => reportSchema.parse(value)),

    apiJson(`/payments/matches/${matchId}/status`)
      .then(value => paymentSchema.parse(value)),
  ]);

  if (
    own.id !== match.ownReport.id ||
    own.reportType !== match.ownReport.reportType ||
    payment.matchId !== matchId ||
    payment.matchStatus !== match.status
  ) {
    throw new Error("Match state changed. Refresh the page.");
  }

  let unlocked: z.infer<typeof unlockedSchema> | null = null;

  // Protected information is fetched only after
  // the backend verifies confirmation and payment.
  if (
    match.status === "CONFIRMED" &&
    match.lostConfirmed &&
    match.foundConfirmed &&
    payment.unlocked &&
    payment.paymentStatus === "SUCCESS"
  ) {
    const detail = unlockedSchema.parse(
      await apiJson(
        `/payments/matches/${matchId}/unlocked-details`
      )
    );

    if (
      detail.matchId !== matchId ||
      detail.reportId === own.id
    ) {
      throw new Error("Invalid unlocked details");
    }

    unlocked = detail;
  }

  return { match, own, payment, unlocked };
}

export async function getUnreadCount() {
  try {
    const result = z.object({
      unreadCount: z.number().int().nonnegative(),
    }).parse(
      await apiJson("/notifications/unread-count")
    );

    return result.unreadCount;
  } catch {
    return 0;
  }
}
