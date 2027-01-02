"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useCallback } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";

const ID = "theme-button";

/** Switches the theme. The new one spreads over the page in a circle from the button. */
export function useThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  return useCallback(() => {
    const change = () => setTheme(resolvedTheme === "dark" ? "light" : "dark");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) return change();
    const rect = document.getElementById(ID)!.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const root = document.documentElement;
    // Only this transition looks like this. Others keep the browser's own.
    root.classList.add("switching-theme");
    const transition = document.startViewTransition(() => flushSync(change));
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      // Skipped, for example because the tab is hidden. The theme has changed all the same.
      .catch(() => {});
    void transition.finished.finally(() => root.classList.remove("switching-theme"));
  }, [resolvedTheme, setTheme]);
}

/** The choice also holds in the app, where the account menu can undo it. */
export function ThemeButton() {
  const onClick = useThemeSwitch();
  return (
    <Button
      id={ID}
      variant="ghost"
      size="icon"
      aria-label="Switch between light and dark mode"
      aria-keyshortcuts="T"
      title="Switch between light and dark mode (T)"
      onClick={onClick}
    >
      {/* Chosen in CSS, because the server does not know the theme. Each shows what a click leads to. */}
      <Sun aria-hidden className="hidden animate-[theme-icon_400ms_cubic-bezier(0.16,1,0.3,1)] dark:block" />
      <Moon aria-hidden className="animate-[theme-icon_400ms_cubic-bezier(0.16,1,0.3,1)] dark:hidden" />
    </Button>
  );
}
