import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { Card, Feedback, PageHeading, StatusBadge } from "@/components/ui/lostlink";
import { MAX_PAGE, PAGE_SIZE, potentialMatches, type Match, type SearchParams, type Status } from "./data";

export const metadata: Metadata = { title: "Potential Matches | LostLink" };

const tabs: { label: string; status?: Status }[] = [
  { label: "All" },
  { label: "Pending", status: "PENDING" },
  { label: "Confirmed", status: "CONFIRMED" },
  { label: "Rejected", status: "REJECTED" },
];

function href(status?: Status, page = 1) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return "/matches" + (params.size ? "?" + params.toString() : "");
}

function Icon({ name, size }: { name: string; size: number }) {
  return <Image alt="" src={`/lostlink/dashboard/${name}.svg`} width={size} height={size} />;
}

const typeLabel = (type: "LOST" | "FOUND") => type === "LOST" ? "Lost" : "Found";
const eventDate = (value: string) => new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function statusLabel(item: Match) {
  if (item.status === "CONFIRMED") return "Both sides confirmed";
  if (item.status === "REJECTED") return "Match rejected";
  const own = item.ownReport.reportType === "LOST" ? item.lostConfirmed : item.foundConfirmed;
  const other = item.ownReport.reportType === "LOST" ? item.foundConfirmed : item.lostConfirmed;
  if (own && !other) return "Waiting for other participant";
  if (other && !own) return "Waiting for your confirmation";
  return "Not confirmed yet";
}

function MatchCard({ item }: { item: Match }) {
  const other = item.counterpart;
  const icon = /wallet|purse/i.test(other.category) ? "Wallet" :
    /phone|mobile|gadget/i.test(other.category) ? "Smartphone" : "Link";
  const tone = item.status === "CONFIRMED" ? "confirmed" : item.status === "REJECTED" ? "failed" : "open";
  return (
    <Card className="flex h-full flex-col gap-5 lg:p-[23px]!">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={tone}>{item.matchScore}% MATCH</StatusBadge>
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <Icon name="LockKeyhole" size={13} /> Private match
        </span>
      </div>
      <div className="grid gap-1.5">
        <p className="text-[13px] text-muted-foreground">Your Report</p>
        <h2 className="text-base font-semibold wrap-anywhere">{item.ownReport.title}</h2>
      </div>
      <div className="flex flex-1 items-center gap-4">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-muted">
          <Icon name={icon} size={26} />
        </span>
        <div className="min-w-0 grid gap-1.5">
          <p className="text-[13px] text-muted-foreground">Matched Report</p>
          <h3 className="text-base font-semibold wrap-anywhere lg:text-lg">{typeLabel(other.reportType)} · {other.category}</h3>
          <p className="text-[13px] text-muted-foreground">
            {typeLabel(other.reportType)} Date: <time dateTime={other.eventDate}>{eventDate(other.eventDate)}</time>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
        <div className="min-w-0 flex-1 basis-28">
          <p className="text-[11px] text-muted-foreground">Status</p>
          <p className="mt-1 text-[13px] font-medium wrap-anywhere">{statusLabel(item)}</p>
        </div>
        <Link href={`/matches/${item.id}`} prefetch={false}
          aria-label={`Review Match for ${item.ownReport.title}`}
          className="flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-[#008F97] px-[22px] py-2 text-sm font-semibold text-white hover:bg-[#00777E] max-sm:min-h-[44px]">
          Review Match
        </Link>
      </div>
    </Card>
  );
}

function PrivacyNote() {
  return (
    <aside className="flex items-start gap-3 rounded-[14px] border bg-accent p-4 lg:p-5">
      <Image src="/lostlink/matches/private.svg" alt="" width={20} height={20} />
      <div className="grid gap-1">
        <h2 className="text-sm font-semibold">Private until unlocked</h2>
        <p className="text-[13px] leading-5 text-muted-foreground">
          Only limited structured details are shown here. Full match details and in-app chat remain locked until both sides confirm and the match is unlocked.
        </p>
      </div>
    </aside>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { name, query, result, unread } = await potentialMatches(await searchParams);
  const last = Math.min(MAX_PAGE, Math.max(1, Math.ceil((result?.total ?? 0) / PAGE_SIZE)));
  const paginationLink = "flex min-h-10 items-center rounded-lg border px-4 text-sm font-semibold hover:bg-muted";
  return (
    <AppShell active="/matches" name={name} unread={unread}>
      <PageHeading title="Potential Matches" subtitle="Review private matches generated from your lost and found reports." />
      <section className="grid gap-6" aria-label="Your matches">
        <nav aria-label="Filter matches" className="flex items-center gap-1 overflow-x-auto border-b whitespace-nowrap sm:gap-2">
          {tabs.map(tab => (
            <Link key={tab.label} href={href(tab.status)} prefetch={false} aria-current={tab.status === query.status ? "page" : undefined}
              className="min-h-11 flex flex-1 items-center justify-center border-b-2 border-transparent px-2 text-sm text-muted-foreground hover:text-[#008F97] aria-[current=page]:border-[#00A8AA] aria-[current=page]:font-semibold aria-[current=page]:text-[#008F97] sm:flex-none sm:px-4">
              {tab.label}
            </Link>
          ))}
        </nav>
        {!result ? <Feedback state="error" title="Could not load matches.">
          <a href={href(query.status, query.page)} className="text-sm font-semibold text-[#008F97] underline">Try again</a>
        </Feedback> : query.page > last ? <Feedback state="empty" title="This page is no longer available.">
          <Link href={href(query.status)} prefetch={false} className="text-sm font-semibold text-[#008F97] underline">Return to first page</Link>
        </Feedback> : !result.matches.length ? <Feedback state="empty" title={query.status ? `No ${query.status.toLowerCase()} matches.` : "No potential matches yet."}>
          <p className="text-sm text-muted-foreground">{query.status ? "Try another filter." : "Matches appear here when your lost or found reports have a potential match."}</p>
          <Link href={query.status ? href() : "/my-reports"} prefetch={false} className="text-sm font-semibold text-[#008F97] underline">
            {query.status ? "Show all matches" : "View my reports"}
          </Link>
        </Feedback> : <>
          <ul className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
            {result.matches.map(item => <li key={item.id} className="min-w-0"><MatchCard item={item} /></li>)}
          </ul>
          {last > 1 && <nav aria-label="Match pages" className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Page {query.page} of {last} · {result.total} matches</span>
            <div className="flex gap-2">
              {query.page > 1 ? <Link href={href(query.status, query.page - 1)} prefetch={false} className={paginationLink}>Previous</Link> :
                <span aria-disabled="true" className="flex min-h-10 items-center rounded-lg border px-4 text-sm text-muted-foreground">Previous</span>}
              {query.page < last ? <Link href={href(query.status, query.page + 1)} prefetch={false} className={paginationLink}>Next</Link> :
                <span aria-disabled="true" className="flex min-h-10 items-center rounded-lg border px-4 text-sm text-muted-foreground">Next</span>}
            </div>
          </nav>}
        </>}
        <PrivacyNote />
      </section>
    </AppShell>
  );
}

export default function MatchesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<div className="m-auto"><Feedback state="loading" title="Loading potential matches…" /></div>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
