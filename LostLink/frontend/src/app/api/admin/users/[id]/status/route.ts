import { z } from "zod";
import { ApiError, apiJson } from "@/lib/api";
import { reply } from "@/lib/auth-http";
import { requireUser } from "@/lib/session";
import { clearSessionCookies } from "@/lib/auth-server";
import { accountSchema, statusSchema } from "@/app/admin/users/schema";

function failure(status: number) {
  const messages: Record<number, string> = {
    400: "Invalid status request",
    401: "Please sign in again",
    403: "Account status change is forbidden",
    404: "Account not found",
    409: "Account changed. Reload the list before retrying.",
    412: "Your session changed. Reload the page.",
    415: "Send JSON",
    429: "Too many requests",
    504: "Request timed out",
    502: "Could not confirm the update",
  };
  const response = reply({ message: messages[status] ?? messages[502] }, status);
  if (status === 401) clearSessionCookies(response);
  return response;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Cookies are never sent to a Client Component. Require a same-origin JSON
  // request and recheck the currently authenticated role near every mutation.
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) ||
      new URL(origin).host !== request.headers.get("host") || (site && site !== "same-origin")) {
    return failure(403);
  }
  try {
    const actor = await requireUser("ADMIN");
    if (actor.id !== request.headers.get("x-admin-id")) return failure(412);
    const id = z.uuid().safeParse((await params).id);
    if (!id.success) return failure(400);
    if (id.data === actor.id) return failure(403);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return failure(415);
    }
    const parsed = statusSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return failure(400);
    // Nest independently protects every ADMIN target, including other admins,
    // and accepts only a boolean isActive. Never send a role or other fields.
    const updated = accountSchema.parse(await apiJson(`/users/${id.data}/status`, {
      method: "PATCH", body: parsed.data,
    }));
    if (updated.id !== id.data || updated.role !== "USER" || updated.isActive !== parsed.data.isActive) {
      return failure(502);
    }
    return reply(updated);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 502;
    return failure([400, 401, 403, 404, 409, 412, 415, 429, 504].includes(status) ? status : 502);
  }
}
