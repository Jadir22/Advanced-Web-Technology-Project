"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { ApiError, apiJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { uuid } from "../data";

import {
  getUnlockContext,
  getPaymentStatus,
  paymentResultSchema,
} from "./data";

async function verifyAccount(accountId: string) {
  const user = await requireUser("USER");

  if (user.id !== accountId) {
    throw new ApiError(403, "Account changed");
  }
}

function handlePaymentError(
  error: unknown,
  matchId: string
): never {
  const path = `/matches/${matchId}`;

  if (error instanceof ApiError) {
    if (error.status === 401) {
      redirect("/login");
    }

    if ([403, 404, 409].includes(error.status)) {
      redirect(path);
    }
  }

  redirect(`${path}/unlock?step=failed`);
}

function refreshPaymentPages(matchId: string) {
  revalidatePath(`/matches/${matchId}/unlock`);
  revalidatePath(`/matches/${matchId}`);
  revalidatePath("/matches");
  revalidatePath("/dashboard");
  revalidatePath("/payments/history");
  revalidatePath("/chat");
}

export async function startPayment(
  matchId: string,
  accountId: string
) {
  if (!uuid.safeParse(matchId).success) {
    redirect("/matches");
  }

  const path = `/matches/${matchId}/unlock`;

  let destination = path;

  try {
    await verifyAccount(accountId);

    const { payment } =
      await getUnlockContext(matchId);

    if (!payment.unlocked) {
      const result = paymentResultSchema.parse(
        await apiJson(
          `/payments/matches/${matchId}/initiate`,
          { method: "POST" }
        )
      );

      if (result.matchId !== matchId) {
        throw new Error("Invalid payment response");
      }

      const verified =
        await getPaymentStatus(matchId);

      if (verified.unlocked) {
        destination = path;
      } else {
        if (
          result.provider !== "MOCK" ||
          result.status !== "PENDING" ||
          verified.paymentStatus !== "PENDING" ||
          verified.paymentId !== result.id
        ) {
          throw new Error(
            "Pending payment could not be verified"
          );
        }

        destination = `${path}?step=checkout`;
      }
    }
  } catch (error) {
    handlePaymentError(error, matchId);
  }

  refreshPaymentPages(matchId);
  redirect(destination);
}

export async function confirmPayment(
  matchId: string,
  accountId: string,
  expectedPaymentId: string
) {
  if (!uuid.safeParse(matchId).success) {
    redirect("/matches");
  }

  const path = `/matches/${matchId}/unlock`;

  try {
    await verifyAccount(accountId);

    const { payment } =
      await getUnlockContext(matchId);

    if (!payment.unlocked) {
      if (
        !uuid.safeParse(expectedPaymentId).success ||
        !payment.paymentId ||
        payment.paymentStatus !== "PENDING" ||
        payment.paymentId !== expectedPaymentId
      ) {
        throw new Error(
          "No valid pending payment"
        );
      }

      const result = paymentResultSchema.parse(
        await apiJson(
          `/payments/${payment.paymentId}/mock-confirm`,
          { method: "POST" }
        )
      );

      if (
        result.id !== payment.paymentId ||
        result.matchId !== matchId ||
        result.provider !== "MOCK" ||
        result.status !== "SUCCESS"
      ) {
        throw new Error(
          "Payment confirmation not verified"
        );
      }

      const verified =
        await getPaymentStatus(matchId);

      if (
        !verified.unlocked ||
        verified.paymentStatus !== "SUCCESS" ||
        verified.paymentId !== result.id
      ) {
        throw new Error(
          "Match unlock not verified"
        );
      }
    }
  } catch (error) {
    handlePaymentError(error, matchId);
  }

  refreshPaymentPages(matchId);
  redirect(path);
}