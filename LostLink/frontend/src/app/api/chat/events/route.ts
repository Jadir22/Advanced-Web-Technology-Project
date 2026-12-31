import { cookies } from "next/headers";
import { io } from "socket.io-client";
import { apiJson, ApiError } from "@/lib/api";
import { ACCESS_COOKIE, getApiBaseUrl } from "@/lib/auth-server";
import { requireUser } from "@/lib/session";
import { uuid, message } from "@/app/chat/schema";


export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = uuid.safeParse(params.get("id"));
  if (!id.success) return new Response(null, { status: 400 });
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  let token: string | undefined;
  try {
    const user = await requireUser("USER");
    if (params.get("account") !== user.id) return new Response(null, { status: 412 });
    // Nest checks ownership, confirmation and payment before joining.
    await apiJson("/chat/conversations/" + id.data + "/messages", { query: { page: 1, limit: 1 } });
    token = (await cookies()).get(ACCESS_COOKIE)?.value;
    if (!token) return new Response(null, { status: 401 });
  } catch (error) {
    return new Response(null, { status: error instanceof ApiError ? error.status : 502 });
  }

  // The JWT stays exclusively on the Next server. Only refresh signals reach the browser.
  const socket = io(new URL("/chat", getApiBaseUrl()).toString(), {
    auth: { token }, transports: ["websocket"], autoConnect: false,
    reconnection: false, timeout: 8000,
  });
  const encoder = new TextEncoder();
  let cleanup: () => void = () => { socket.disconnect(); };
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const push = (value: string) => {
        if (!closed) {
          try { controller.enqueue(encoder.encode(value)); }
          catch { finish(); }
        }
      };
      const finish = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(expiry);
        request.signal.removeEventListener("abort", finish);
        socket.removeAllListeners();
        socket.disconnect();
        try { controller.close(); } catch { /* already cancelled */ }
      };
      const heartbeat = setInterval(() => push(": heartbeat\n\n"), 15000);
      // Force a new cookie and participant check on each reconnect.
      const expiry = setTimeout(finish, 60000);
      cleanup = finish;
      request.signal.addEventListener("abort", finish, { once: true });
      if (request.signal.aborted) { finish(); return; }
      push("retry: 3500\n\n");
      socket.on("connect", async () => {
        try {
          const ack = await socket.timeout(8000).emitWithAck("chat:join", { conversationId: id.data });
          if (ack?.joined !== true || ack.conversationId !== id.data) { finish(); return; }
          push("event: ready\ndata: ok\n\n");
        } catch { finish(); }
      });
      socket.on("chat:message", (data: unknown) => {
        const result = message.safeParse(data);
        if (result.success && result.data.conversationId === id.data) push("event: refresh\ndata: ok\n\n");
      });
      socket.on("exception", finish);
      socket.on("connect_error", finish);
      socket.on("disconnect", finish);
      socket.connect();
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream", "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
