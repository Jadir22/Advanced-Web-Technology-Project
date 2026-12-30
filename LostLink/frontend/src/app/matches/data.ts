import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";

const status = z.enum(["PENDING", "CONFIRMED", "REJECTED"]);
const reportType = z.enum(["LOST", "FOUND"]);
const count = z.number().int().nonnegative();
const match = z.object({
  id: z.uuid(),
  status,
  matchScore: z.number().min(0).max(100),
  lostConfirmed: z.boolean(),
  foundConfirmed: z.boolean(),
  createdAt: z.iso.datetime(),
  ownReport: z.object({ id: z.uuid(), reportType, title: z.string() }),
  counterpart: z.object({ reportType, category: z.string(), eventDate: z.iso.date() }),
});
export type Match = z.infer<typeof match>;
export type Status = z.infer<typeof status>;
export const PAGE_SIZE = 6;
export const MAX_PAGE = 10000;
const response = z.object({
  matches: z.array(match),
  total: count,
  page: z.number().int().min(1).max(MAX_PAGE),
  limit: z.literal(PAGE_SIZE),
});
export type SearchParams = Record<string, string | string[] | undefined>;
export function filters(params: SearchParams) {
  const parsed = status.safeParse(params.status);
  const raw = params.page;
  const page = typeof raw === "string" && /^\d{1,5}$/.test(raw) &&
    Number(raw) >= 1 && Number(raw) <= MAX_PAGE ? Number(raw) : 1;
  return { status: parsed.success ? parsed.data : undefined, page };
}

async function read<T>(request: () => Promise<unknown>, schema: z.ZodType<T>) {
  try {
    return schema.parse(await request());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return null;
  }
}

export async function potentialMatches(params: SearchParams) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
  if (user.role === "ADMIN") redirect("/admin/users");

  const query = filters(params);
  const [result, unread] = await Promise.all([
    read(() => apiJson("/matches/mine", { query: { ...query, limit: PAGE_SIZE } }), response),
    read(() => apiJson("/notifications/unread-count"), z.object({ unreadCount: count })),
  ]);
  // Never accidentally show a different status/page or contradictory report sides.
  const valid = result && result.page === query.page &&
    result.matches.length <= PAGE_SIZE &&
    result.matches.every(item =>
      (!query.status || item.status === query.status) &&
      item.ownReport.reportType !== item.counterpart.reportType);
  return { name: user.name, query, result: valid ? result : null, unread: unread?.unreadCount };
}
