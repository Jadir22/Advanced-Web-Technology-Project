import "server-only";

import { z } from "zod";
import { ApiError, apiJson } from "@/lib/api";
import {
  uuid,
  matchStatus,
  getMatchPreview,
} from "../data";

export const paymentState = z.enum([
  "PENDING",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
]);

export const paymentResultSchema = z.object({
  id: uuid,
  matchId: uuid,
  amount: z.literal("10.00"),
  currency: z.literal("BDT"),
  provider: z.enum(["MOCK", "BKASH"]),
  status: paymentState,
});

const paymentStatusSchema = z.object({
  matchId: uuid,
  matchStatus,
  amount: z.literal("10.00"),
  currency: z.literal("BDT"),
  unlocked: z.boolean(),
  paymentId: uuid.nullable(),
  paymentStatus: paymentState.nullable(),
});

export async function getPaymentStatus(matchId: string) {
  uuid.parse(matchId);

  const payment = paymentStatusSchema.parse(
    await apiJson(
      `/payments/matches/${matchId}/status`
    )
  );

  if (
    payment.matchId !== matchId ||
    payment.matchStatus !== "CONFIRMED"
  ) {
    throw new ApiError(409, "Match state changed");
  }

  if (
    payment.unlocked !==
    (payment.paymentStatus === "SUCCESS")
  ) {
    throw new Error("Invalid payment state");
  }

  if (
    (payment.paymentStatus === null) !==
    (payment.paymentId === null)
  ) {
    throw new Error("Invalid payment reference");
  }

  return payment;
}

export async function getUnlockContext(matchId: string) {
  uuid.parse(matchId);

  const match = await getMatchPreview(matchId);

  if (!match) {
    throw new ApiError(404, "Match unavailable");
  }

  if (match.ownReport.reportType !== "LOST") {
    throw new ApiError(
      403,
      "Only the LOST owner can pay"
    );
  }

  if (
    match.status !== "CONFIRMED" ||
    !match.lostConfirmed ||
    !match.foundConfirmed
  ) {
    throw new ApiError(
      409,
      "Both participants must confirm"
    );
  }

  const payment = await getPaymentStatus(matchId);

  return { match, payment };
}

export type UnlockContext = Awaited<
  ReturnType<typeof getUnlockContext>
>;

export type PaymentStatus = z.infer<
  typeof paymentStatusSchema
>;