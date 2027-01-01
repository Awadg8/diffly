"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error("[diffly] Page error", error), [error]);
  return (
    <EmptyState
      title="This page couldn’t be shown"
      description="Your data is safe. Try again, and tell an admin if it keeps happening."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
