import { ApiError, apiJson } from "@/lib/api";
import { reply } from "@/lib/auth-http";
import { clearSessionCookies } from "@/lib/auth-server";
import { requireUser } from "@/lib/session";
import { actionSchema, allReadSchema, notificationSchema } from "@/app/notifications/schema";

function failure(status: number) {
  const messages: Record<number, string> = {
    400: "Invalid read action",
    401: "Please sign in again",
    403: "Access denied",
    404: "Notification not found",
    409: "Notification state changed",
    412: "Your session changed. Reload this page.",
    415: "Send JSON",
    429: "Too many requests",
    504: "Request timed out",
    502: "Could not confirm the read action",
  };
  const response = reply({ message: messages[status] ?? messages[502] }, status);
  if (status === 401) clearSessionCookies(response);
  return response;
}

// Only these two owned, idempotent read operations are exposed. Nest scopes
// both operations to the authenticated actor; no recipient supplied by client.
export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) ||
      new URL(origin).host !== request.headers.get("host") || (site && site !== "same-origin")) {
    return failure(403);
  }
  try {
    const actor = await requireUser("USER");
    if (actor.id !== request.headers.get("x-notification-account")) return failure(412);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return failure(415);
    const input = actionSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return failure(400);

    if (input.data.action === "all") {
      return reply(allReadSchema.parse(await apiJson("/notifications/read-all", { method: "PATCH" })));
    }

    const id = input.data.id;
    const updated = notificationSchema.parse(await apiJson(`/notifications/${id}/read`, { method: "PATCH" }));
    if (updated.id !== id || !updated.isRead) return failure(502);
    return reply(updated);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 502;
    return failure([400, 401, 403, 404, 409, 412, 415, 429, 504].includes(status) ? status : 502);
  }
}
