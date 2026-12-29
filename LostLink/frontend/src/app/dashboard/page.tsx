import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { Card, Feedback, PageHeading, ReportActions, StatusBadge } from "@/components/ui/lostlink";
import { dashboard, type Report, type Match } from "./data";

export const metadata: Metadata = { title: "Dashboard | LostLink" };
const date = (value: string) => new Date(value).toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const itemType = (value: Report["reportType"]) => value === "LOST" ? "Lost" : "Found";
const teal = "font-semibold text-[#008F97] hover:underline";

function Icon({ name, size = 23 }: { name: string; size?: number }) {
  return <Image alt="" width={size} height={size} src={`/lostlink/dashboard/${name}.svg`} />;
}

function SectionHeading({ title, href }: { title: string; href: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2 lg:min-h-0">
      <h2 className="text-xl leading-7 font-bold lg:text-[22px]">{title}</h2>
      <Link href={href} prefetch={false} aria-label={"View all " + title}
        className={teal + " flex shrink-0 items-center gap-2 text-sm"}>
        View All <Icon name="ArrowRight" size={16} />
      </Link>
    </div>
  );
}

function Problem({ label }: { label: string }) {
  return (
    <p role="alert" className="p-4 text-sm text-[#A33C3C]">
      Could not load {label}.{" "}
      <a href="/dashboard" className="font-semibold underline">Try again</a>
    </p>
  );
}

function Badge({ row }: { row: Report }) {
  if (row.status === "RESOLVED") return <StatusBadge tone="success">RECOVERED</StatusBadge>;
  if (row.status === "CANCELLED") return <StatusBadge tone="neutral">CLOSED</StatusBadge>;
  if (row.matchSummary.pending) return <StatusBadge tone="confirmed">POTENTIAL MATCH</StatusBadge>;
  return <StatusBadge tone="open">OPEN</StatusBadge>;
}

const columns = "lg:grid-cols-[100fr_310fr_180fr_160fr_200fr_234fr]";
function Recent({ rows }: { rows?: Report[] }) {
  return (
    <section aria-label="My recent reports" className="min-w-0 lg:overflow-hidden lg:rounded-[14px] lg:border lg:shadow-[0_4px_20px_#103c6908]">
      <div className="mb-3 lg:mb-0 lg:relative lg:p-[23px] lg:[&_a]:absolute lg:[&_a]:top-1/2 lg:[&_a]:right-6 lg:[&_a]:-translate-y-1/2">
        <SectionHeading title="My Recent Reports" href="/my-reports" />
        <p className="mt-3 text-[13px] leading-5 text-muted-foreground lg:mt-1.5">Your private lost and found reports, all in one place.</p>
      </div>
      {!rows ? <Problem label="recent reports" /> : !rows.length ?
        <p className="p-5 text-sm text-muted-foreground">No reports yet. Report a lost or found item to get started.</p> :
        <>
          <div aria-hidden="true" className={"hidden h-11 items-center border-y bg-muted px-[23px] text-xs font-semibold text-muted-foreground lg:grid " + columns}>
            <span>Type</span><span>Item</span><span>Area</span><span>Date</span><span>Status</span><span className="text-right">Action</span>
          </div>
          <ul className="grid min-w-0 gap-3 lg:gap-0">
            {rows.map(row => (
              <li key={row.id} className={"grid min-w-0 grid-cols-2 items-center gap-y-2 rounded-[14px] border p-4 text-sm lg:min-h-[68px] lg:rounded-none lg:border-0 lg:border-b lg:px-[23px] lg:py-3 lg:last:border-0 " + columns}>
                <span className={row.reportType === "LOST" ? "text-[#096DB1]" : "text-[#008F97]"}>{itemType(row.reportType)}</span>
                <strong className="col-span-2 pr-3 text-base font-semibold wrap-anywhere lg:col-auto lg:text-sm">{row.title}</strong>
                <span title={row.areaNames.join(", ")} className="pr-2 text-[13px] wrap-anywhere text-muted-foreground lg:text-sm">
                  {row.areaNames[0] || "—"}{row.areaNames.length > 1 && " +" + (row.areaNames.length - 1)}
                </span>
                <time dateTime={row.eventDate} className="text-right text-[13px] text-muted-foreground lg:text-left lg:text-sm">{date(row.eventDate)}</time>
                <span className="col-start-2 row-start-1 justify-self-end lg:col-auto lg:row-auto lg:justify-self-start"><Badge row={row} /></span>
                <Link prefetch={false} aria-label={"View details for " + row.title} href={`/reports/${row.id}`}
                  className={teal + " col-span-2 justify-self-end py-2 lg:col-auto"}>View Details</Link>
              </li>
            ))}
          </ul>
        </>}
    </section>
  );
}

