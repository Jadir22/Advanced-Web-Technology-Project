import { z } from "zod";
import { apiJson, ApiError } from "@/lib/api";
import { reply } from "@/lib/auth-http";
import { requireUser } from "@/lib/session";
import { fields, imageError, maxImage, reportInput } from "@/components/report-form/contract";

function failure(error: unknown) {
  const status = error instanceof ApiError ? error.status : 502;
  const messages: Record<number, string> = {
    400: "Check the submitted fields or image format.",
    401: "Your session expired. Sign in again.",
    403: "Access denied.", 404: "This item is no longer available.",
    409: "This request conflicts with the current report.",
    413: "Image exceeds 5 MB.", 429: "Too many requests. Please wait.",
  };
  return reply({ message: messages[status] ?? "Service unavailable. Check your reports before retrying." }, status);
}

export async function GET(request: Request) {
  try {
    await requireUser("USER");
    const id = new URL(request.url).searchParams.get("categoryId");
    if (!z.uuid().safeParse(id).success) return reply({ message: "Invalid category." }, 400);
    const rows = fields.parse(await apiJson("/categories/" + id + "/fields", { auth: false }));
    return reply(rows.sort((a, b) => a.sortOrder - b.sortOrder));
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")
      || (site && site !== "same-origin")) return reply({ message: "Same origin required." }, 403);
  try {
    await requireUser("USER");
    const id = new URL(request.url).searchParams.get("reportId");
    const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (id !== null) {
      if (!z.uuid().safeParse(id).success || type !== "multipart/form-data") return failure(new ApiError(400, ""));
      if (Number(request.headers.get("content-length")) > maxImage + 65536) return failure(new ApiError(413, ""));
      const data = await request.formData().catch(() => null);
      const file = data?.get("file");
      if (!(file instanceof File) || imageError(file)) return failure(new ApiError(400, ""));
      const body = new FormData();
      body.set("file", file);
      const image = z.object({ id: z.uuid(), reportId: z.literal(id) })
        .parse(await apiJson("/reports/" + id + "/images", { method: "POST", body }));
      return reply(image, 201);
    }
    if (type !== "application/json") return reply({ message: "JSON required." }, 415);
    const parsed = reportInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return failure(new ApiError(400, ""));
    const report = z.object({ id: z.uuid() }).parse(await apiJson("/reports", { method: "POST", body: parsed.data }));
    return reply(report, 201);
  } catch (error) { return failure(error); }
}
