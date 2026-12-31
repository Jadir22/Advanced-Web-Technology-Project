import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Feedback, PageHeading } from "@/components/ui/lostlink";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { historySchema, PAGE_SIZE, type PaymentHistory } from "./schema";
import { PaymentList } from "./payment-list";

export const metadata: Metadata = { title: "Payment History | LostLink" };

async function History({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await connection();
  const { page: raw } = await searchParams;
  const page = typeof raw === "string" && /^[1-9]\d{0,3}$|^10000$/.test(raw) ? Number(raw) : 1;
  if (raw !== undefined && String(page) !== raw) redirect("/payments/history?page=1");
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return <Feedback state="error" title="Could not verify your session"><a className="underline" href="/payments/history">Try again</a></Feedback>;
  }
  let result: PaymentHistory | undefined;
  try {
    const parsed = historySchema.parse(await apiJson("/payments/history", { query: { page, limit: PAGE_SIZE } }));
    if (parsed.page !== page || parsed.payments.length !== Math.max(0, Math.min(PAGE_SIZE, parsed.total - (page - 1) * PAGE_SIZE))) throw Error("Invalid page");
    result = parsed;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
  }
  if (result && page > Math.max(1, Math.ceil(result.total / PAGE_SIZE))) {
    redirect("/payments/history?page=" + Math.max(1, Math.ceil(result.total / PAGE_SIZE)));
  }
  return <AppShell name={user.name}>
    <PageHeading title="Payment History" subtitle="View your private match-unlock payment records and their current status." />
    {result ? <PaymentList data={result} /> : <Feedback state="error" title="Could not load payments">
      <a className="underline" href={"/payments/history?page=" + page}>Try again</a>
    </Feedback>}
    <section className="rounded-xl border bg-accent px-5 py-5 text-sm text-muted-foreground lg:px-6">
      <h2 className="mb-2 text-base font-semibold text-foreground">About Match Unlock Payments</h2>
      <p>A Tk 10 payment is required only from the LOST owner after both participants confirm a match.</p>
      <p className="mt-1">The FOUND owner never pays. A verified payment unlocks private details and in-app chat for both participants.</p>
      <p className="mt-1 text-[13px]">Only your own payment records appear here. Demo transactions use the Mock payment provider.</p>
    </section>
  </AppShell>;
}

export default function PaymentHistoryPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  return <Suspense fallback={<Feedback state="loading" title="Loading payments…" />}><History searchParams={searchParams} /></Suspense>;
}
