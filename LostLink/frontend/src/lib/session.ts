import "server-only";
import { cookies } from "next/headers";
import { ApiError } from "./api";
import { userSchema, type Role } from "./auth-schema";
import { ACCESS_COOKIE, getApiBaseUrl } from "./auth-server";

// Accept a token only from the server-side cookie. Nest verifies the signature,
// expiry and current user status. Never trust a role supplied by the browser.
export async function verifySession(token: string | undefined, role?: Role) {
  if (!token || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
    throw new ApiError(401, "Login required");
  }
  const base = new URL(getApiBaseUrl());
  if (!["https:", "http:"].includes(base.protocol) || base.username || base.password) {
    throw new Error("Invalid API base");
  }

  let response: Response;
  try {
    response = await fetch(new URL("/users/me", base), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(502, "Profile service unavailable");
  }

  if (response.status === 401) throw new ApiError(401, "Login required");
  if (response.status === 403) throw new ApiError(403, "Forbidden");
  if (!response.ok) throw new ApiError(502, "Profile service unavailable");
  const user = userSchema.safeParse(await response.json().catch(() => null));
  if (!user.success) throw new ApiError(502, "Invalid profile response");
  if (role && user.data.role !== role) throw new ApiError(403, "Forbidden");
  return user.data;
}

// For protected server components and actions, check again near private data.
export async function requireUser(role?: Role) {
  return verifySession((await cookies()).get(ACCESS_COOKIE)?.value, role);
}
