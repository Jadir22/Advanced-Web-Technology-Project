import { z } from "zod";

export const PAGE_SIZE = 6;
export const MAX_PAGE = 10000;
const count = z.number().int().nonnegative();
export const notificationSchema = z.object({
  id: z.uuid(),
  type: z.enum(["MATCH_FOUND", "MATCH_CONFIRMED", "PAYMENT_SUCCESS", "NEW_MESSAGE", "SYSTEM"]),
  title: z.string().min(1),
  body: z.string().min(1),
  matchId: z.uuid().nullable(),
  isRead: z.boolean(),
  readAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
}).refine(row => row.isRead === (row.readAt !== null), "Invalid read state");

export const listSchema = z.object({
  notifications: z.array(notificationSchema).max(PAGE_SIZE),
  total: count,
  page: z.number().int().min(1).max(MAX_PAGE),
  limit: z.literal(PAGE_SIZE),
});
export const countSchema = z.object({ unreadCount: count });
export const allReadSchema = z.object({ updatedCount: count });
export const actionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read"), id: z.uuid() }),
  z.strictObject({ action: z.literal("all") }),
]);
export type Notification = z.infer<typeof notificationSchema>;
export type NotificationPage = z.infer<typeof listSchema>;
export type ReadAction = z.infer<typeof actionSchema>;

export function inboxHref(unreadOnly: boolean, page = 1) {
  const query = new URLSearchParams();
  if (unreadOnly) query.set("unreadOnly", "true");
  if (page > 1) query.set("page", String(page));
  return "/notifications" + (query.size ? "?" + query.toString() : "");
}
