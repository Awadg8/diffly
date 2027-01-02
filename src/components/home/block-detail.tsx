"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { Detail } from "./sample";

const WIDTH = 300;
const EDGE = 16;
/** Scrolling further than this moves on from the block. */
const PASSED = 60;

export interface OpenBlock {
  detail: Detail;
  x: number;
  y: number;
}

/** What is behind a block of the scene, shown beside it. On small screens it lies along the edge that is further away. */
export function BlockDetail({ open, onClose }: { open: OpenBlock; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { detail, x, y } = open;

  useEffect(() => {
    const element = ref.current!;
    const before = document.activeElement as HTMLElement | null;
    const start = window.scrollY;
    if (window.innerWidth >= 640) {
      const { height } = element.getBoundingClientRect();
      const right = x + 24 + WIDTH <= window.innerWidth - EDGE;
      element.style.left = `${Math.max(EDGE, right ? x + 24 : x - 24 - WIDTH)}px`;
      element.style.top = `${Math.min(Math.max(y - height / 2, 72), window.innerHeight - height - EDGE)}px`;
    } else {
      const above = y > window.innerHeight / 2;
      element.style.top = above ? "4.5rem" : "auto";
      element.style.bottom = above ? "auto" : "1rem";
    }
    element.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    const onScroll = () => Math.abs(window.scrollY - start) > PASSED && onClose();
    // The scene answers its own clicks, and may open another block instead.
    const onPress = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!element.contains(target) && !target.closest("canvas, [data-opens-block]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", onPress);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", onPress);
      // Back to the button it was opened with, if focus is not already elsewhere.
      if (element.contains(document.activeElement) || document.activeElement === document.body) before?.focus({ preventScroll: true });
    };
  }, [x, y, onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={detail.title}
      tabIndex={-1}
      className="fixed inset-x-4 bottom-4 z-30 animate-[detail-in_280ms_cubic-bezier(0.16,1,0.3,1)] rounded-lg border bg-bg p-4 shadow-pop outline-none sm:inset-x-auto sm:bottom-auto sm:w-[300px]"
    >
      <p className="pr-8 text-sm text-muted">{detail.label}</p>
      <p className="mt-0.5 text-[1.0625rem] leading-snug font-semibold tracking-tight text-pretty break-words">{detail.title}</p>
      {detail.rows && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {detail.rows.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {detail.text && <p className="mt-3 text-sm text-pretty text-muted">{detail.text}</p>}
      <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="absolute top-2 right-2">
        <X aria-hidden />
      </Button>
    </div>
  );
}
