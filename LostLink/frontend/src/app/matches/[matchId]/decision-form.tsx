
"use client";

import { useFormStatus } from "react-dom";
import { ActionButton } from "@/components/ui/lostlink";

function Buttons() {
  const { pending } = useFormStatus();

  return (
    <div className="flex flex-wrap gap-3">
      <ActionButton
        type="submit"
        tone="secondary"
        name="decision"
        value="REJECT"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm("Reject this potential match?")) {
            event.preventDefault();
          }
        }}
      >
        No, Not My Item
      </ActionButton>

      <ActionButton
        type="submit"
        name="decision"
        value="CONFIRM"
        disabled={pending}
      >
        {pending ? "Processing..." : "Yes, Confirm Match"}
      </ActionButton>
    </div>
  );
}

export default function DecisionForm({
  action,
}: {
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <Buttons />
    </form>
  );
}
