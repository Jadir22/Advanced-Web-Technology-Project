"use client";

import { ActionButton, Feedback } from "@/components/ui/lostlink";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <main className="m-auto p-6">
      <Feedback state="error" title="Could not load dashboard">
        <ActionButton onClick={reset}>Try again</ActionButton>
      </Feedback>
    </main>
  );
}
