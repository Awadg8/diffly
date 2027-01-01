"use client";

import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** The way into the app: the login page, or the dashboard for someone already signed in. */
export function EntryLink({ large }: { large?: boolean }) {
  const signedIn = useAuth().status === "ready";
  return (
    <ButtonLink
      href={signedIn ? "/dashboard" : "/login"}
      variant="primary"
      className={cn(large && "h-12 gap-2 rounded-lg px-6 text-base")}
    >
      {signedIn ? "Open dashboard" : "Sign in"}
      {large && <ArrowRight aria-hidden />}
    </ButtonLink>
  );
}
