import "server-only";
import type { NextResponse } from "next/server";
import type { AuthSession } from "./auth-schema";

export const ACCESS_COOKIE = "lostlink_access_token";

export function getApiBaseUrl() {
  const value = process.env.API_BASE_URL?.trim().replace(/\/+$/, "");
  if (!value) throw new Error("API_BASE_URL is not configured.");
  return value;
}

export function cookieOptions(maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ||
    process.env.AUTH_COOKIE_SECURE === "true";
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAge)),
  };
}

export function setSessionCookies(response: NextResponse, session: AuthSession) {
  response.cookies.set(ACCESS_COOKIE, session.accessToken,
    cookieOptions(Math.min(session.expiresIn, 3600)));
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", cookieOptions(0));
}

export function upstreamMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object" || !("message" in payload)) {
    return fallback;
  }
  const message = (payload as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return message.filter((item): item is string => typeof item === "string").join(" ");
  }
  return typeof message === "string" ? message : fallback;
}
