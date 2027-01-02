"use client";

import { ArrowRight } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Telegram } from "./telegram";

/** The way into the app: the login page, or the dashboard for someone already signed in. */
export function EntryLink({ large }: { large?: boolean }) {
  const signedIn = useAuth().status === "ready";
  const label = signedIn ? "Open dashboard" : "Sign in";
  return (
    <ButtonLink
      href={signedIn ? "/dashboard" : "/login"}
      variant="primary"
      className={cn(large && "h-12 gap-2 rounded-lg px-6 text-base")}
    >
      {/* The key plays it again when the label changes. */}
      <Telegram key={label} delay={large ? 0.8 : 0.3}>
        {label}
      </Telegram>
      {large && <ArrowRight aria-hidden />}
    </ButtonLink>
  );
}
