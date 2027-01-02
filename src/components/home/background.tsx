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

interface Wave {
  x: number;
  y: number;
  age: number;
  strength: number;
}

const GRID = 36;
const REACH = 170;
const WAVE_SPEED = 820;
const WAVE_SECONDS = 1.5;

let waves: Wave[] = [];
/** Sends a ring through the background from a point on screen. */
export function ripple(x: number, y: number, strength = 1) {
  waves = [...waves.slice(-4), { x, y, age: 0, strength }];
}

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);

/**
 * The page's backdrop: a grid of dots with dust drifting over it. Where the pointer passes, dots
 * open into plus signs, as in a diff. Clicks send out a ring of minus signs. Scrolling moves it all.
 */
export function Background() {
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
    const pointer = { x: -1e4, y: -1e4, lastX: -1e4, lastY: -1e4, heat: 0 };
    let particles: Particle[] = [];
    /** How far each dot has opened, 0 to 1, and how much of it is a minus. Row by row. */
    let open = new Float32Array(0);
    let minus = new Float32Array(0);
    let columns = 0;
    let rows = 0;
    let shift = 0;
    let dots: CanvasPattern | null = null;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let busyAt = 0;
    let scroll = window.scrollY;
    let speed = 0;

    /** The grid trails the page. Rows that leave at one edge come back empty at the other. */
    const scrollGrid = (moved: number) => {
      shift -= moved * 0.22;
      const steps = Math.floor(shift / GRID);
      if (!steps) return;
      shift -= steps * GRID;
      for (const values of [open, minus]) {
        if (Math.abs(steps) >= rows) values.fill(0);
        else if (steps > 0) {
          values.copyWithin(steps * columns, 0);
          values.fill(0, 0, steps * columns);
        } else {
          values.copyWithin(0, -steps * columns);
          values.fill(0, values.length + steps * columns);
        }
      }
    };

    const updateGrid = (delta: number) => {
      const fade = Math.exp(-delta * 1.9);
      const travelled = Math.hypot(pointer.x - pointer.lastX, pointer.y - pointer.lastY);
      pointer.lastX = pointer.x;
      pointer.lastY = pointer.y;
      // A resting pointer leaves a small glow, a moving one a bright trail.
      pointer.heat = Math.max(pointer.heat * Math.exp(-delta * 2.5), clamp(travelled / 22));
      for (const wave of waves) wave.age += delta;
      waves = waves.filter((wave) => wave.age < WAVE_SECONDS);

      for (let row = 0, i = 0; row < rows; row++) {
        const y = (row - 1) * GRID + shift;
        for (let column = 0; column < columns; column++, i++) {
          const x = column * GRID + GRID / 2;
          let value = open[i]! * fade;
          let sign = minus[i]! * fade;
          const near = clamp(1 - Math.hypot(x - pointer.x, y - pointer.y) / REACH);
          if (near > 0) {
            value = Math.max(value, near * near * (3 - 2 * near) * (0.5 + 0.5 * pointer.heat));
            sign *= 1 - near;
          }
          for (const wave of waves) {
            const ring = clamp(1 - Math.abs(Math.hypot(x - wave.x, y - wave.y) - wave.age * WAVE_SPEED) / 70);
            const force = ring * (1 - wave.age / WAVE_SECONDS) * wave.strength;
            if (force > value) {
              value = force;
              sign = 1;
            }
          }
          open[i] = value;
          minus[i] = sign;
        }
      }
    };

    const drawGrid = () => {
      // All the dots in one go. Those that have opened are wiped out again below.
      context.save();
      context.translate(0, shift - GRID / 2);
      context.globalAlpha = 0.13;
      context.fillStyle = dots!;
      context.fillRect(0, -GRID, width, height + GRID * 2);
      context.restore();
      for (let row = 0, i = 0; row < rows; row++)
        for (let column = 0; column < columns; column++, i++)
          if (open[i]! >= 0.04) context.clearRect(column * GRID + GRID / 2 - 2, (row - 1) * GRID + shift - 2, 4, 4);

      context.lineCap = "butt";
      for (let row = 0, i = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++, i++) {
          const value = open[i]!;
          if (value < 0.04) continue;
          let x = column * GRID + GRID / 2;
          let y = (row - 1) * GRID + shift;
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy) || 1;
          const push = clamp(1 - distance / REACH) * 12;
          x += (dx / distance) * push;
          y += (dy / distance) * push;
          const isMinus = minus[i]! > 0.03;
          const arm = 1 + value * 5;
          // Opens with a quarter turn.
          const angle = (1 - value) * (Math.PI / 2);
          const cos = Math.cos(angle) * arm;
          const sin = Math.sin(angle) * arm;
          // Minus signs stay faint, or they would look like struck-out text where they cross it.
          context.globalAlpha = 0.13 + value * (isMinus ? 0.32 : 0.6);
          context.strokeStyle = isMinus ? ink : accent;
          context.lineWidth = 1.5;
          context.beginPath();
          if (isMinus) {
            context.moveTo(x - arm, y);
            context.lineTo(x + arm, y);
          } else {
            context.moveTo(x - cos, y - sin);
            context.lineTo(x + cos, y + sin);
            context.moveTo(x + sin, y - cos);
            context.lineTo(x - sin, y + cos);
          }
          context.stroke();
        }
      }
    };

    const drawParticles = (time: number) => {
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

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      drawGrid();
      drawParticles(time);
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // Drifting dust needs only half the frames. Anything that answers the reader gets them all.
      if (window.scrollY !== scroll || waves.length || pointer.x !== pointer.lastX || pointer.y !== pointer.lastY) busyAt = now;
      if (now - busyAt > 600 && now - last < 30) return;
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
      scrollGrid(moved);
      updateGrid(delta);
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
      // One cell of the grid, drawn at the screen's own resolution.
      const cell = document.createElement("canvas");
      cell.width = cell.height = Math.round(GRID * ratio);
      const pen = cell.getContext("2d")!;
      pen.scale(ratio, ratio);
      pen.fillStyle = ink;
      pen.fillRect(GRID / 2 - 0.75, GRID / 2 - 0.75, 1.5, 1.5);
      dots = context.createPattern(cell, "repeat");
      dots!.setTransform(new DOMMatrix().scale(GRID / cell.width));
      columns = Math.ceil(width / GRID);
      // One spare row above and below, for the shift.
      rows = Math.ceil(height / GRID) + 2;
      open = new Float32Array(columns * rows);
      minus = new Float32Array(columns * rows);
      // Phones resize whenever the address bar moves. Keep the dust unless the width changed.
      if (before.width !== width) {
        particles = Array.from({ length: Math.min(110, Math.round((width * height) / 11000)) }, (_, i) => ({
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
      // Coming in from outside the window is not a fast movement across it.
      if (pointer.x < -1e3) Object.assign(pointer, { lastX: event.clientX, lastY: event.clientY });
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    const onLeave = () => Object.assign(pointer, { x: -1e4, y: -1e4, lastX: -1e4, lastY: -1e4 });
    const onPress = (event: PointerEvent) => ripple(event.clientX, event.clientY);

    waves = [];
    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    if (!still) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("pointerdown", onPress, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPress);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [resolvedTheme]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}
