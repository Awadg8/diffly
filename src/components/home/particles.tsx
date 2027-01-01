"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  /** 0 is far away, 1 is close: closer ones are larger, brighter and move more. */
  depth: number;
  phase: number;
  accent: boolean;
}

/** A quiet field of dust behind the page. It drifts, parts around the pointer and streaks when scrolling. */
export function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext("2d");
    if (!context) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = getComputedStyle(document.documentElement);
    const ink = style.getPropertyValue("--fg");
    const accent = style.getPropertyValue("--accent");
    const pointer = { x: -1e4, y: -1e4 };
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let scroll = window.scrollY;
    let speed = 0;

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      context.lineCap = "round";
      for (const p of particles) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distance = Math.hypot(dx, dy) || 1;
        const push = Math.max(0, 1 - distance / 150) ** 2 * 34 * p.depth;
        const x = p.x + (dx / distance) * push;
        const y = p.y + (dy / distance) * push;
        const streak = Math.max(-46, Math.min(46, speed * p.depth * 0.9));
        context.globalAlpha = (0.18 + p.depth * 0.4) * (0.75 + 0.25 * Math.sin(time * 0.9 + p.phase));
        context.strokeStyle = p.accent ? accent : ink;
        context.lineWidth = 1.2 + p.depth * 2.6;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x, y + streak + 0.01);
        context.stroke();
      }
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      const moved = window.scrollY - scroll;
      scroll = window.scrollY;
      speed += (moved - speed) * 0.16;
      for (const p of particles) {
        p.x += Math.sin(now * 0.00018 + p.phase) * 7 * p.depth * delta;
        p.y -= (4 + p.depth * 9) * delta + moved * p.depth * 0.3;
        // Leaving one edge means coming back at the other.
        p.y = ((((p.y + 50) % (height + 100)) + height + 100) % (height + 100)) - 50;
        p.x = ((p.x % width) + width) % width;
      }
      draw(now / 1000);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      const before = { width, height };
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      // Phones resize whenever the address bar moves. Keep the field unless the width changed.
      if (before.width !== width) {
        particles = Array.from({ length: Math.min(180, Math.round((width * height) / 7000)) }, (_, i) => ({
          x: Math.random() * width,
          y: Math.random() * height,
          depth: Math.random() ** 1.6,
          phase: Math.random() * Math.PI * 2,
          accent: i % 4 === 0,
        }));
      }
      draw(0);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (still || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };

    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    if (!still) window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [resolvedTheme]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}
