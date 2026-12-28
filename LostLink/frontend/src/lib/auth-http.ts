import "server-only";
import { NextResponse } from "next/server";
import { ApiError, apiJson } from "./api";
import { authSessionSchema, registerSchema, signInSchema, userSchema } from "./auth-schema";
import { clearSessionCookies, setSessionCookies } from "./auth-server";

export function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function authError(error: unknown) {
  const status = error instanceof ApiError ? error.status : 502;
  const messages: Record<number, string> = {
    400: "Invalid input",
    401: "Authentication failed",
    403: "Access denied",
    409: "Email is already registered",
    429: "Too many requests",
    504: "Request timed out",
  };
  return reply({ message: messages[status] ?? "Authentication service unavailable" },
    messages[status] ? status : 502);
}

export async function authPost(request: Request, action: "login" | "register" | "logout") {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) ||
      new URL(origin).host !== request.headers.get("host") ||
      (site && site !== "same-origin")) {
    return reply({ message: "Same-origin request required" }, 403);
  }
  if (action === "logout") {
    const response = new NextResponse(null, { status: 204,
      headers: { "Cache-Control": "private, no-store" } });
    clearSessionCookies(response);
    return response;
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply({ message: "Send JSON" }, 415);
  }

  const schema = action === "login" ? signInSchema : registerSchema;
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return reply({ message: input.error.issues[0].message }, 400);

  try {
    const result = await apiJson("/auth/" + action, {
      method: "POST", auth: false, body: input.data,
    });
    if (action === "register") {
      return reply({ user: userSchema.parse(result), redirectTo: "/login" }, 201);
    }
    const session = authSessionSchema.parse(result);
    const redirectTo = session.user.role === "ADMIN" ? "/admin/users" : "/dashboard";
    const response = reply({ user: session.user, redirectTo });
    setSessionCookies(response, session);
    return response;
  } catch (error) {
    return authError(error);
  }
}
