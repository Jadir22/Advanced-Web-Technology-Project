"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ActionButton, Card, StatusBadge } from "@/components/ui/lostlink";
import type { Conversation, History, Message } from "./schema";

type Props = { accountId: string; name: string; initialId?: string; matchId?: string; invalidLink: boolean };

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function call<T>(account: string, params: Record<string, string> = {}, options: RequestInit = {}): Promise<T> {
  const response = await fetch("/api/chat?" + new URLSearchParams(params), {
    ...options, cache: "no-store", headers: {
      "x-chat-account": account,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new RequestError(response.status, body?.message || "Chat could not be loaded");
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
function denied(error: unknown) {
  return error instanceof RequestError && [401, 403, 404, 409, 412].includes(error.status);
}
function date(value: string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
}
function time(value: string) {
  return new Date(value).toLocaleTimeString("en-BD", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
}
function Lock() {
  return <Image src="/lostlink/chat/lock-keyhole.svg" alt="" width={13} height={13} />;
}
function Avatar({ label, large = false }: { label: string; large?: boolean }) {
  return <span aria-hidden="true" className={(large ? "size-11" : "size-10") + " grid shrink-0 place-items-center rounded-full bg-accent text-base font-semibold text-[#008F97]"}>{label.charAt(0)}</span>;
}

function ConversationPane({ row, accountId, name, onRefresh, onBack }: {
  row: Conversation; accountId: string; name: string; onRefresh: () => void; onBack: () => void;
}) {
  const [requested, setRequested] = useState("latest");
  const [data, setData] = useState<History | null>(null);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState("");
  const [actionIssue, setActionIssue] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [socketReady, setSocketReady] = useState(false);
  const [revision, refresh] = useState(0);
  const historyRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const currentPage = data?.page ?? 1;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / 20));

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let pending = false;
    let queued = false;
    const controller = new AbortController();
    const load = async () => {
      if (stopped) return;
      if (pending) { queued = true; return; }
      if (document.hidden) { timer = setTimeout(load, 5000); return; }
      pending = true;
      clearTimeout(timer);
      try {
        const result = await call<History>(accountId, { id: row.id, page: requested }, { signal: controller.signal });
        if (!stopped) {
          if (result.page > Math.max(1, Math.ceil(result.total / result.limit))) {
            setRequested("latest");
          } else {
            const panel = historyRef.current;
            const follow = !panel || panel.scrollHeight - panel.scrollTop - panel.clientHeight < 100;
            setData(result);
            setIssue("");
            setBlocked(false);
            if (requested === "latest" && follow) requestAnimationFrame(() => {
              if (!stopped) lastRef.current?.scrollIntoView({ block: "nearest" });
            });
          }
        }
      } catch (err) {
        if (!stopped) {
          setIssue(errorText(err));
          if (denied(err)) { setBlocked(true); setData(null); }
        }
      } finally {
        pending = false;
        if (!stopped) {
          setLoading(false);
          const next = queued ? 0 : 5000;
          queued = false;
          timer = setTimeout(load, next);
        }
      }
    };
    // Socket events invalidate the current page; periodic refresh also sees edits and deletions.
    const events = new EventSource("/api/chat/events?" + new URLSearchParams({ id: row.id, account: accountId }));
    const reconnect = () => { setSocketReady(true); void load(); };
    const disconnected = () => setSocketReady(false);
    const visible = () => { if (!document.hidden) void load(); };
    events.addEventListener("ready", reconnect);
    events.addEventListener("refresh", visible);
    events.addEventListener("error", disconnected);
    document.addEventListener("visibilitychange", visible);
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller.abort();
      events.close();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [accountId, row.id, requested, revision]);

  function navigate(page: string) {
    setLoading(true); setData(null); setIssue(""); setRequested(page);
  }

  async function change(method: "POST" | "PATCH" | "DELETE", target?: string, content?: string) {
    if (busy || blocked) return;
    setBusy(true);
    setActionIssue("");
    try {
      await call<Message | null>(accountId, { id: row.id, ...(target ? { messageId: target } : {}) }, {
        method, ...(content !== undefined ? { body: JSON.stringify({ content: content.trim() }) } : {}),
      });
      if (method === "POST") { setDraft(""); setRequested("latest"); }
      setEditing(null); setDeleting(null);
      refresh((n) => n + 1);
      onRefresh();
    } catch (err) {
      setActionIssue(errorText(err));
      if (denied(err)) { setBlocked(true); setData(null); refresh((n) => n + 1); }
    } finally { setBusy(false); }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (draft.trim().length > 0 && draft.trim().length <= 2000) void change("POST", undefined, draft);
  }

  return <section aria-label="Selected private conversation" className="flex min-w-0 flex-1 flex-col">
    <header className="space-y-3 px-4 py-5 sm:px-6">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-[#008F97] lg:hidden">← Conversations</button>
      <div className="flex flex-wrap items-center gap-3">
        <Avatar label={row.partner} large />
        <div className="min-w-0 flex-1"><h2 className="break-words text-lg font-semibold">{row.title}</h2><p className="text-[13px] text-muted-foreground">{row.partner}</p></div>
        <Link href={"/matches/" + row.matchId} prefetch={false} className="flex h-11 w-full items-center justify-center rounded-lg border px-4 text-sm font-semibold hover:bg-muted sm:w-auto">View Match Details</Link>
      </div>
      {!blocked && <div className="flex flex-wrap items-center gap-3"><StatusBadge tone="confirmed">Match Unlocked</StatusBadge><span className="flex items-center gap-1 text-[11px] text-muted-foreground"><Lock /> Private Conversation</span></div>}
    </header>
    <div className="bg-[#f6fafc] px-4 py-3 text-xs leading-[17px] text-muted-foreground sm:px-6">
      {blocked ? "Access could not be verified." : "Both participants confirmed · Lost owner’s Tk 10 payment verified by the backend. Access enabled for both."}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs sm:px-6">
      <button type="button" disabled={loading || blocked || currentPage <= 1} onClick={() => navigate(String(currentPage - 1))} className="font-semibold text-[#008F97] disabled:text-muted-foreground">Older messages</button>
      <span className="text-muted-foreground">Page {data ? currentPage : "–"} of {data ? pageCount : "–"}</span>
      <button type="button" disabled={loading || blocked || currentPage >= pageCount} onClick={() => navigate(currentPage + 1 >= pageCount ? "latest" : String(currentPage + 1))} className="font-semibold text-[#008F97] disabled:text-muted-foreground">Newer messages</button>
      <button type="button" onClick={() => refresh((n) => n + 1)} className="font-semibold text-[#008F97]">Refresh</button>
    </div>
    {issue && <p role="alert" className="px-4 pt-3 text-sm text-[#A33C3C]">{issue}</p>}
    <div ref={historyRef} role="log" aria-label="Message history" className="flex h-[430px] min-h-[280px] flex-col gap-3 overflow-y-auto px-4 py-6 sm:px-6">
      {loading && <p role="status" className="text-center text-sm text-muted-foreground">Loading messages…</p>}
      {!loading && !issue && !data?.messages.length && <p className="m-auto text-center text-sm text-muted-foreground">No messages yet. Start the conversation.</p>}
      {!blocked && data?.messages.map((item, index, rows) => {
        const mine = item.senderId === accountId;
        return <div key={item.id} className="flex flex-col gap-2">
          {(index === 0 || date(rows[index - 1].createdAt) !== date(item.createdAt)) &&
            <p className="text-center text-xs text-muted-foreground">{date(item.createdAt)}</p>}
          <article className={"max-w-[90%] min-w-0 space-y-1.5 rounded-[14px] border px-4 py-3 sm:max-w-[75%] " +
            (mine ? "w-[510px] self-end bg-accent" : "w-[540px] self-start bg-[#f6fafc]")}>
            <div className="flex items-center justify-between gap-3 text-xs"><span className={mine ? "font-semibold text-[#008F97]" : "font-semibold"}>{mine ? name.split(" ")[0] + " · You" : row.partner}</span>
              <time dateTime={item.createdAt} className="shrink-0 text-muted-foreground">{time(item.createdAt)}</time>
            </div>
            {editing === item.id ? <form onSubmit={(event) => { event.preventDefault(); void change("PATCH", item.id, editText); }} className="space-y-2">
              <textarea aria-label="Edit message" value={editText} maxLength={2000} onChange={(e) => setEditText(e.target.value)} className="w-full rounded-lg border bg-white p-2 text-sm" />
              <div className="flex flex-wrap gap-3"><ActionButton type="submit" disabled={busy || !editText.trim()}>Save</ActionButton><ActionButton tone="secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</ActionButton></div>
            </form> : <p className="whitespace-pre-wrap text-sm leading-[21px] wrap-anywhere">{item.content}</p>}
            {mine && deleting === item.id && <div className="flex flex-wrap items-center gap-2 text-xs"><span>Delete this message?</span><button type="button" disabled={busy} onClick={() => void change("DELETE", item.id)} className="font-semibold text-[#A33C3C]">Confirm delete</button><button type="button" disabled={busy} onClick={() => setDeleting(null)} className="underline">Cancel</button></div>}
            {mine && editing !== item.id && deleting !== item.id && <div className="flex gap-4 text-xs font-semibold text-muted-foreground">
              <button type="button" disabled={busy} onClick={() => { setDeleting(null); setEditing(item.id); setEditText(item.content); }} className="hover:underline">Edit</button>
              <button type="button" disabled={busy} onClick={() => { setEditing(null); setDeleting(item.id); }} className="text-[#A33C3C] hover:underline">Delete</button>
            </div>}
          </article>
        </div>;
      })}
      <div ref={lastRef} />
    </div>
    {actionIssue && <p role="alert" className="px-4 text-sm text-[#A33C3C]">{actionIssue}</p>}
    <form onSubmit={send} className="mt-auto flex items-center gap-3 border-t px-4 py-5 sm:px-6">
      <input aria-label="Type your message" value={draft} maxLength={2000} disabled={blocked || busy || !data} onChange={(e) => setDraft(e.target.value)}
        placeholder="Type your message..." className="h-[52px] min-w-0 flex-1 rounded-lg border px-4 text-sm placeholder:text-[#7791a5]" />
      <ActionButton type="submit" disabled={busy || blocked || !data || !draft.trim()} className="h-[52px]! w-24">Send</ActionButton>
    </form>
    <p role="status" className="px-4 pb-3 text-[11px] text-muted-foreground sm:px-6">{socketReady ? "Live updates connected" : "Refreshing messages automatically"}</p>
  </section>;
}

export default function ChatView({ accountId, name, initialId, matchId, invalidLink }: Props) {
  const [rows, setRows] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const [mobileOpen, setMobileOpen] = useState(Boolean(initialId));
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState("");
  const [starting, setStarting] = useState(false);
  const [revision, setRevision] = useState(0);
  const onRefresh = useCallback(() => setRevision((n) => n + 1), []);
  const selected = rows.find((row) => row.id === selectedId);
  const existing = rows.find((row) => row.matchId === matchId);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const load = async () => {
      try {
        if (document.hidden) return;
        const result = await call<Conversation[]>(accountId, {}, { signal: controller.signal });
        if (!stopped) {
          setRows(result);
          setIssue("");
          setSelectedId((old) => old || (initialId ? "" : matchId ? result.find((row) => row.matchId === matchId)?.id ?? "" : result[0]?.id ?? ""));
        }
      } catch (error) {
        if (!stopped) {
          setIssue(errorText(error));
          if (denied(error)) setRows([]);
        }
      } finally {
        if (!stopped) { setLoading(false); timer = setTimeout(load, 15000); }
      }
    };
    void load();
    return () => { stopped = true; clearTimeout(timer); controller.abort(); };
  }, [accountId, initialId, matchId, revision]);

  async function start() {
    if (!matchId || starting) return;
    setStarting(true); setIssue("");
    try {
      const result = await call<{ id: string }>(accountId, {}, { method: "POST", body: JSON.stringify({ matchId }) });
      setSelectedId(result.id); setMobileOpen(true); onRefresh();
    } catch (error) { setIssue(errorText(error)); }
    finally { setStarting(false); }
  }

  return <>
    <Card className="flex flex-col overflow-hidden p-0! lg:min-h-[720px] lg:flex-row">
      <aside aria-label="Your conversations" className={(mobileOpen && selected ? "hidden lg:flex" : "flex") + " min-w-0 flex-col gap-5 border-b p-4 lg:w-80 lg:shrink-0 lg:justify-between lg:border-r lg:border-b-0 lg:py-6"}>
        <div className="space-y-5">
          <div><h2 className="text-lg font-bold tracking-tight">Your conversations</h2><p className="mt-1.5 text-xs text-muted-foreground">{loading ? "Loading…" : rows.length + (rows.length === 1 ? " authorized private match" : " authorized private matches")}</p></div>
          {issue && <p role="alert" className="text-sm text-[#A33C3C]">{issue}</p>}
          {invalidLink && <p role="alert" className="text-sm text-[#A33C3C]">Invalid chat link.</p>}
          {!loading && !issue && !rows.length && <p className="text-sm text-muted-foreground">No unlocked conversations yet. <Link href="/matches" className="font-semibold text-[#008F97]">View potential matches</Link>.</p>}
          {!loading && selectedId && !selected && !starting && <p role="status" className="text-sm text-muted-foreground">This conversation is unavailable. Choose an authorized conversation.</p>}
          {matchId && !loading && !existing && !invalidLink && <ActionButton disabled={starting} onClick={() => void start()}>{starting ? "Opening…" : "Start private chat"}</ActionButton>}
          <div className="max-h-[480px] space-y-2 overflow-y-auto">
            {rows.map((row) => <button key={row.id} type="button" aria-pressed={row.id === selectedId}
              onClick={() => { setSelectedId(row.id); setMobileOpen(true); }}
              className={"block w-full space-y-3 rounded-[14px] border px-3 py-4 text-left hover:bg-muted " + (row.id === selectedId ? "bg-accent" : "bg-white")}>
              <div className="flex items-center gap-3"><Avatar label={row.partner} /><div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold">{row.title}</p><p className="mt-1 text-xs text-muted-foreground">{row.partner} · Match Unlocked</p>
              </div></div>
              <p className="line-clamp-2 text-[13px] leading-[19px] text-muted-foreground wrap-anywhere">{row.preview}</p>
              <p className="text-xs text-muted-foreground">{date(row.timestamp)} · {time(row.timestamp)}</p>
            </button>)}
          </div>
          <button type="button" onClick={onRefresh} className="text-xs font-semibold text-[#008F97]">Refresh conversations</button>
        </div>
        <div className="space-y-2.5 text-xs leading-[17px] text-muted-foreground"><Lock />
          <p>Only the two matched participants can access each conversation.</p>
          <p>Chat is unlocked for both participants. No additional payment is required.</p>
        </div>
      </aside>
      <div className={(mobileOpen && selected ? "flex" : "hidden lg:flex") + " min-w-0 flex-1"}>
        {selected ? <ConversationPane key={selected.id} row={selected} accountId={accountId} name={name} onRefresh={onRefresh} onBack={() => setMobileOpen(false)} /> :
          <p className="m-auto p-8 text-center text-sm text-muted-foreground">{loading ? "Loading private chats…" : "Choose an authorized conversation to start chatting."}</p>}
      </div>
    </Card>
    <div className="flex items-start gap-3 rounded-[14px] border bg-accent px-5 py-4"><Lock /><div className="space-y-1.5">
      <p className="text-sm font-semibold">Private conversation. Safer handover.</p>
      <div className="text-xs leading-[17px] text-muted-foreground">
        <p>Only the matched participants can access this chat. Personal contact details are not automatically shared.</p>
        <p>Verify ownership before handing over the item, and meet in a safe public place.</p>
        <p>Never share passwords, OTPs or payment PINs.</p>
      </div>
    </div></div>
  </>;
}
