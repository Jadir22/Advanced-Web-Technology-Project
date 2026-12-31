import { NextResponse } from "next/server";
import { ApiError, apiJson, apiRequest } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { reply } from "@/lib/auth-http";
import { z } from "zod";
import {
  uuid, conversation, message, history, match, chatInput, createInput,
  type Conversation,
} from "@/app/chat/schema";

function failure(error: unknown) {
  const status = error instanceof ApiError && [400, 401, 403, 404, 409, 412, 429, 504].includes(error.status)
    ? error.status : 502;
  const descriptions: Record<number, string> = {
    400: "Invalid input", 401: "Please sign in again", 403: "Conversation access denied",
    404: "Conversation or message not found", 409: "Chat is locked or unavailable",
    412: "Your account changed. Reload this page.", 429: "Too many requests",
    504: "The request timed out", 502: "Chat service unavailable",
  };
  return reply({ message: descriptions[status] }, status);
}

async function account(request: Request) {
  const user = await requireUser("USER");
  if (request.headers.get("x-chat-account") !== user.id) throw new ApiError(412, "Account changed");
  return user;
}

function checkedId(value: string | null) {
  const result = uuid.safeParse(value);
  if (!result.success) throw new ApiError(400, "Invalid ID");
  return result.data;
}

function messagePath(id: string) {
  return "/chat/conversations/" + id + "/messages";
}

async function getHistory(id: string, page: number, limit: number) {
  const result = history.parse(await apiJson(messagePath(id), { query: { page, limit } }));
  if (result.messages.some((row) => row.conversationId !== id) || result.page !== page || result.limit !== limit) {
    throw new ApiError(502, "Invalid conversation history");
  }
  return result;
}

async function listConversations(): Promise<Conversation[]> {
  const rows = z.array(conversation).parse(await apiJson("/chat/conversations"));
  const output: Conversation[] = [];
  // Limit parallel requests; all previews use the authenticated, scoped Nest endpoints.
  for (let i = 0; i < rows.length; i += 4) {
    const batch = await Promise.all(rows.slice(i, i + 4).map(async (row) => {
      try {
        const [metadata, first] = await Promise.all([
          apiJson("/matches/mine", { query: { matchId: row.matchId, status: "CONFIRMED" } }),
          getHistory(row.id, 1, 1),
        ]);
        const own = match.parse(metadata).matches.find((m) => m.id === row.matchId)?.ownReport;
        const last = first.total > 1 ? await getHistory(row.id, first.total, 1) : first;
        const latest = last.messages[0];
        return {
          id: row.id, matchId: row.matchId, title: own?.title ?? "Private conversation",
          partner: own ? own.reportType === "LOST" ? "Finder" : "Owner" : "Matched participant",
          preview: latest?.content.slice(0, 140) ?? "No messages yet",
          timestamp: latest?.createdAt ?? row.createdAt,
        };
      } catch (error) {
        if (error instanceof ApiError && [403, 404, 409].includes(error.status)) return null;
        throw error;
      }
    }));
    for (const row of batch) if (row) output.push(row);
  }
  return output;
}

export async function GET(request: Request) {
  try {
    await account(request);
    const query = new URL(request.url).searchParams;
    if (!query.has("id")) return reply(await listConversations());
    const id = checkedId(query.get("id"));
    const page = query.get("page") ?? "latest";
    if (page === "latest") {
      const first = await getHistory(id, 1, 20);
      const maxPage = Math.max(1, Math.ceil(first.total / 20));
      return reply(maxPage === 1 ? first : await getHistory(id, maxPage, 20));
    }
    if (!/^\d{1,8}$/.test(page) || Number(page) < 1) throw new ApiError(400, "Invalid page");
    return reply(await getHistory(id, Number(page), 20));
  } catch (error) {
    return failure(error);
  }
}

async function mutate(request: Request) {
  // Match the existing same-origin protection and prevent stale account actions.
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) ||
    new URL(origin).host !== request.headers.get("host") || (site && site !== "same-origin")) {
    return failure(new ApiError(403, "Same-origin request required"));
  }
  try {
    await account(request);
    const query = new URL(request.url).searchParams;
    const method = request.method;
    if (method !== "DELETE" &&
      request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new ApiError(400, "Send JSON");
    }
    if (method === "POST" && !query.has("id")) {
      const input = createInput.safeParse(await request.json().catch(() => null));
      if (!input.success) throw new ApiError(400, "Invalid match ID");
      return reply(conversation.parse(await apiJson("/chat/conversations", {
        method, body: input.data,
      })), 201);
    }
    const id = checkedId(query.get("id"));
    if (method === "DELETE") {
      const target = checkedId(query.get("messageId"));
      await apiRequest(messagePath(id) + "/" + target, { method });
      return new NextResponse(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
    }
    const input = chatInput.safeParse(await request.json().catch(() => null));
    if (!input.success) throw new ApiError(400, "Invalid message");
    const path = method === "PATCH" ? messagePath(id) + "/" + checkedId(query.get("messageId")) : messagePath(id);
    const result = message.parse(await apiJson(path, { method: method === "PATCH" ? "PATCH" : "POST", body: input.data }));
    if (result.conversationId !== id) throw new ApiError(502, "Invalid message");
    return reply(result, method === "POST" ? 201 : 200);
  } catch (error) {
    return failure(error);
  }
}

export { mutate as POST, mutate as PATCH, mutate as DELETE };
