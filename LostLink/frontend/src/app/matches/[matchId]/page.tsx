
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import {
  Card,
  Feedback,
  StatusBadge,
} from "@/components/ui/lostlink";

import { ApiError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import {
  uuid,
  getMatchDetails,
  getUnreadCount,
} from "./data";
import { recordDecision } from "./actions";
import DecisionForm from "./decision-form";

export const metadata: Metadata = {
  title: "Match Details | LostLink",
};

const secondaryButton =
  "flex min-h-11 items-center justify-center rounded-lg " +
  "border bg-white px-5 py-2 text-sm font-semibold hover:bg-muted";

const primaryButton =
  "flex min-h-11 items-center justify-center rounded-lg " +
  "bg-[#008F97] px-5 py-2 text-sm font-semibold text-white " +
  "hover:bg-[#00777E]";

const assets = "/lostlink/match-details";

function formatDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString(
    "en-GB",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }
  );
}

function formatLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, char => char.toUpperCase());
}

function BackLink() {
  return (
    <Link
      href="/matches"
      className={secondaryButton}
    >
      Back to Potential Matches
    </Link>
  );
}

function ReportCard({
  title,
  rows,
  description,
  descriptionNote,
}: {
  title: string;
  rows: [string, string][];
  description?: string;
  descriptionNote?: string;
}) {
  return (
    <Card className="flex flex-col p-0! lg:p-0!">
      <h2 className="border-b p-6 text-xl font-bold lg:text-[22px]">
        {title}
      </h2>

      <dl className="grid flex-1 content-start gap-5 p-6">
        {rows.map(([label, value], index) => (
          <div
            key={index}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"
          >
            <dt className="text-[13px] text-muted-foreground">
              {label}
            </dt>

            <dd className="text-sm font-medium wrap-anywhere">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>

      {description !== undefined && (
        <div className="grid gap-3 border-t p-6">
          <h3 className="text-sm font-semibold">
            Detailed Description
          </h3>

          <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>

          {descriptionNote && (
            <p className="text-xs text-[#008F97]">
              {descriptionNote}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function FeatureCard({
  title,
  status,
  description,
  icon = "lock.svg",
  width = 16,
  height = 18,
  available = false,
}: {
  title: string;
  status: string;
  description: string;
  icon?: string;
  width?: number;
  height?: number;
  available?: boolean;
}) {
  return (
    <Card className="grid min-h-40 content-start gap-3.5 bg-[#F6FAFC]! shadow-none">
      <div className="flex items-center gap-2.5">
        <Image
          src={`${assets}/${icon}`}
          alt=""
          width={width}
          height={height}
        />
        <h3 className="font-semibold">{title}</h3>
      </div>

      <span
        className={
          "w-fit rounded-full border bg-white px-2.5 py-1 text-[11px] " +
          (available
            ? "text-[#008F97]"
            : "text-muted-foreground")
        }
      >
        {status}
      </span>

      <p className="text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </Card>
  );
}

function ConfirmationStatus({
  lostConfirmed,
  foundConfirmed,
  isLost,
}: {
  lostConfirmed: boolean;
  foundConfirmed: boolean;
  isLost: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex items-center justify-between gap-2 rounded-lg border bg-white p-4 text-sm">
        <span>Owner Confirmation {isLost && "(You)"}</span>
        <StatusBadge
          tone={lostConfirmed ? "confirmed" : "pending"}
        >
          {lostConfirmed ? "CONFIRMED" : "PENDING"}
        </StatusBadge>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-lg border bg-white p-4 text-sm">
        <span>Finder Confirmation {!isLost && "(You)"}</span>
        <StatusBadge
          tone={foundConfirmed ? "confirmed" : "pending"}
        >
          {foundConfirmed ? "CONFIRMED" : "PENDING"}
        </StatusBadge>
      </div>
    </div>
  );
}

type PageProps = {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ error?: string }>;
};

const errors: Record<string, string> = {
  invalid: "Invalid match decision.",
  access: "You cannot perform this action.",
  changed: "The match has changed. Review its current status.",
  failed: "Could not verify the action. Review the current status before retrying.",
};

async function Content({
  params,
  searchParams,
}: PageProps) {
  await connection();

  let user;

  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect("/login");
    }

    return (
      <Feedback state="error" title="Could not verify your session">
        <BackLink />
      </Feedback>
    );
  }

  if (user.role === "ADMIN") redirect("/admin/users");

  const { matchId } = await params;
  const { error } = await searchParams;

  const unread = await getUnreadCount();

  if (!uuid.safeParse(matchId).success) {
    return (
      <AppShell name={user.name} active="/matches" unread={unread}>
        <Feedback state="error" title="Invalid match reference">
          <BackLink />
        </Feedback>
      </AppShell>
    );
  }

  const path = `/matches/${matchId}`;

  let result;

  try {
    result = await getMatchDetails(matchId);
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 401
    ) {
      redirect("/login");
    }

    return (
      <AppShell name={user.name} active="/matches" unread={unread}>
        <Feedback state="error" title="Could not load match details">
          <a href={path} className="underline">
            Refresh page
          </a>
          <BackLink />
        </Feedback>
      </AppShell>
    );
  }

  if (!result) {
    return (
      <AppShell name={user.name} active="/matches" unread={unread}>
        <Feedback state="empty" title="Match not available">
          <BackLink />
        </Feedback>
      </AppShell>
    );
  }

  const {
    match,
    own,
    payment,
    unlocked,
  } = result;

  const isLost = own.reportType === "LOST";

  const ownConfirmed = isLost
    ? match.lostConfirmed
    : match.foundConfirmed;

  const confirmed =
    match.status === "CONFIRMED" &&
    match.lostConfirmed &&
    match.foundConfirmed;

  const rejected = match.status === "REJECTED";

  const canDecide =
    match.status === "PENDING" && !ownConfirmed;

  const ownRows: [string, string][] = [
    ["Title", own.title],
    ["Category", match.counterpart.category],

    ...own.attributes.map(
      (attribute): [string, string] => [
        formatLabel(attribute.fieldKey),
        attribute.value,
      ]
    ),

    [
      isLost ? "Possible Area(s)" : "Area",
      own.areas.map(area => area.areaName).join(", "),
    ],

    [
      isLost ? "Lost Date" : "Found Date",
      formatDate(own.eventDate),
    ],
  ];

  const counterpartRows: [string, string][] = [
    ["Title", unlocked?.title ?? "Private until unlocked"],
    ["Category", match.counterpart.category],
    [
      isLost ? "Found Date" : "Lost Date",
      formatDate(match.counterpart.eventDate),
    ],
  ];

  const title = unlocked
    ? "Unlocked Match Details"
    : "Potential Match Details";

  const subtitle = unlocked
    ? "Both participants confirmed this match and payment has been verified."
    : rejected
      ? "This match has been rejected."
      : confirmed
        ? "Both participants have confirmed this match."
        : ownConfirmed
          ? "Waiting for the other participant to confirm."
          : "Review the limited information before confirming whether this could be the same item.";

  return (
    <AppShell
      name={user.name}
      active="/matches"
      unread={unread}
    >
      {/* Page heading */}
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight lg:text-[30px]">
            {title}
          </h1>

          <StatusBadge tone="confirmed">
            {match.matchScore}% MATCH
          </StatusBadge>

          {confirmed && (
            <StatusBadge tone="confirmed">
              BOTH CONFIRMED
            </StatusBadge>
          )}

          {confirmed && !unlocked && (
            <StatusBadge tone="pending">
              AWAITING PAYMENT
            </StatusBadge>
          )}

          {unlocked && (
            <StatusBadge tone="success">
              MATCH UNLOCKED
            </StatusBadge>
          )}

          {rejected && (
            <StatusBadge tone="failed">
              REJECTED
            </StatusBadge>
          )}
        </div>

        <p className="text-[15px] leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      </section>

      {error && errors[error] && (
        <p
          role="alert"
          className="rounded-lg border p-4 text-sm text-[#A33C3C]"
        >
          {errors[error]}
        </p>
      )}

      {/* Confirmed but awaiting payment */}
      {confirmed && !unlocked && (
        <Card className="grid gap-5 bg-muted! shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">
              {isLost
                ? "Unlock Your Match"
                : "Waiting for Owner's Payment"}
            </h2>

            {!isLost && (
              <StatusBadge tone="confirmed">
                No payment required from you
              </StatusBadge>
            )}
          </div>

          <p className="text-sm text-muted-foreground">
            {isLost
              ? "Complete the Tk 10 match unlock to access private details and chat."
              : "You are the finder. Only the LOST owner needs to pay Tk 10 to unlock this match."}
          </p>

          <ConfirmationStatus
            lostConfirmed={match.lostConfirmed}
            foundConfirmed={match.foundConfirmed}
            isLost={isLost}
          />

          <div className="flex flex-wrap gap-10">
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                Owner Payment Status
              </p>
              <StatusBadge tone="pending">
                {payment.paymentStatus ?? "Awaiting payment"}
              </StatusBadge>
            </div>

            <div>
              <p className="mb-1 text-xs text-muted-foreground">
                Your Payment
              </p>
              <p className="text-xl font-bold text-[#008F97]">
                Tk {isLost ? payment.amount : "0.00"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {isLost && (
              <Link
                href={`${path}/unlock`}
                prefetch={false}
                className={primaryButton}
              >
                Continue to Match Unlock
              </Link>
            )}

            <a href={path} className={isLost ? secondaryButton : primaryButton}>
              Check Payment Status
            </a>

            <BackLink />
          </div>
        </Card>
      )}

      {/* Report comparison */}
      <section className="grid gap-6 lg:grid-cols-2">
        <ReportCard
          title={`Your ${isLost ? "Lost" : "Found"} Report`}
          rows={ownRows}
          description={unlocked ? own.description : undefined}
          descriptionNote="Your own report description."
        />

        <ReportCard
          title={`Matched ${isLost ? "Found" : "Lost"} Report`}
          rows={counterpartRows}
          description={unlocked?.description}
          descriptionNote="Visible after verified Match Unlock."
        />
      </section>

      {/* Access state */}
      {unlocked ? (
        <section className="grid gap-5">
          <h2 className="text-xl font-bold">
            Your Match Is Unlocked
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <FeatureCard
              title="Detailed Description"
              status="Unlocked"
              icon="unlocked.svg"
              width={18}
              height={18}
              available
              description="You can now review the matched item's detailed description."
            />

            <FeatureCard
              title="In-App Chat"
              status="Available"
              icon="chat.svg"
              available
              description="Start a private conversation to verify ownership and coordinate the return."
            />
          </div>
        </section>
      ) : (
        <section className="grid gap-5 md:grid-cols-3">
          <FeatureCard
            title="Detailed Description"
            status="Locked"
            description="Detailed information becomes available after both users confirm and the match is unlocked."
          />

          <FeatureCard
            title="In-App Chat"
            status="Locked"
            description="In-app chat becomes available after both users confirm and payment is verified."
          />

          <FeatureCard
            title="Direct Contact Information"
            status="Not automatically shared"
            description="Direct contact details are not automatically shared, even after the match is unlocked."
          />
        </section>
      )}

      {/* Confirmation actions */}
      {canDecide && (
        <Card className="flex flex-col justify-between gap-5 shadow-none xl:flex-row xl:items-center">
          <div className="grid gap-2">
            <h2 className="text-xl font-bold">
              Could this be the same item?
            </h2>

            <p className="text-[13px] text-muted-foreground">
              Your confirmation alone does not unlock private
              details or chat.
            </p>
          </div>

          <DecisionForm
            action={recordDecision.bind(
              null,
              matchId,
              user.id
            )}
          />
        </Card>
      )}

      {/* Waiting for other participant */}
      {match.status === "PENDING" && ownConfirmed && (
        <Card className="grid gap-5 shadow-none">
          <div className="flex items-center gap-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent">
              <Image
                src={`${assets}/check.svg`}
                width={20}
                height={20}
                alt=""
              />
            </span>

            <div className="grid gap-2">
              <h2 className="text-xl font-bold">
                You confirmed this match
              </h2>

              <p className="text-sm text-muted-foreground">
                Waiting for the {isLost ? "finder" : "owner"} to confirm.
              </p>
            </div>
          </div>

          <ConfirmationStatus
            lostConfirmed={match.lostConfirmed}
            foundConfirmed={match.foundConfirmed}
            isLost={isLost}
          />

          <div className="flex flex-wrap justify-end gap-3">
            <a href={path} className={primaryButton}>
              Check Confirmation Status
            </a>

            <BackLink />
          </div>
        </Card>
      )}

      {rejected && (
        <Card className="grid gap-4 shadow-none">
          <h2 className="text-xl font-bold">
            Match Rejected
          </h2>

          <p className="text-sm text-muted-foreground">
            This match is no longer available for confirmation.
          </p>

          <div className="flex">
            <BackLink />
          </div>
        </Card>
      )}

      {/* Unlocked chat */}
      {unlocked && (
        <Card className="grid gap-4 shadow-none">
          <h2 className="text-xl font-bold">
            Connect Securely
          </h2>

          <p className="text-sm text-muted-foreground">
            Confirm ownership details before arranging the item handover.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/chat?matchId=${matchId}`}
              prefetch={false}
              className={primaryButton}
            >
              Open In-App Chat
            </Link>

            <BackLink />
          </div>
        </Card>
      )}

      {/* Privacy guidance */}
      <aside className="flex items-start gap-3 rounded-[14px] border bg-accent p-5">
        {!confirmed && !unlocked && (
          <Image
            src={`${assets}/private.svg`}
            width={16}
            height={19}
            alt=""
          />
        )}

        <div className="grid gap-2">
          <h2 className="font-semibold">
            {unlocked
              ? "Private and Secure Communication"
              : "Private by design"}
          </h2>

          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {unlocked
              ? "Personal contact information is not automatically shared. Verify ownership and never share payment PINs, passwords or verification codes."
              : "Sensitive match information remains private until both users confirm and the backend verifies payment."}
          </p>
        </div>
      </aside>
    </AppShell>
  );
}

export default function MatchDetailsPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <Feedback
          state="loading"
          title="Loading match details..."
        />
      }
    >
      <Content {...props} />
    </Suspense>
  );
}
