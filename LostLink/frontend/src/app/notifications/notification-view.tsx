"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { ActionButton, Card, Feedback, PageHeading } from "@/components/ui/lostlink";
import {
  MAX_PAGE, PAGE_SIZE, allReadSchema, inboxHref, notificationSchema,
  type Notification, type NotificationPage, type ReadAction,
} from "./schema";

function dateLabel(value: string, asOf: number) {
  const minutes = Math.max(0, Math.floor((asOf - Date.parse(value)) / 60000));
  if (!minutes) return "Just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka",
  });
}

const errors: Record<number, string> = {
  403: "You no longer have permission to access this notification.",
  404: "Notification not found. Refresh your inbox.",
  409: "The notification changed. Refresh your inbox.",
  412: "Your session changed. Reload this page.",
  429: "Too many requests. Please try again later.",
};
const unavailable = "Could not confirm the read action. Refresh the inbox before retrying.";

function NoticeCard({ row, asOf, pending, mark }: {
  row: Notification; asOf: number; pending: boolean; mark: (id: string) => void;
}) {
  return <Card className={"flex min-h-[120px] flex-col justify-between gap-4 rounded-xl p-4! shadow-none lg:flex-row lg:items-center lg:px-[23px]! lg:py-5! " + (row.isRead ? "bg-white" : "bg-muted!")}>
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Image className="shrink-0" src="/lostlink/notifications/notification.svg" alt="" width={44} height={44} />
      <div className="grid min-w-0 gap-[7px]">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="text-base font-semibold wrap-anywhere lg:text-lg">{row.title}</h2>
          {!row.isRead && <><Image className="shrink-0" src="/lostlink/notifications/row-dot.svg" alt="" width={8} height={8} /><span className="sr-only">Unread</span></>}
        </div>
        <p className="text-sm wrap-anywhere text-muted-foreground">{row.body}</p>
        <time dateTime={row.createdAt} title={new Date(row.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} className="text-xs text-muted-foreground">{dateLabel(row.createdAt, asOf)}</time>
      </div>
    </div>
    {(!row.isRead || row.matchId) && <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 lg:shrink-0">
      {!row.isRead && <button type="button" className="min-h-[42px] rounded-lg px-1 text-[13px] font-semibold text-[#008F97] hover:underline disabled:opacity-50" disabled={pending}
        aria-label={`Mark as Read: ${row.title}`} onClick={() => mark(row.id)}>Mark as Read</button>}
      {row.matchId && <Link href={`/matches/${row.matchId}`} prefetch={false} aria-label={`View Match: ${row.title}`}
        className="flex h-[42px] items-center justify-center rounded-lg border bg-white px-[18px] text-sm font-semibold hover:bg-muted">View Match</Link>}
    </div>}
  </Card>;
}

export default function NotificationView({ userId, name, unreadCount, data, filter, page, asOf }: {
  userId: string; name: string; unreadCount: number | null; data: NotificationPage | null;
  filter: boolean; page: number; asOf: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);
  const pending = busy || refreshing;
  async function mark(action: ReadAction) {
    if (lock.current || pending) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-Notification-Account": userId },
        body: JSON.stringify(action), redirect: "error",
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) {
        setError(errors[response.status] ?? unavailable);
        return;
      }
      // Do not decrement count locally. Read-all affects all pages, and the
      // server may have concurrent new notifications. Refresh real list/count.
      const result = await response.json();
      if (action.action === "all") {
        allReadSchema.parse(result);
        setNotice("All notifications marked as read.");
      } else {
        const updated = notificationSchema.parse(result);
        if (updated.id !== action.id || !updated.isRead) throw new Error("Invalid response");
        setNotice("Notification marked as read.");
      }
      startTransition(() => router.refresh());
    } catch {
      setError(unavailable);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const last = Math.min(MAX_PAGE, Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE)));
  const first = data?.notifications.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const end = data?.notifications.length ? Math.min(data.total, first + data.notifications.length - 1) : 0;
  const control = "flex min-h-[42px] items-center justify-center rounded-lg border bg-white px-[18px] text-sm font-semibold";
  return <AppShell name={name} unread={unreadCount ?? 0} notificationsActive>
    <div className="grid gap-5">
      <PageHeading title="Notifications" subtitle="Stay updated on your reports, potential matches, and match confirmations."
        actions={<ActionButton className="h-[42px]! px-[18px]!" disabled={pending || !data || unreadCount === null || unreadCount === 0}
          onClick={() => void mark({ action: "all" })}>Mark All as Read</ActionButton>} />
      <div aria-live="polite" className="flex items-center gap-3 text-sm font-semibold text-[#008F97]">
        {unreadCount !== null ? <>
          {unreadCount > 0 && <Image src="/lostlink/notifications/summary-dot.svg" alt="" width={8} height={8} />}
          <span>{unreadCount} unread notification{unreadCount === 1 ? "" : "s"}</span>
        </> : <span className="text-muted-foreground">Unread count unavailable. <a className="underline" href={inboxHref(filter,page)}>Retry</a></span>}
      </div>
      <nav aria-label="Notification filters" className="flex gap-[30px] border-b pb-5">
        {([{ label: "All Notifications", unreadOnly: false }, { label: "Unread", unreadOnly: true }]).map(tab =>
          <Link key={tab.label} href={inboxHref(tab.unreadOnly)} prefetch={false} aria-current={filter === tab.unreadOnly ? "page" : undefined}
            className="border-b-2 border-transparent pb-3 pt-2.5 text-sm font-medium text-muted-foreground hover:text-[#008F97] aria-[current=page]:border-[#008F97] aria-[current=page]:font-semibold aria-[current=page]:text-[#008F97]">
            {tab.label}
          </Link>)}
      </nav>
      {notice && <p role="status" className="text-sm font-medium text-[#267D60]">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border px-4 py-3 text-sm text-[#A33C3C]">{error}{" "}<a href={inboxHref(filter,page)} className="font-semibold underline">Refresh inbox</a></p>}
      <section aria-label="Notification list" aria-busy={pending} className="grid gap-[14px]">
        {!data ? <Feedback state="error" title="Could not load notifications"><a href={inboxHref(filter,page)} className="font-semibold text-[#008F97] underline">Try again</a></Feedback> :
          !data.notifications.length ? <Feedback state="empty" title={filter ? "No unread notifications" : "No notifications yet"}>
            {filter ? <Link href="/notifications" prefetch={false} className="font-semibold text-[#008F97] underline">View all notifications</Link> : <p className="text-sm text-muted-foreground">Updates about your reports and matches will appear here.</p>}
          </Feedback> :
          <ul className="grid min-w-0 gap-[14px]">
            {data.notifications.map(row => <li key={row.id} className="min-w-0"><NoticeCard row={row} asOf={asOf} pending={pending} mark={id => void mark({ action: "read", id })} /></li>)}
          </ul>}
      </section>
      {data && data.total > 0 && <nav aria-label="Notification pages" className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">Showing {first}–{end} of {data.total} notifications</p>
        <div className="flex items-center gap-3">
          {page > 1 ? <Link prefetch={false} href={inboxHref(filter,page-1)} className={control + " hover:bg-muted"}>Previous</Link> :
            <span aria-disabled="true" className={control + " text-muted-foreground"}>Previous</span>}
          <span aria-current="page" className="grid h-[42px] min-w-[42px] place-items-center rounded-lg bg-accent px-2 text-sm font-semibold text-[#008F97]">{page}</span>
          {page < last ? <Link prefetch={false} href={inboxHref(filter,page+1)} className={control + " hover:bg-muted"}>Next</Link> :
            <span aria-disabled="true" className={control + " text-muted-foreground"}>Next</span>}
        </div>
      </nav>}
      <aside className="grid gap-[7px] rounded-xl border bg-accent px-5 py-5 lg:px-6">
        <h2 className="font-semibold">Private by design</h2>
        <p className="text-sm text-muted-foreground">Notifications are private and relate only to your own reports and matches.</p>
        <p className="text-[13px] text-muted-foreground">A confirmed match is not unlocked until the LOST owner&apos;s payment is verified.</p>
      </aside>
    </div>
  </AppShell>;
}
