import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/layout/app-shell";
import { Feedback } from "@/components/ui/lostlink";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { MAX_PAGE, PAGE_SIZE, usersSchema, type UsersPage } from "./schema";
import { AccountMenu, UserTable } from "./user-table";

export const metadata: Metadata = { title: "User Management | LostLink" };
const width = "mx-auto w-[calc(100%_-_32px)] max-w-[1232px] sm:w-[calc(100%_-_64px)]";

function AdminShell({ name, children }: { name: string; children: React.ReactNode }) {
  return <>
    <header className="border-b border-border">
      <div className={width + " flex min-h-20 flex-wrap items-center justify-between gap-x-3"}>
        <Brand href="/admin/users" />
        <nav aria-label="Administration" className="order-last flex w-full justify-center pb-3 text-sm font-semibold text-[#008F97] sm:order-none sm:w-auto sm:pb-0">
          <Link href="/admin/users" aria-current="page">User Management</Link>
        </nav>
        <AccountMenu name={name} />
      </div>
    </header>
    <main className={width + " grid gap-6 pb-12 pt-7 lg:pt-10"}>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight lg:text-[30px] lg:leading-9">User Management</h1>
          <span className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-[#008F97]">ADMIN ONLY</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground lg:text-[15px]">View registered accounts and manage access for regular LostLink users.</p>
      </div>
      {children}
      <aside className="grid gap-[7px] rounded-xl border bg-accent px-5 py-5 lg:px-6">
        <h2 className="font-semibold">Account Management &amp; Access Control</h2>
        <p className="text-sm text-muted-foreground">Only authorized administrators can access this page and change the status of regular user accounts.</p>
        <p className="text-sm text-muted-foreground">Administrator accounts are protected. Deactivation does not delete account data, reports or payment records.</p>
        <p className="text-[13px] text-muted-foreground">Confirm the intended account before changing its status.</p>
      </aside>
    </main>
  </>;
}

async function Content({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await connection();
  let admin;
  try {
    admin = await requireUser("ADMIN");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    if (error instanceof ApiError && error.status === 403) {
      return <Feedback state="error" title="Administrator access required"><Link href="/dashboard">Go to Dashboard</Link></Feedback>;
    }
    return <Feedback state="error" title="Could not verify your session"><a className="underline" href="/admin/users">Try again</a></Feedback>;
  }
  const { page: raw } = await searchParams;
  const page = typeof raw === "string" && /^[1-9]\d{0,5}$/.test(raw) &&
    Number(raw) <= MAX_PAGE ? Number(raw) : 1;

  let data: UsersPage | undefined;
  try {
    const result = usersSchema.parse(await apiJson("/users", { query: { page, limit: PAGE_SIZE } }));
    if (result.page !== page || new Set(result.users.map(row => row.id)).size !== result.users.length ||
        result.users.length > result.total) throw new Error("Invalid page");
    data = result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    if (error instanceof ApiError && error.status === 403) {
      return <Feedback state="error" title="Administrator access required"><Link href="/dashboard">Go to Dashboard</Link></Feedback>;
    }
  }

  const last = Math.min(MAX_PAGE, Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE)));
  return (
    <AdminShell name={admin.name}>
      <section aria-label="Registered Users" className="grid min-w-0 gap-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Registered Users</h2>
          {data && <p className="text-[13px] font-medium text-muted-foreground">{data.total} {data.total === 1 ? "account" : "accounts"}</p>}
        </div>
        {!data ? <Feedback state="error" title="Could not load users">
          <a href={`/admin/users?page=${page}`} className="font-semibold text-[#008F97] underline">Try again</a>
        </Feedback> : page > last ? <Feedback state="empty" title="This page is no longer available">
          <Link href="/admin/users" prefetch={false} className="font-semibold text-[#008F97] underline">Return to first page</Link>
        </Feedback> : !data.users.length ? <Feedback state="empty" title="No users found">
          <a href="/admin/users" className="text-sm text-[#008F97] underline">Refresh list</a>
        </Feedback> : <UserTable key={admin.id + ":" + page} data={data} adminId={admin.id} />}
      </section>
    </AdminShell>
  );
}
export default function AdminUsersPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  return <Suspense fallback={<Feedback state="loading" title="Loading user management…" />}><Content searchParams={searchParams} /></Suspense>;
}
