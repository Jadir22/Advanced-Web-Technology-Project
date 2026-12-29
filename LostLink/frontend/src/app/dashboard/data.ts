import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";

const count = z.number().int().nonnegative();
const type = z.enum(["LOST", "FOUND"]);
const report = z.object({
  id: z.uuid(), title: z.string(), reportType: type, eventDate: z.iso.date(),
  status: z.enum(["OPEN", "RESOLVED", "CANCELLED"]),
  areaNames: z.array(z.string()), matchSummary: z.object({ pending: count }),
});
const match = z.object({
  id: z.uuid(), matchScore: z.number().min(0).max(100), status: z.literal("PENDING"),
  ownReport: z.object({ title: z.string(), reportType: type }),
  counterpart: z.object({ category: z.string(), eventDate: z.iso.date(), reportType: type }),
});
const chat = z.object({ id: z.uuid(), matchId: z.uuid(), createdAt: z.iso.datetime() });
const history = z.object({
  messages: z.array(z.object({ conversationId: z.uuid(), content: z.string(), createdAt: z.iso.datetime() })),
  total: count,
});
export type Report = z.infer<typeof report>;
export type Match = z.infer<typeof match>;

async function read<T>(path: string, schema: z.ZodType<T>, query?: Record<string, string | number>) {
  try {
    return schema.parse(await apiJson(path, { query }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    // Preserve other sections when one API fails. Never display upstream errors.
    return null;
  }
}

async function activeChat() {
  // Nest returns only unlocked conversations, newest creation first.
  const conversations = await read("/chat/conversations", z.array(chat));
  if (!conversations) return null;
  const current = conversations[0];
  if (!current) return [];
  const path = "/chat/conversations/" + current.id + "/messages";
  const [details, first] = await Promise.all([
    read("/matches/mine", z.object({ matches: z.array(z.object({
      id: z.uuid(), status: z.literal("CONFIRMED"),
      ownReport: z.object({ title: z.string(), reportType: type }),
    })) }), { matchId: current.matchId }),
    read(path, history, { page: 1, limit: 1 }),
  ]);
  // History is oldest first. Fetch only the final message if necessary.
  if (!first) return null;
  const last = first.total > 1 ? await read(path, history, { page: first.total, limit: 1 }) : first;
  const message = last?.messages[0];
  if (!last || (first.total && !message) || (message && message.conversationId !== current.id)) return null;
  const own = details?.matches.find((item) => item.id === current.matchId)?.ownReport;
  return [{
    id: current.id, title: own?.title ?? "Private conversation",
    partner: own ? (own.reportType === "LOST" ? "Finder" : "Owner") : null,
    preview: message ? message.content.slice(0, 140) : "No messages yet",
    timestamp: message?.createdAt ?? current.createdAt,
  }];
}

export async function dashboard() {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
  if (user.role === "ADMIN") redirect("/admin/users");
  const [summary, recent, pending, unread, chats] = await Promise.all([
    read("/my-reports/summary", z.object({ open: count, resolved: count })),
    read("/my-reports", z.object({ reports: z.array(report) }), { page: 1, limit: 3 }),
    read("/matches/mine", z.object({ matches: z.array(match), total: count }),
      { status: "PENDING", page: 1, limit: 2 }),
    read("/notifications/unread-count", z.object({ unreadCount: count })),
    activeChat(),
  ]);
  return { name: user.name, summary, recent, pending, unread, chats };
}
