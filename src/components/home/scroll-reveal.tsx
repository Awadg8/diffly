"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Reveals the text inside as it scrolls up into view, and hides it again on the way back. */
export function ScrollReveal({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    let frame = 0;
    const update = () => {
      const vh = window.innerHeight;
      const { top } = element.getBoundingClientRect();
      // At the very end of the page there is nothing left to scroll, so finish by then.
      const left = document.documentElement.scrollHeight - vh - window.scrollY;
      const shown = left < 4 ? 1 : (vh * 0.96 - top) / (vh * 0.34);
      element.style.setProperty("--reveal", Math.min(Math.max(shown, 0), 1).toFixed(3));
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
