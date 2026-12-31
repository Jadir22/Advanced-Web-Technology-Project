import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

import { AppShell } from "@/components/layout/app-shell";

import {
  Card,
  Feedback,
  PageHeading,
  StatusBadge,
} from "@/components/ui/lostlink";

import { ApiError } from "@/lib/api";
import { requireUser } from "@/lib/session";

import {
  uuid,
  getUnreadCount,
} from "../data";

import {
  getUnlockContext,
  type PaymentStatus,
  type UnlockContext,
} from "./data";

import {
  startPayment,
  confirmPayment,
} from "./actions";

import PaymentForm from "./payment-form";

export const metadata: Metadata = {
  title: "Match Unlock | LostLink",
};

const assets = "/lostlink/match-details";

const primaryButton =
  "flex min-h-12 items-center justify-center " +
  "rounded-lg bg-[#008F97] px-5 py-3 " +
  "text-center text-sm font-semibold text-white " +
  "hover:bg-[#00777E]";

const secondaryButton =
  "flex min-h-12 items-center justify-center " +
  "rounded-lg border bg-white px-5 py-3 " +
  "text-center text-sm font-semibold hover:bg-muted";

type PageProps = {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{
    step?: string | string[];
  }>;
};

type ResultState =
  | "success"
  | "failed"
  | "cancelled";

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">
        {label}
      </dt>

      <dd className="max-w-[65%] text-right font-semibold wrap-anywhere">
        {value}
      </dd>
    </div>
  );
}

function PrivacyNotice({
  unlocked = false,
}: {
  unlocked?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-[#E8F7F7] p-4">
      <Image
        src={`${assets}/private.svg`}
        alt=""
        width={20}
        height={20}
      />

      <div>
        <h3 className="text-sm font-semibold">
          Private by design
        </h3>

        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {unlocked
            ? "Personal contact information is not automatically shared. Communicate securely through LostLink's in-app chat."
            : "Sensitive report information and in-app chat remain locked until the backend verifies payment."}
        </p>
      </div>
    </div>
  );
}

function Feature({
  title,
  icon,
  unlocked,
}: {
  title: string;
  icon: string;
  unlocked: boolean;
}) {
  return (
    <Card className="grid content-start gap-3 bg-[#F4F9FB]! shadow-none">
      <div className="flex items-center gap-2">
        <Image
          src={`${assets}/${icon}`}
          alt=""
          width={20}
          height={20}
        />

        <h3 className="font-semibold">
          {title}
        </h3>
      </div>

      <div>
        <StatusBadge
          tone={unlocked ? "confirmed" : "neutral"}
        >
          {unlocked ? "Available" : "Locked"}
        </StatusBadge>
      </div>
    </Card>
  );
}

function UnlockOverview({
  context,
  accountId,
}: {
  context: UnlockContext;
  accountId: string;
}) {
  const { match, payment } = context;
  const matchPath = `/matches/${match.id}`;

  const action = startPayment.bind(
    null,
    match.id,
    accountId
  );

  return (
    <>
      <PageHeading
        title="Unlock This Match"
        subtitle="Both participants have confirmed. Complete the match unlock payment to continue."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="grid gap-5">
          <h2 className="border-b pb-4 text-xl font-bold">
            Your Lost Report
          </h2>

          <dl className="grid gap-4">
            <DetailRow
              label="Report"
              value={match.ownReport.title}
            />

            <DetailRow
              label="Report Type"
              value="LOST"
            />

            <DetailRow
              label="Category"
              value={match.counterpart.category}
            />
          </dl>
        </Card>

        <Card className="grid gap-5">
          <h2 className="border-b pb-4 text-xl font-bold">
            Matched Found Report
          </h2>

          <dl className="grid gap-4">
            <DetailRow
              label="Report Type"
              value="FOUND"
            />

            <DetailRow
              label="Category"
              value={match.counterpart.category}
            />

            <DetailRow
              label="Found Date"
              value={new Date(
                `${match.counterpart.eventDate}T00:00:00Z`
              ).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })}
            />

            <DetailRow
              label="Match Score"
              value={`${match.matchScore}%`}
            />
          </dl>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Feature
          title="Detailed Description"
          icon="lock.svg"
          unlocked={false}
        />

        <Feature
          title="In-App Chat"
          icon="lock.svg"
          unlocked={false}
        />

        <Card className="grid content-start gap-3 bg-[#F4F9FB]! shadow-none">
          <h3 className="font-semibold">
            Direct Contact Information
          </h3>

          <p className="text-sm text-muted-foreground">
            Not automatically shared.
          </p>
        </Card>
      </div>

      <Card className="grid gap-5">
        <div className="flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent">
            <Image
              src={`${assets}/check.svg`}
              alt=""
              width={20}
              height={20}
            />
          </div>

          <div>
            <h2 className="text-xl font-bold">
              Both sides confirmed this match
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Payment unlocks private details and chat.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-4 text-sm">
          <span>Owner Confirmation</span>

          <StatusBadge tone="confirmed">
            CONFIRMED
          </StatusBadge>
        </div>

        <div className="flex items-center justify-between gap-3 text-sm">
          <span>Finder Confirmation</span>

          <StatusBadge tone="confirmed">
            CONFIRMED
          </StatusBadge>
        </div>
      </Card>

      <PrivacyNotice />

      <Card className="grid gap-5">
        <div>
          <h2 className="text-xl font-bold">
            Unlock This Match
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Successful payment makes private match details and chat available to both participants.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg bg-[#F4F9FB] p-4">
          <span className="font-semibold">
            Match Unlock Fee
          </span>

          <span className="text-xl font-bold">
            Tk {payment.amount}
          </span>
        </div>

        <ul className="grid gap-2 text-sm text-muted-foreground">
          {[
            "Access to detailed description",
            "Secure in-app chat",
            "One-time payment by the LOST owner",
          ].map(item => (
            <li
              key={item}
              className="flex items-center gap-2"
            >
              <Image
                src={`${assets}/check.svg`}
                alt=""
                width={16}
                height={16}
              />

              {item}
            </li>
          ))}
        </ul>

        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={matchPath}
            className={secondaryButton}
          >
            Back to Match
          </Link>

          <PaymentForm
            action={action}
            label={
              payment.paymentStatus === "PENDING"
                ? "Resume Mock Payment"
                : "Pay Tk 10 — Mock Payment"
            }
          />
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Demonstration payment only. No real money,
          account number, PIN or verification code
          is required.
        </p>
      </Card>
    </>
  );
}

