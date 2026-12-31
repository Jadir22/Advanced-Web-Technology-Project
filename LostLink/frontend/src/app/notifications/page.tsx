import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { Feedback } from "@/components/ui/lostlink";
import { MAX_PAGE, PAGE_SIZE, countSchema, inboxHref, listSchema, type NotificationPage } from "./schema";
import NotificationView from "./notification-view";

export const metadata: Metadata = { title: "Notifications | LostLink" };
type SearchParams = { unreadOnly?: string | string[]; page?: string | string[] };

async function Inbox({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return <Feedback state="error" title="Could not verify your session"><a href="/notifications" className="underline">Try again</a></Feedback>;
  }
  if (user.role === "ADMIN") redirect("/admin/users");

  const { unreadOnly, page: raw } = await searchParams;
  const unreadFilter = unreadOnly === "true";
  const page = typeof raw === "string" && /^[1-9]\d{0,4}$/.test(raw) &&
    Number(raw) <= MAX_PAGE ? Number(raw) : 1;

  const [list, count] = await Promise.allSettled([
    apiJson("/notifications", { query: { page, limit: PAGE_SIZE, unreadOnly: unreadFilter ? true : undefined } }),
    apiJson("/notifications/unread-count"),
  ]);
  // A stale session or inactive account must not display any private data.
  for (const result of [list, count]) {
    if (result.status === "rejected" && result.reason instanceof ApiError) {
      if (result.reason.status === 401) redirect("/login");
      if (result.reason.status === 403) return <Feedback state="error" title="Notification access denied"><a href="/dashboard" className="underline">Go to Dashboard</a></Feedback>;
    }
  }

  let data: NotificationPage | null = null;
  if (list.status === "fulfilled") {
    const parsed = listSchema.safeParse(list.value);
    if (parsed.success && parsed.data.page === page && parsed.data.notifications.length <= parsed.data.total &&
        new Set(parsed.data.notifications.map(row => row.id)).size === parsed.data.notifications.length &&
        (!unreadFilter || parsed.data.notifications.every(row => !row.isRead))) data = parsed.data;
  }
  const unread = count.status === "fulfilled" ? countSchema.safeParse(count.value) : null;
  const unreadCount = unread?.success ? unread.data.unreadCount : null;

  // A read action can remove the last card on an unread page. Return to the
  // last valid page using the backend's new filtered total.
  if (data) {
    const last = Math.min(MAX_PAGE, Math.max(1, Math.ceil(data.total / PAGE_SIZE)));
    if (page > last) redirect(inboxHref(unreadFilter, last));
  }
  // Request-time snapshot, shared by server rendering and client hydration.
  // eslint-disable-next-line react-hooks/purity
  const asOf = Date.now();
  return <NotificationView key={user.id + ":" + unreadFilter + ":" + page} userId={user.id} name={user.name}
    unreadCount={unreadCount} data={data} filter={unreadFilter} page={page} asOf={asOf} />;
}

export default function NotificationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <Suspense fallback={<Feedback state="loading" title="Loading notifications…" />}><Inbox searchParams={searchParams} /></Suspense>;
}
