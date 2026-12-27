import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const tones = {
  primary: "bg-[#008F97]! text-white! hover:bg-[#00777E]!",
  secondary: "border-border! bg-white! text-foreground! hover:bg-muted!",
  danger: "border-[#A33C3C]/30! bg-white! text-[#A33C3C]! hover:bg-[#FCEEEE]!",
};

export function ActionButton({
  tone = "primary", type = "button", className, ...props
}: ComponentProps<typeof Button> & { tone?: keyof typeof tones }) {
  return <Button {...props} type={type} className={cn("h-10! rounded-[8px]! px-[22px]! font-semibold! disabled:bg-muted! disabled:text-muted-foreground! disabled:border-border! disabled:opacity-100!", tones[tone], className)} />;
}

export function ReportActions() {
  return (
    <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
      {(["lost", "found"] as const).map((kind) => (
        <Link key={kind} href={`/reports/${kind}`}
          className={cn("flex h-12 items-center justify-center gap-2.5 rounded-[8px] px-6 font-semibold text-white hover:brightness-95 lg:h-[54px]",
            kind === "lost" ? "bg-[#096DB1]" : "bg-[#008F97]")}>
          <Image src="/lostlink/plus.svg" alt="" width={20} height={20} />
          {kind === "lost" ? "Report Lost Item" : "Report Found Item"}
        </Link>
      ))}
    </div>
  );
}

export function PageHeading({ title, subtitle, actions }: {
  title: string; subtitle?: string; actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 wrap-anywhere">
        <h1 className="text-2xl font-bold tracking-tight lg:text-[30px] lg:leading-9">{title}</h1>
        {subtitle && <p className="mt-2 text-sm leading-[21px] text-muted-foreground lg:text-base">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("min-w-0 rounded-[14px] border bg-card p-4 shadow-[0_4px_20px_#103C6908] lg:p-6", className)} />;
}

const badges = {
  open: "bg-[#EEF8FF] text-[#096DB1]",
  confirmed: "bg-accent text-[#00777E]",
  pending: "bg-[#FFF5DF] text-[#94631C]",
  success: "bg-[#EAF5EF] text-[#267D60]",
  failed: "bg-[#FCEEEE] text-[#A33C3C]",
  neutral: "bg-muted text-muted-foreground",
};

export function StatusBadge({ tone = "neutral", children }: {
  tone?: keyof typeof badges; children: ReactNode;
}) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold", badges[tone])}>{children}</span>;
}

export function TextField({ id, label, error, className, ...props }:
  ComponentProps<"input"> & { id: string; label: string; error?: string }) {
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={id} className="font-semibold">{label}{props.required && " *"}</label>
      <input {...props} id={id} aria-invalid={!!error}
        aria-describedby={error ? id + "-error" : props["aria-describedby"]}
        className={cn("h-[52px] w-full min-w-0 rounded-[8px] border px-4 placeholder:text-[#7791A5] read-only:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-[#A33C3C]", className)} />
      {error && <span id={id + "-error"} role="alert" className="text-[#A33C3C]">{error}</span>}
    </div>
  );
}

export function Feedback({ state, title, children }: {
  state: "loading" | "empty" | "error"; title: string; children?: ReactNode;
}) {
  return (
    <Card role={state === "error" ? "alert" : "status"} className="grid justify-items-center gap-3 text-center">
      {state === "loading" && <span aria-hidden="true" className="size-6 rounded-full border-2 border-t-[#008F97] motion-safe:animate-spin" />}
      <p className={cn("text-lg font-semibold", state === "error" && "text-[#A33C3C]")}>{title}</p>
      {children}
    </Card>
  );
}