function Checkout({
  matchId,
  accountId,
  payment,
}: {
  matchId: string;
  accountId: string;
  payment: PaymentStatus;
}) {
  if (
    !payment.paymentId ||
    payment.paymentStatus !== "PENDING"
  ) {
    redirect(`/matches/${matchId}/unlock`);
  }

  const path = `/matches/${matchId}/unlock`;

  const action = confirmPayment.bind(
    null,
    matchId,
    accountId,
    payment.paymentId
  );

  return (
    <div className="mx-auto w-full max-w-[520px]">
      <Card className="grid gap-6 overflow-hidden border-t-4 border-t-[#008F97]">
        <div className="flex items-center justify-between gap-3 border-b pb-5">
          <h1 className="text-2xl font-bold text-[#008F97]">
            Mock Checkout
          </h1>

          <StatusBadge tone="neutral">
            DEMO
          </StatusBadge>
        </div>

        <dl className="grid gap-4 rounded-xl bg-[#F4F9FB] p-5">
          <DetailRow
            label="Merchant"
            value="LostLink"
          />

          <DetailRow
            label="Amount"
            value={`Tk ${payment.amount}`}
          />

          <DetailRow
            label="Payment Method"
            value="Mock Payment"
          />

          <DetailRow
            label="Status"
            value="PENDING"
          />
        </dl>

        <div className="grid gap-2">
          <h2 className="text-lg font-semibold">
            Confirm Your Payment
          </h2>

          <p className="text-sm leading-relaxed text-muted-foreground">
            This is a demonstration checkout.
            Confirming sends a mock payment request
            to the LostLink backend.
          </p>
        </div>

        <PaymentForm
          action={action}
          label="Confirm Payment"
        />

        <Link
          href={`${path}?step=failed`}
          className={secondaryButton}
          prefetch={false}
        >
          Simulate Failed Payment
        </Link>

        <Link
          href={`${path}?step=cancelled`}
          prefetch={false}
          className="text-center text-sm font-semibold text-muted-foreground hover:underline"
        >
          Cancel Payment
        </Link>

        <p className="border-t pt-4 text-center text-xs text-muted-foreground">
          No real money will be charged.
        </p>
      </Card>
    </div>
  );
}

