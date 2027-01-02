"use client";

import { useEffect } from "react";
import { measure } from "./scroll-rail";
import { scrollToPosition } from "./smooth-scroll";
import { useThemeSwitch } from "./theme-button";

/** Left and right move between sections, T switches the theme. Up and down keep scrolling as usual. */
export function Shortcuts() {
  const switchTheme = useThemeSwitch();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      // These use the same keys themselves.
      if ((event.target as HTMLElement).closest("input, textarea, select, [role=tablist], [role=dialog]")) return;
      if (event.key.toLowerCase() === "t") return switchTheme();
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const targets = measure().map((stop) => stop.target);
      const here = window.scrollY;
      const next =
        event.key === "ArrowRight" ? targets.find((top) => top > here + 8) : targets.findLast((top) => top < here - 8);
      if (next !== undefined) scrollToPosition(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [switchTheme]);

  return null;
}

const Key = ({ children }: { children: string }) => (
  <kbd className="grid size-6 place-items-center rounded-sm border border-line-strong font-sans text-xs text-fg">{children}</kbd>
);

/** Only where there is likely to be a keyboard. */
export const ShortcutHint = () => (
  <p className="mt-16 hidden items-center gap-2 text-sm text-muted lg:flex">
    <Key>←</Key>
    <Key>→</Key>
    <span className="mr-4">Move between sections</span>
    <Key>T</Key>
    <span>Switch theme</span>
  </p>
);
