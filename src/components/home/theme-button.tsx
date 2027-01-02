"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

/** Switches between light and dark. The choice also holds in the app, where the account menu can undo it. */
export function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Switch between light and dark mode"
      title="Switch between light and dark mode"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* Chosen in CSS, because the server does not know the theme. Each shows what a click leads to. */}
      <Sun aria-hidden className="hidden animate-[theme-icon_400ms_cubic-bezier(0.16,1,0.3,1)] dark:block" />
      <Moon aria-hidden className="animate-[theme-icon_400ms_cubic-bezier(0.16,1,0.3,1)] dark:hidden" />
    </Button>
  );
}