function PaymentResult({
  state,
  matchId,
  accountId,
  payment,
}: {
  state: ResultState;
  matchId: string;
  accountId: string;
  payment: PaymentStatus;
}) {
  const matchPath = `/matches/${matchId}`;
  const path = `${matchPath}/unlock`;

  const success = state === "success";
  const failed = state === "failed";

  const title = success
    ? "Payment Successful!"
    : failed
      ? "Payment Failed"
      : "Payment Cancelled";

  const message = success
    ? "Your Tk 10 Match Unlock payment has been verified successfully."
    : failed
      ? "The payment was not completed or could not be verified."
      : "You cancelled the demonstration checkout.";

  const retryAction = startPayment.bind(
    null,
    matchId,
    accountId
  );

  return (
    <div className="mx-auto grid w-full max-w-[800px] gap-3">
      <p className="text-xs text-muted-foreground">
        Potential Matches / Match Unlock / Payment Result
      </p>

      <Card className="grid gap-6">
        <div className="grid justify-items-center gap-3 text-center">
          <div
            className={
              "grid size-12 place-items-center rounded-full " +
              (success
                ? "bg-accent text-[#008F97]"
                : failed
                  ? "bg-[#FCEEEE] text-[#A33C3C]"
                  : "bg-muted text-muted-foreground")
            }
          >
            {success ? (
              <Image
                src={`${assets}/check.svg`}
                alt=""
                width={24}
                height={24}
              />
            ) : (
              <span
                aria-hidden="true"
                className="text-3xl"
              >
                {failed ? "×" : "−"}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold lg:text-3xl">
            {title}
          </h1>

          <p className="text-sm text-muted-foreground">
            {message}
          </p>

          {success && (
            <p className="text-xs font-semibold text-[#008F97]">
              Confirmed by backend payment verification
            </p>
          )}
        </div>

        <dl className="grid gap-4 rounded-xl bg-[#F4F9FB] p-5">
          <DetailRow
            label="Merchant"
            value="LostLink"
          />

          <DetailRow
            label={
              success ? "Amount Paid" : "Amount"
            }
            value={`Tk ${payment.amount}`}
          />

          <DetailRow
            label="Payment Method"
            value="Mock Payment"
          />

          <div className="flex items-center justify-between gap-3">
            <dt className="text-sm text-muted-foreground">
              Checkout Result
            </dt>

            <dd>
              <StatusBadge
                tone={
                  success
                    ? "success"
                    : failed
                      ? "failed"
                      : "neutral"
                }
              >
                {success
                  ? "SUCCESS"
                  : failed
                    ? "FAILED"
                    : "CANCELLED"}
              </StatusBadge>
            </dd>
          </div>

          <DetailRow
            label="Backend Payment Status"
            value={
              payment.paymentStatus ??
              "NOT INITIATED"
            }
          />

          {success && payment.paymentId && (
            <DetailRow
              label="Payment Reference"
              value={payment.paymentId}
            />
          )}
        </dl>

        {success ? (
          <>
            <div className="grid gap-4">
              <h2 className="text-lg font-semibold">
                Your Match Is Now Unlocked
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <Feature
                  title="Detailed Description"
                  icon="unlocked.svg"
                  unlocked
                />

                <Feature
                  title="In-App Chat"
                  icon="chat.svg"
                  unlocked
                />
              </div>
            </div>

            <PrivacyNotice unlocked />

            <div className="grid gap-3 pt-4 sm:grid-cols-2">
              <Link
                href={matchPath}
                prefetch={false}
                className={primaryButton}
              >
                Continue to Unlocked Match
              </Link>

              <Link
                href="/matches"
                className={secondaryButton}
              >
                Back to Potential Matches
              </Link>
            </div>

            <Link
              href="/payments/history"
              className="text-center text-sm font-semibold text-[#008F97] hover:underline"
            >
              View Payment History
            </Link>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3 rounded-lg border bg-[#EEF8FF] p-4">
              <Image
                src={`${assets}/lock.svg`}
                alt=""
                width={20}
                height={20}
              />

              <p className="text-sm leading-relaxed">
                Your match is still locked.
                Detailed description and chat become
                available only after successful
                backend payment verification.
              </p>
            </div>

            <p className="text-xs text-muted-foreground">
              Demo failure and cancellation do not
              change the backend payment record.
              Any pending payment can be resumed.
            </p>

            <div className="grid gap-3 pt-4 sm:grid-cols-2">
              <PaymentForm
                action={retryAction}
                label={
                  failed
                    ? "Retry Payment"
                    : "Try Again"
                }
              />

              <Link
                href={matchPath}
                className={secondaryButton}
              >
                Back to Match
              </Link>
            </div>

            <a
              href={path}
              className="text-center text-sm font-semibold text-[#008F97] hover:underline"
            >
              Refresh Payment Status
            </a>
          </>
        )}
      </Card>
    </div>
  );
}

async function UnlockContent({
  params,
  searchParams,
}: PageProps) {
  await connection();

  const { matchId } = await params;
  const { step } = await searchParams;

  if (!uuid.safeParse(matchId).success) {
    redirect("/matches");
  }

  let user;

  try {
    user = await requireUser("USER");
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401
    ) {
      redirect("/login");
    }

    return (
      <Feedback
        state="error"
        title="Could not verify your session"
      >
        <Link href="/dashboard" className="underline">
          Back to Dashboard
        </Link>
      </Feedback>
    );
  }

  const unread = await getUnreadCount();

  let context: UnlockContext;

  try {
    context = await getUnlockContext(matchId);
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        redirect("/login");
      }

      if ([403, 404, 409].includes(error.status)) {
        redirect(`/matches/${matchId}`);
      }
    }

    return (
      <AppShell
        name={user.name}
        active="/matches"
        unread={unread}
      >
        <Feedback
          state="error"
          title="Could not verify payment status"
        >
          <a
            href={`/matches/${matchId}/unlock`}
            className="underline"
          >
            Refresh and try again
          </a>
        </Feedback>
      </AppShell>
    );
  }

  const { payment } = context;

  let content;

  // Success always comes from verified backend state.
  // URL parameters cannot unlock a match.

  if (
    payment.unlocked &&
    payment.paymentStatus === "SUCCESS"
  ) {
    content = (
      <PaymentResult
        state="success"
        matchId={matchId}
        accountId={user.id}
        payment={payment}
      />
    );
  } else if (
    step === "checkout" &&
    payment.paymentStatus === "PENDING" &&
    payment.paymentId
  ) {
    content = (
      <Checkout
        matchId={matchId}
        accountId={user.id}
        payment={payment}
      />
    );
  } else if (
    step === "cancelled" ||
    payment.paymentStatus === "CANCELLED"
  ) {
    content = (
      <PaymentResult
        state="cancelled"
        matchId={matchId}
        accountId={user.id}
        payment={payment}
      />
    );
  } else if (
    step === "failed" ||
    payment.paymentStatus === "FAILED"
  ) {
    content = (
      <PaymentResult
        state="failed"
        matchId={matchId}
        accountId={user.id}
        payment={payment}
      />
    );
  } else {
    content = (
      <UnlockOverview
        context={context}
        accountId={user.id}
      />
    );
  }

  return (
    <AppShell
      name={user.name}
      active="/matches"
      unread={unread}
    >
      {content}
    </AppShell>
  );
}

export default function MatchUnlockPage(
  props: PageProps
) {
  return (
    <Suspense
      fallback={
        <Feedback
          state="loading"
          title="Loading Match Unlock..."
        />
      }
    >
      <UnlockContent {...props} />
    </Suspense>
  );
}