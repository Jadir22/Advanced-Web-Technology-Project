"use client";

import { useFormStatus } from "react-dom";
import { ActionButton } from "@/components/ui/lostlink";

function SubmitButton({
  label,
}: {
  label: string;
}) {
  const { pending } = useFormStatus();

  return (
    <ActionButton
      type="submit"
      disabled={pending}
      className="min-h-12 w-full"
    >
      {pending ? "Processing..." : label}
    </ActionButton>
  );
}

export default function PaymentForm({
  action,
  label,
}: {
  action: () => Promise<void>;
  label: string;
}) {
  return (
    <form action={action} className="w-full">
      <SubmitButton label={label} />
    </form>
  );
}