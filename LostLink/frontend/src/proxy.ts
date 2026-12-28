import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@/lib/api";
import { ACCESS_COOKIE, clearSessionCookies } from "@/lib/auth-server";
import { verifySession } from "@/lib/session";

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const admin = path === "/admin" || path.startsWith("/admin/");
  try {
    await verifySession(request.cookies.get(ACCESS_COOKIE)?.value, admin ? "ADMIN" : undefined);
    return NextResponse.next();
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 502;
    if (status === 401) {
      const response = NextResponse.redirect(new URL("/login", request.url), 303);
      response.headers.set("Cache-Control", "private, no-store");
      clearSessionCookies(response);
      return response;
    }
    return new NextResponse(status === 403 ? "Forbidden" : "Service unavailable", {
      status: status === 403 ? 403 : 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
}

export const config = {
  matcher: [
    "/dashboard/:path*", "/reports/:path*", "/my-reports/:path*",
    "/matches/:path*", "/chat/:path*", "/notifications/:path*",
    "/profile/:path*", "/payments/:path*", "/admin/:path*",
  ],
};
