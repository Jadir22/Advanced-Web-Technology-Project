import Link from "next/link";
import { Feedback, StatusBadge } from "@/components/ui/lostlink";
import { type Payment, type PaymentHistory } from "./schema";

const status = {
  PENDING: { label: "Pending", tone: "pending" },
  SUCCESS: { label: "Successful", tone: "success" },
  FAILED: { label: "Failed", tone: "failed" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
} as const;
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
});
const time = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka",
});
const short = (value: string) => value.length > 14 ? value.slice(0, 8) + "…" + value.slice(-4) : value;
const href = (page: number) => "/payments/history?page=" + page;
const navStyle = "inline-flex min-h-10 items-center justify-center rounded-lg border bg-muted px-4 text-sm font-medium hover:bg-accent";
const linkStyle = "inline-flex min-h-10 items-center justify-center rounded-lg border bg-white px-4 text-sm font-semibold hover:bg-muted";

function MatchLink({ id }: { id: string }) {
  return <Link href={"/matches/" + id} prefetch={false} className={linkStyle}>View Match<span className="sr-only"> {id}</span></Link>;
}

function Status({ payment }: { payment: Payment }) {
  const value = status[payment.status];
  return <StatusBadge tone={value.tone}>{value.label}</StatusBadge>;
}

function DateValue({ value }: { value: string }) {
  return <time dateTime={value} className="block whitespace-nowrap">{date.format(new Date(value))}
    <span className="mt-1.5 block text-xs text-muted-foreground">{time.format(new Date(value))}</span>
  </time>;
}

function Amount({ payment }: { payment: Payment }) {
  return <span className="whitespace-nowrap font-semibold">{payment.currency === "BDT" ? "Tk" : payment.currency} {payment.amount}</span>;
}

function Ref({ value }: { value: string | null }) {
  return value ? <span title={value} aria-label={value} className="wrap-anywhere">{short(value)}</span> : <span aria-label="Not assigned">—</span>;
}

function MobileCard({ payment }: { payment: Payment }) {
  return <li className="grid gap-4 rounded-[14px] border p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <DateValue value={payment.createdAt} /><Status payment={payment} />
    </div>
    <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-x-2 gap-y-3 border-t pt-4 [&_dt]:text-muted-foreground [&_dd]:text-right">
      <dt>Match Reference</dt><dd><Ref value={payment.matchId} /></dd>
      <dt>Transaction ID</dt><dd><Ref value={payment.transactionId} /></dd>
      <dt>Provider</dt><dd>{payment.provider === "MOCK" ? "Mock" : "bKash"}</dd>
      <dt>Amount</dt><dd><Amount payment={payment} /></dd>
    </dl>
    <MatchLink id={payment.matchId} />
  </li>;
}

export function PaymentList({ data }: { data: PaymentHistory }) {
  const { payments, page, limit, total } = data;
  const start = payments.length ? (page - 1) * limit + 1 : 0;
  const end = start ? start + payments.length - 1 : 0;
  const last = Math.max(1, Math.ceil(total / limit));
  return <section aria-label="Your Payments" className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">Your Payments</h2>
      <StatusBadge tone="confirmed">Private records</StatusBadge>
    </div>
    {payments.length ? <>
      <div className="hidden overflow-hidden rounded-xl border lg:block">
        <table className="w-full table-fixed text-sm">
          <thead className="bg-muted text-left text-xs font-semibold text-muted-foreground">
            <tr>{["Created Date", "Match Reference", "Transaction ID", "Provider", "Amount", "Status", "Action"].map((name, index) =>
              <th key={name} scope="col" className="px-4 py-5" style={{ width: [16, 15, 21, 10, 10, 12, 16][index] + "%" }}>{name}</th>)}</tr>
          </thead>
          <tbody>{payments.map(payment => <tr key={payment.id} className="border-t">
            <td className="px-4 py-4"><DateValue value={payment.createdAt} /></td>
            <td className="px-4 py-4"><Ref value={payment.matchId} /></td>
            <td className="px-4 py-4 text-xs text-muted-foreground"><Ref value={payment.transactionId} /></td>
            <td className="px-4 py-4">{payment.provider === "MOCK" ? "Mock" : "bKash"}</td>
            <td className="px-4 py-4"><Amount payment={payment} /></td>
            <td className="px-4 py-4"><Status payment={payment} /></td>
            <td className="px-4 py-4"><MatchLink id={payment.matchId} /></td>
          </tr>)}</tbody>
        </table>
      </div>
      <ul aria-label="Mobile payment records" className="grid gap-3 lg:hidden">{payments.map(payment => <MobileCard key={payment.id} payment={payment} />)}</ul>
    </> : <Feedback state="empty" title="No payments yet">Your match-unlock payments will appear here.</Feedback>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" role="status">Showing {start}–{end} of {total} payments</p>
      <nav aria-label="Payment pages" className="flex flex-wrap gap-2">
        {page > 1 ? <Link className={navStyle} href={href(page - 1)} prefetch={false}>Previous</Link> : <span aria-disabled="true" className={navStyle + " opacity-60"}>Previous</span>}
        <span aria-current="page" aria-label={"Page " + page} className="grid min-h-10 min-w-10 place-items-center rounded-lg bg-accent px-2 text-sm font-semibold text-[#008F97]">{page}</span>
        {page < last && page < 10000 ? <Link className={navStyle} href={href(page + 1)} prefetch={false}>Next</Link> : <span aria-disabled="true" className={navStyle + " opacity-60"}>Next</span>}
      </nav>
    </div>
  </section>;
}
