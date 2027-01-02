"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";

let lenis: Lenis | null = null;

/** Eases wheel scrolling while the homepage is open. The app behind the login keeps normal scrolling. */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const created = new Lenis({ autoRaf: true, lerp: 0.09 });
    lenis = created;
    return () => {
      created.destroy();
      if (lenis === created) lenis = null;
    };
  }, []);
  return null;
}

/** Scrolls through Lenis when it runs, since it would otherwise fight the change. */
export function scrollToPosition(top: number, { instant = false, duration = 1.4 } = {}) {
  // Long moves keep an even pace, so what they pass can be watched. The reader can take over at any time.
  const easing = duration > 3 ? (t: number) => (1 - Math.cos(Math.PI * t)) / 2 : undefined;
  if (lenis) lenis.scrollTo(top, instant ? { immediate: true } : { duration, easing });
  else window.scrollTo({ top, behavior: "instant" });
}
