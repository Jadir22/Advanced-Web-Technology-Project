import { NextResponse } from "next/server";
import { ApiError, apiJson, apiRequest } from "@/lib/api";
import { clearSessionCookies } from "@/lib/auth-server";
import { reply } from "@/lib/auth-http";
import { requireUser } from "@/lib/session";
import { profileSchema, renameSchema } from "@/app/profile/schema";

function failure(status: number) {
  const response = reply({ ok: false }, status);
  if (status === 401) clearSessionCookies(response);
  return response;
}

async function change(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) ||
      new URL(origin).host !== request.headers.get("host") || (site && site !== "same-origin")) {
    return failure(403);
  }

  try {
    const account = await requireUser();
    // Reject a form left open when another tab switched accounts.
    if (request.headers.get("x-profile-id") !== account.id) return failure(412);

    if (request.method === "DELETE") {
      if (account.role !== "USER" || request.headers.get("x-confirm-delete") !== "delete") {
        return failure(403);
      }
      const result = await apiRequest("/users/me", { method: "DELETE" });
      if (result.status !== 204) return failure(502);
      const response = new NextResponse(null, { status: 204,
        headers: { "Cache-Control": "private, no-store" } });
      clearSessionCookies(response);
      return response;
    }

    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return failure(415);
    }
    const input = renameSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return failure(400);
    const updated = profileSchema.parse(await apiJson("/users/me", {
      method: "PATCH", body: { name: input.data.name },
    }));
    if (updated.id !== account.id) return failure(502);
    return reply(updated);
  } catch (error) {
    return failure(error instanceof ApiError && [400, 401, 403, 409, 429, 504].includes(error.status)
      ? error.status : 502);
  }
}

export { change as PATCH, change as DELETE };
