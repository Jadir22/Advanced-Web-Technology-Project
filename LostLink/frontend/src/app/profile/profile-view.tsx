"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { ActionButton, Card, PageHeading, StatusBadge, TextField } from "@/components/ui/lostlink";
import { profileSchema, renameSchema, type Profile } from "./schema";

const errors: Record<number, string> = {
  400: "Enter a name with 2–120 characters.",
  403: "This action is not allowed for your account.",
  409: "Your account has linked records and cannot be deleted. Your account is still active.",
  412: "Your session changed. Reload this page before trying again.",
  429: "Too many requests. Please wait and try again.",
};
const unavailable = "Could not confirm the change. Reload your profile to check before retrying.";
const panel = "rounded-[14px] shadow-none lg:p-[27px]";
const heading = "text-xl leading-6 font-bold";

export default function ProfileView({ initial, joined }: { initial: Profile; joined: string }) {
  const router = useRouter();
  const [user, setUser] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [saved, setSaved] = useState(false);
  const [operation, setOperation] = useState("");
  const pending = operation !== "";
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const admin = user.role === "ADMIN";

  function reset(value: string) {
    setName(value);
    setError("");
    setSaved(false);
  }

  async function change(deleting: boolean) {
    if (busy.current) return;
    const input = renameSchema.safeParse({ name });
    if (!deleting && !input.success) {
      setError(errors[400]);
      return;
    }
    busy.current = true;
    setOperation(deleting ? "delete" : "save");
    setError("");
    setDeleteError("");
    setSaved(false);
    const fail = deleting ? setDeleteError : setError;
    try {
      const response = await fetch("/api/profile", {
        method: deleting ? "DELETE" : "PATCH",
        headers: { "X-Profile-Id": user.id, ...(deleting
          ? { "X-Confirm-Delete": "delete" } : { "Content-Type": "application/json" }) },
        body: deleting ? undefined : JSON.stringify(input.data),
        redirect: "error",
      });
      if (response.status === 401 || (deleting && response.status === 204)) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok || deleting) {
        fail(errors[response.status] ?? unavailable);
        return;
      }
      const updated = profileSchema.parse(await response.json());
      setUser(updated);
      setName(updated.name);
      setSaved(true);
      router.refresh();
    } catch {
      fail(unavailable);
    } finally {
      busy.current = false;
      setOperation("");
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change(false);
  }

  return (
    <AppShell name={user.name}>
      <PageHeading title="My Profile" subtitle="View your account details and update your personal information." />
      <div className="grid items-start gap-5 lg:grid-cols-[760fr_448fr] lg:gap-6">
        <Card className={panel}>
          <h2 className={heading}>Personal Information</h2>
          <p className="mt-2 text-sm text-muted-foreground">Manage the information associated with your account.</p>
          <form onSubmit={save} noValidate aria-busy={pending}>
            <div className="my-6 grid gap-5 border-y py-6">
              <div className="min-w-0 max-w-[472px]">
                <TextField id="name" label="Full Name" value={name} autoComplete="name" required
                  className="text-base sm:text-sm" disabled={pending} aria-describedby="name-help"
                  onChange={event => reset(event.target.value)} error={error} />
                <p className="mt-1.5 text-xs text-muted-foreground" id="name-help">Enter 2–120 characters.</p>
              </div>
              <div className="relative min-w-0 max-w-[472px]">
                <TextField id="email" label="Email Address" value={user.email} type="email" readOnly
                  className="pr-24 text-muted-foreground" aria-describedby="email-help" />
                <span className="pointer-events-none absolute top-[46px] right-4 text-xs text-muted-foreground">Read only</span>
                <p className="mt-1.5 text-xs text-muted-foreground" id="email-help">Your registered email cannot be changed here.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ActionButton type="submit" disabled={pending} className="h-11! w-[158px]">
                {operation === "save" ? "Saving…" : "Save Changes"}
              </ActionButton>
              <ActionButton tone="secondary" disabled={pending} className="h-11! px-3!" onClick={() => reset(user.name)}>Cancel</ActionButton>
              <span role="status" className="text-sm font-medium text-[#00777E]">{saved && "Changes saved."}</span>
            </div>
          </form>
        </Card>
        <Card className={panel}>
          <h2 className={heading}>Account Overview</h2>
          <div className="my-6 flex items-center gap-4 border-b pb-6">
            <span aria-hidden className="grid size-[72px] shrink-0 place-items-center rounded-full bg-accent text-3xl font-bold text-[#008F97]">
              {Array.from(user.name.trim())[0]?.toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold wrap-anywhere">{user.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{admin ? "LostLink administrator" : "LostLink user"}</p>
            </div>
          </div>
          <dl className="grid grid-cols-[1fr_auto] items-center gap-y-6 text-sm text-muted-foreground [&_dd]:text-right [&_dd]:font-medium [&_dd]:text-foreground">
            <dt>Account role</dt><dd>{user.role}</dd>
            <dt>Account status</dt><dd><StatusBadge tone="confirmed">Active</StatusBadge></dd>
            <dt>Member since</dt><dd><time dateTime={user.createdAt}>{joined}</time></dd>
          </dl>
          <Link href="/payments/history" prefetch={false} className="mt-6 block rounded-lg border px-4 py-3 text-center text-sm font-semibold hover:bg-muted">Payment History</Link>
        </Card>
      </div>
      <section className="rounded-xl border bg-accent px-5 py-5 text-sm text-muted-foreground lg:px-6">
        <h2 className="mb-1.5 text-base font-semibold text-foreground">Private by design</h2>
        <p>Your email and personal account information are not automatically shared with other users.</p>
        <p className="mt-1 text-[13px]">Your profile is visible only to you and authorized account management.</p>
      </section>
      {!admin && <section className="flex flex-wrap items-center justify-between gap-4 border-t pt-5">
        <div><h2 className="font-semibold">Delete account</h2>
          <p className="mt-1 text-sm text-muted-foreground">Permanently remove your account. This cannot be undone.</p>
        </div>
        <ActionButton tone="danger" disabled={pending} onClick={() => {
          setDeleteError("");
          dialog.current?.showModal();
        }}>Delete Account</ActionButton>
        <dialog ref={dialog} aria-labelledby="delete-title" aria-describedby="delete-detail"
          onCancel={e => { if (busy.current) e.preventDefault(); }}
          className="m-auto w-[calc(100%_-_32px)] max-w-md rounded-2xl bg-white p-6 text-foreground backdrop:bg-[#103C69]/40">
          <h2 className={heading} id="delete-title">Delete your account?</h2>
          <p id="delete-detail" className="my-4 text-sm leading-6 wrap-anywhere text-muted-foreground">
            You will permanently lose access to {user.email}. This action cannot be undone.
          </p>
          {deleteError && <p role="alert" className="mb-4 text-sm text-[#A33C3C]">{deleteError}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <ActionButton tone="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</ActionButton>
            <ActionButton className="bg-[#A33C3C]! hover:bg-[#842E2E]!" disabled={pending} onClick={() => change(true)}>
              {pending ? "Deleting…" : "Delete permanently"}
            </ActionButton>
          </div>
        </dialog>
      </section>}
    </AppShell>
  );
}