function MatchCard({ item }: { item: Match }) {
  const other = item.counterpart;
  const icon = /wallet|purse/i.test(other.category) ? "Wallet" :
    /gadget|phone/i.test(other.category) ? "Smartphone" : "Link";
  return (
    <Card className="flex min-h-[228px] flex-col justify-between gap-4 lg:p-[23px]!">
      <div className="flex items-center justify-between gap-2">
        <StatusBadge tone="confirmed">{item.matchScore}% MATCH</StatusBadge>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><Icon name="LockKeyhole" size={13} /> Private match</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-muted"><Icon name={icon} size={icon === "Link" ? 23 : 26} /></span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold wrap-anywhere">{other.category}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <Icon name="MapPin" size={14} /> {itemType(other.reportType)} · {date(other.eventDate)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-36">
          <p className="text-xs text-muted-foreground">Your Report:</p>
          <p className="mt-1 text-[13px] font-medium wrap-anywhere">{item.ownReport.title}</p>
        </div>
        <Link prefetch={false} href={`/matches/${item.id}`} className="rounded-lg bg-[#008F97] px-[22px] py-2.5 text-sm font-semibold text-white hover:bg-[#00777E]">Review Match</Link>
      </div>
    </Card>
  );
}

async function Content() {
  const { name, summary, pending, recent, unread, chats } = await dashboard();
  const stats = [
    ["Open Reports", summary?.open, "FileText", "bg-[#EEF8FF]"],
    ["Potential Matches", pending?.total, "Link", "bg-accent"],
    ["Recovered Items", summary?.resolved, "CircleCheck", "bg-[#EAF5EF]"],
  ] as const;
  return (
    <AppShell active="/dashboard" name={name} unread={unread?.unreadCount}>
      <PageHeading title={`Welcome back, ${name.trim().split(/\s+/)[0]}`}
        subtitle="Manage your reports, review potential matches, and reconnect lost items securely."
        actions={<ReportActions />} />
      <section aria-label="Overview">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
          {stats.map(([label, count, icon, color]) => (
            <Card key={label} className="flex min-h-[120px] items-center justify-between gap-1 p-[13px]! last:col-span-2 last:min-h-[100px] lg:min-h-[108px] lg:p-[23px]! lg:last:col-auto lg:last:min-h-[108px]">
              <div className="min-w-0">
                <p className="text-[13px] leading-[18px] font-medium wrap-anywhere text-muted-foreground lg:text-sm">{label}</p>
                <p className="mt-2 text-[30px] leading-9 font-bold wrap-anywhere">{count ?? "—"}</p>
              </div>
              <span className={color + " grid size-[46px] shrink-0 place-items-center rounded-xl"}><Icon name={icon} /></span>
            </Card>
          ))}
        </div>
        {!summary && <Problem label="report totals" />}
        {!unread && <Problem label="notification count" />}
      </section>
      <Recent rows={recent?.reports} />
      <section aria-label="Potential matches" className="grid gap-3 lg:gap-[18px]">
        <SectionHeading title="Potential Matches" href="/matches" />
        {!pending ? <Problem label="potential matches" /> : !pending.matches.length ?
          <Card className="text-sm text-muted-foreground">No potential matches yet.</Card> :
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
            {pending.matches.map(item => <MatchCard key={item.id} item={item} />)}
          </div>}
      </section>
      <section aria-label="Active chats" className="grid gap-3 lg:gap-[18px]">
        <SectionHeading title="Active Chats" href="/chat" />
        {!chats ? <Problem label="active chats" /> : !chats.length ?
          <Card className="text-sm text-muted-foreground">No active chats yet.</Card> :
          chats.map(chat => (
            <Card key={chat.id} className="grid grid-cols-[auto_1fr] items-center gap-3 lg:grid-cols-[auto_1fr_auto_auto] lg:gap-4 lg:p-[23px]!">
              <span className="grid size-12 place-items-center rounded-full bg-accent"><Icon name="MessageCircle" /></span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold wrap-anywhere">{chat.title}</h3>
                  {chat.partner && <span className="rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">{chat.partner}</span>}
                </div>
                <p className="mt-1 truncate text-[13px] text-muted-foreground">{chat.preview}</p>
              </div>
              <time className="text-xs text-muted-foreground max-lg:col-span-2" dateTime={chat.timestamp}>
                {new Date(chat.timestamp).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </time>
              <Link prefetch={false} href={`/chat?conversationId=${chat.id}`} className="rounded-lg border px-5 py-2.5 text-center text-sm font-semibold hover:bg-muted max-lg:col-span-2">Open Chat</Link>
            </Card>
          ))}
      </section>
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="m-auto"><Feedback state="loading" title="Loading dashboard…" /></div>}>
      <Content />
    </Suspense>
  );
}
