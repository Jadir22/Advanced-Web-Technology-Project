import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Feedback, PageHeading } from "@/components/ui/lostlink";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { z } from "zod";
import { uuid } from "./schema";
import ChatView from "./chat-view";

export const metadata: Metadata = { title: "Private Chats | LostLink" };

async function PrivateChat({ searchParams }: { searchParams: Promise<{ conversationId?: string; matchId?: string }> }) {
  await connection();
  let user;
  try { user = await requireUser(); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return <Feedback state="error" title="Could not verify your session"><a href="/chat" className="underline">Try again</a></Feedback>;
  }
  if (user.role === "ADMIN") redirect("/admin/users");
  const query = await searchParams;
  const preferred = uuid.safeParse(query.conversationId);
  const match = uuid.safeParse(query.matchId);
  const unread = await apiJson("/notifications/unread-count").then((raw) =>
    z.object({ unreadCount: z.number().int().nonnegative() }).parse(raw).unreadCount).catch(() => 0);
  return (
    <AppShell active="/chat" name={user.name} unread={unread}>
      <PageHeading title="Private Chats" subtitle="Communicate securely with your confirmed match and arrange a safe item handover." />
      <ChatView key={user.id + ":" + (preferred.data ?? match.data ?? "")} accountId={user.id}
        name={user.name} initialId={preferred.data} matchId={match.data} invalidLink={!!query.conversationId && !preferred.success || !!query.matchId && !match.success} />
    </AppShell>
  );
}

export default function ChatPage({ searchParams }: { searchParams: Promise<{ conversationId?: string; matchId?: string }> }) {
  return <Suspense fallback={<Feedback state="loading" title="Loading private chats…" />}><PrivateChat searchParams={searchParams} /></Suspense>;
}
