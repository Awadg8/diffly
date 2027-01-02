"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const IDEAS = ["Change the banner image", "Fix the contact form", "Add a pricing page"];

/** The reader's own request, which then goes through the scene. It never leaves the page. */
export function TryIt({ onSend }: { onSend: (request: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="rise-in mt-6 max-w-[30rem] sm:mt-8"
      onSubmit={(event) => {
        event.preventDefault();
        const request = text.trim() || IDEAS[0]!;
        setText(request);
        // Puts away the keyboard of a phone, which would cover what happens next.
        (document.activeElement as HTMLElement | null)?.blur();
        onSend(request);
      }}
    >
      <label htmlFor="own-request" className="text-base font-medium">
        Try it: what should change on your website?
      </label>
      <div className="mt-2 flex h-12 items-center rounded-lg border border-line-strong bg-bg pr-1.5 pl-4 focus-within:border-accent">
        <input
          id="own-request"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={60}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={IDEAS[0]}
          // 16px keeps phones from zooming in.
          className="min-w-0 flex-1 bg-transparent text-[1rem] outline-none placeholder:text-muted"
        />
        <Button type="submit" variant="primary" className="h-9">
          Send it <ArrowRight aria-hidden />
        </Button>
      </div>
      <div className="mt-3 hidden flex-wrap gap-2 sm:flex">
        {IDEAS.slice(1).map((idea) => (
          <Button key={idea} size="sm" onClick={() => setText(idea)}>
            {idea}
          </Button>
        ))}
      </div>
    </form>
  );
}
