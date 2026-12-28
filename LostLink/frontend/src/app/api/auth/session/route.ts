import { ApiError } from "@/lib/api";
import { authError, reply } from "@/lib/auth-http";
import { clearSessionCookies } from "@/lib/auth-server";
import { requireUser } from "@/lib/session";

export async function GET() {
  try {
    return reply({ user: await requireUser() });
  } catch (error) {
    const response = authError(error);
    if (error instanceof ApiError && error.status === 401) clearSessionCookies(response);
    return response;
  }
}
