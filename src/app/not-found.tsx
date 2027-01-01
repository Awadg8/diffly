import { Wordmark } from "@/components/layout/brand";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <div className="text-center">
        <Wordmark />
        <EmptyState
          className="py-6"
          title="This page doesn’t exist"
          description="The link may be old or mistyped."
          action={<ButtonLink href="/dashboard">Go to dashboard</ButtonLink>}
        />
      </div>
    </main>
  );
}
