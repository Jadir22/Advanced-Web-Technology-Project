
"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import {
  uuid,
  decisionSchema,
  getMatchPreview,
} from "./data";

export async function recordDecision(
  matchId: string,
  accountId: string,
  formData: FormData
) {
  const parsedId = uuid.safeParse(matchId);

  if (!parsedId.success) {
    redirect("/matches");
  }

  const path = `/matches/${parsedId.data}`;

  const decision = z.enum([
    "CONFIRM",
    "REJECT",
  ]).safeParse(formData.get("decision"));

  if (!decision.success) {
    redirect(`${path}?error=invalid`);
  }

  try {
    const user = await requireUser("USER");

    if (user.id !== accountId) {
      throw new ApiError(403, "Account changed");
    }

    const match = await getMatchPreview(matchId);

    if (!match) {
      throw new ApiError(404, "Match unavailable");
    }

    const ownConfirmed =
      match.ownReport.reportType === "LOST"
        ? match.lostConfirmed
        : match.foundConfirmed;

    if (match.status !== "PENDING" || ownConfirmed) {
      throw new ApiError(409, "Match already updated");
    }

    const result = decisionSchema.parse(
      await apiJson(`/matches/${matchId}/decision`, {
        method: "POST",
        body: {
          decision: decision.data,
        },
      })
    );

    if (result.matchId !== matchId) {
      throw new Error("Invalid decision response");
    }

    if (
      decision.data === "REJECT" &&
      result.status !== "REJECTED"
    ) {
      throw new Error("Rejection not verified");
    }

    if (decision.data === "CONFIRM") {
      const confirmed =
        match.ownReport.reportType === "LOST"
          ? result.lostConfirmed
          : result.foundConfirmed;

      if (!confirmed || result.status === "REJECTED") {
        throw new Error("Confirmation not verified");
      }
    }
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect("/login");

      if ([403, 404].includes(error.status)) {
        redirect(`${path}?error=access`);
      }

      if (error.status === 409) {
        redirect(`${path}?error=changed`);
      }
    }

    redirect(`${path}?error=failed`);
  }

  revalidatePath("/matches");
  revalidatePath(path);
  revalidatePath("/dashboard");

  if (decision.data === "REJECT") {
    redirect("/matches?status=REJECTED");
  }

  redirect(path);
}
