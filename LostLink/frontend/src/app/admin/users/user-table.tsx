"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ActionButton, StatusBadge } from "@/components/ui/lostlink";
import { accountSchema, MAX_PAGE, PAGE_SIZE, type Account, type UsersPage } from "./schema";

const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() || "?";
const joined = (value: string) => new Date(value).toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka",
});

export function AccountMenu({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function logout() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", redirect: "error" });
      if (response.status !== 204) throw new Error("Sign out failed");
      window.location.replace("/login");
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  const first = name.trim().split(/\s+/)[0] || "Admin";
  return <details className="relative">
    <summary aria-label="Admin account menu" className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg text-sm font-semibold [&::-webkit-details-marker]:hidden">
      <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-full bg-accent text-base text-[#008F97]">{initial(name)}</span>
      <span className="hidden max-w-24 truncate sm:block">{first}</span>
      <Image alt="" src="/lostlink/admin/chevron.svg" width={16} height={16} />
    </summary>
    <div className="absolute right-0 z-20 mt-2 grid min-w-40 gap-1 rounded-lg border bg-white p-2 shadow-lg">
      <Link href="/profile" className="rounded-md px-3 py-2 text-sm hover:bg-muted">My Profile</Link>
      <button type="button" disabled={busy} onClick={() => void logout()} className="rounded-md px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50">{busy ? "Signing out…" : "Sign out"}</button>
      {error && <p role="alert" className="p-2 text-xs text-[#A33C3C]">Could not sign out. Retry.</p>}
    </div>
  </details>;
}

const errors: Record<number, string> = {
  400: "Invalid status request.",
  403: "This account is protected or your access is no longer authorized.",
  404: "Account not found. Refresh the list.",
  409: "Account changed. Refresh the list before retrying.",
  412: "Your session changed. Reload this page.",
  429: "Too many requests. Please try again later.",
};
const unavailable = "Could not confirm the status change. Refresh the list before retrying.";

function Cell({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <td className={"min-w-0 xl:px-2 xl:py-3 " + className}>
    <span className="mb-1 block text-xs font-medium text-muted-foreground xl:hidden">{label}</span>
    {children}
  </td>;
}

export function UserTable({ data, adminId }: { data: UsersPage; adminId: string }) {
  const router = useRouter();
  // Keep only validated successful updates; a refresh reads the real backend.
  const [updates, setUpdates] = useState<{ snapshot: UsersPage; rows: Record<string, Account> } | null>(null);
  const [target, setTarget] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);

  function ask(row: Account) {
    if (lock.current || needsRefresh || row.role !== "USER" || row.id === adminId) return;
    setTarget(row);
    setNotice("");
    setError("");
    dialog.current?.showModal();
  }

  function close() {
    if (lock.current) return;
    dialog.current?.close();
    setTarget(null);
  }

  async function update() {
    if (!target || lock.current || target.role !== "USER" || target.id === adminId) return;
    const account = target;
    const isActive = !account.isActive;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch(`/api/admin/users/${account.id}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-Admin-Id": adminId },
        body: JSON.stringify({ isActive }), redirect: "error",
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) {
        setError(errors[response.status] ?? unavailable);
        if ([403, 404, 409, 412, 502, 504].includes(response.status)) setNeedsRefresh(true);
        return;
      }
      const updated = accountSchema.parse(await response.json());
      if (updated.id !== account.id || updated.role !== "USER" || updated.isActive !== isActive) throw new Error("Invalid response");
      setUpdates(previous => ({ snapshot: data, rows: { ...(previous?.snapshot === data ? previous.rows : {}), [account.id]: updated } }));
      setNotice(`${updated.name} was ${updated.isActive ? "activated" : "deactivated"} successfully.`);
      router.refresh();
    } catch {
      setError(unavailable);
      setNeedsRefresh(true);
    } finally {
      lock.current = false;
      setBusy(false);
      close();
    }
  }

  const rows = data.users.map(row => updates?.snapshot === data ? updates.rows[row.id] ?? row : row);
  const last = Math.min(MAX_PAGE, Math.max(1, Math.ceil(data.total / PAGE_SIZE)));
  const first = (data.page - 1) * PAGE_SIZE + 1;
  const end = Math.min(data.total, first + data.users.length - 1);
  const pageStyle = "flex min-h-10 items-center justify-center rounded-lg border bg-muted px-4 text-sm font-semibold text-muted-foreground";
  const headers = ["Name", "Email Address", "Role", "Account Status", "Joined Date", "Action"];
  return <>
    <div aria-live="polite" className={notice || error ? "rounded-lg border px-4 py-3 text-sm" : "sr-only"}>
      {notice && <p role="status" className="font-medium text-[#267D60]">{notice}</p>}
      {error && <p role="alert" className="font-medium text-[#A33C3C]">{error}{" "}<a href={`/admin/users?page=${data.page}`} className="underline">Refresh list</a></p>}
    </div>
    <div className="min-w-0 rounded-xl border bg-white">
      <table className="block w-full text-sm xl:table xl:table-fixed xl:border-collapse">
        <caption className="sr-only">Registered user accounts</caption>
        <colgroup className="hidden xl:table-column-group">
          {[20, 24, 10, 12, 13, 21].map((size,i) => <col key={i} style={{ width: size + "%" }} />)}
        </colgroup>
        <thead className="sr-only xl:not-sr-only xl:table-header-group">
          <tr className="h-[54px] border-b bg-muted text-left text-xs text-muted-foreground">
            {headers.map((label,i) => <th key={label} scope="col" className={"px-2 font-semibold " + (i === 0 ? "rounded-tl-xl pl-6" : i === headers.length-1 ? "rounded-tr-xl pr-6" : "")}>{label}</th>)}
          </tr>
        </thead>
        <tbody className="block xl:table-row-group">
          {rows.map(row => (
            <tr key={row.id} className="grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-4 border-b p-4 last:border-0 xl:table-row xl:h-[72px] xl:p-0">
              <Cell label="Name" className="col-span-2 xl:pl-6!">
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-semibold text-[#008F97]">{initial(row.name)}</span>
                  <span className="min-w-0 font-semibold wrap-anywhere">{row.name}</span>
                </div>
              </Cell>
              <Cell label="Email Address" className="col-span-2">
                <span className="block wrap-anywhere text-muted-foreground">{row.email}</span>
              </Cell>
              <Cell label="Role"><StatusBadge tone={row.role === "ADMIN" ? "confirmed" : "neutral"}>{row.role}</StatusBadge></Cell>
              <Cell label="Account Status"><StatusBadge tone={row.isActive ? "success" : "neutral"}>{row.isActive ? "Active" : "Inactive"}</StatusBadge></Cell>
              <Cell label="Joined Date"><time dateTime={row.createdAt}>{joined(row.createdAt)}</time></Cell>
              <Cell label="Action" className="xl:pr-6!">
                {row.role === "ADMIN" || row.id === adminId ? <span className="text-[13px] font-medium text-muted-foreground">Protected account</span> :
                  <ActionButton variant="outline" tone={row.isActive ? "danger" : "secondary"}
                    className={(row.isActive ? "" : "text-[#008F97]! ") + "px-4! max-w-full"}
                    disabled={busy || needsRefresh} aria-label={`${row.isActive ? "Deactivate" : "Activate"} ${row.name}`} onClick={() => ask(row)}>
                    {row.isActive ? "Deactivate" : "Activate"}
                  </ActionButton>}
              </Cell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <nav aria-label="User pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13px] text-muted-foreground">Showing {first}–{end} of {data.total} users</p>
      <div className="flex items-center gap-3">
        {data.page > 1 ? <Link prefetch={false} href={`/admin/users?page=${data.page - 1}`} className={pageStyle + " hover:bg-accent"}>Previous</Link> :
          <span aria-disabled="true" className={pageStyle}>Previous</span>}
        <span aria-current="page" className="grid h-10 min-w-10 place-items-center rounded-lg bg-accent px-2 text-sm font-semibold text-[#008F97]">{data.page}</span>
        {data.page < last ? <Link prefetch={false} href={`/admin/users?page=${data.page + 1}`} className={pageStyle + " hover:bg-accent"}>Next</Link> :
          <span aria-disabled="true" className={pageStyle}>Next</span>}
      </div>
    </nav>
    <dialog ref={dialog} aria-labelledby="confirm-title" className="m-auto w-[calc(100%_-_32px)] max-w-[440px] rounded-[14px] border bg-white p-6 text-foreground shadow-xl backdrop:bg-[#103C69]/35"
      onCancel={event => { event.preventDefault(); close(); }}>
      {target && <>
        <h2 id="confirm-title" className="text-xl font-bold">{target.isActive ? "Deactivate account?" : "Activate account?"}</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground wrap-anywhere">
          {target.isActive ? "This user will lose access to LostLink. Their account data and reports will remain." : "This user will regain access to LostLink."}
          {" "}Confirm the change for <strong className="text-foreground">{target.name} ({target.email})</strong>.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <ActionButton tone="secondary" variant="outline" disabled={busy} onClick={close} autoFocus>Cancel</ActionButton>
          <ActionButton tone={target.isActive ? "danger" : "primary"} variant="outline" disabled={busy} onClick={() => void update()}>
            {busy ? "Updating…" : target.isActive ? "Confirm deactivate" : "Confirm activate"}
          </ActionButton>
        </div>
      </>}
    </dialog>
  </>;
}
