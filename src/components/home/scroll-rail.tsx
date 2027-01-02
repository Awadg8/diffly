"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, type PointerEvent } from "react";
import { ripple } from "./background";
import { SECTIONS } from "./sections";
import { scrollToPosition } from "./smooth-scroll";

const HEADER = 56;
const WIDTH = 56;
/** Room above and below the marker's path, so its label stays visible at both ends. */
const INSET = 20;
const TICK_GAP = 26;
const LINE = 22;
const CURRENT_SCALE = 1.5;
/** How far right of the names, and so how close to the ruler, they ride. */
const RIDE = 20;
/** Higher means fewer letters are on the move at once. */
const STAGGER = 2;
/** Height of one digit in the counter. */
const DIGIT = 14;
/** Ends on another 0, so 9 can roll on to 0 without running back. */
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

const clamp = (n: number, min = 0, max = 1) => Math.min(Math.max(n, min), max);
const smooth = (t: number) => t * t * (3 - 2 * t);
const scrollRange = () => Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
const trackHeight = () => window.innerHeight - HEADER - INSET * 2;

interface Point {
  x: number;
  y: number;
}
/** A curve from one point to another that is pulled towards the corner. */
const bend = (from: Point, corner: Point, to: Point, t: number): Point => {
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * corner.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * corner.y + t * t * to.y,
  };
};

interface Stop {
  /** Scroll position where the section becomes the current one. */
  start: number;
  /** Where choosing its name goes: halfway through the scene. */
  target: number;
}

/** Where each wheel of a three-digit counter stands. A wheel turns while the one to its right goes from 9 to 0. */
function wheels(value: number): number[] {
  const ones = value % 10;
  const tens = (Math.floor(value / 10) % 10) + Math.max(ones - 9, 0);
  const hundreds = Math.floor(value / 100) + Math.max((value % 100) - 99, 0);
  return [hundreds, tens, ones];
}

/** Where each section is. Measured when needed, because section heights follow the window. */
export function measure(): Stop[] {
  const vh = window.innerHeight;
  const range = scrollRange();
  return SECTIONS.map((name, i) => {
    const element = document.querySelector<HTMLElement>(`[data-section="${name}"]`);
    if (!element || i === 0) return { start: 0, target: 0 };
    const rect = element.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    const held = element.dataset.held !== undefined && rect.height > vh * 1.05;
    const start = Math.min(held ? top : top - HEADER, range);
    return { start, target: held ? Math.min(top + (rect.height - vh) * 0.55, range) : start };
  });
}

/**
 * The homepage's scrollbar: a ruler to click or drag, and the section names.
 * Names wait at the bottom. As a section scrolls in, its name peels off letter by letter, rides up
 * the ruler level with the section, and peels off again into the list at the top.
 */
export function ScrollRail() {
  const ruler = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hover = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const digits = useRef<(HTMLSpanElement | null)[]>([]);
  const names = useRef<(HTMLButtonElement | null)[]>([]);
  const dragging = useRef(false);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const context = canvas.current!.getContext("2d")!;
    const style = getComputedStyle(root);
    const ink = style.getPropertyValue("--fg");
    const accent = style.getPropertyValue("--accent");
    const font = `10px ${getComputedStyle(canvas.current!).fontFamily}`;
    // Measured when the page changes size, not on every frame.
    let stops = measure();
    let range = scrollRange();
    let frame = 0;
    let counting = 0;
    let goal = 0;
    let rolledAt = 0;
    let section = -1;
    let count = Math.round(clamp(window.scrollY / range) * 100);

    const showCount = () =>
      wheels(count).forEach((wheel, i) => {
        digits.current[i]!.style.transform = `translateY(${-wheel * DIGIT}px)`;
      });
    /** React removes the elements shortly before this effect is cleaned up, and a frame can fall in between. */
    const removed = () => !canvas.current;
    /** Rolls towards the goal and always comes to rest on whole digits. */
    const roll = (now: number) => {
      if (removed()) return;
      const seconds = Math.min((now - rolledAt) / 1000, 0.1);
      rolledAt = now;
      const left = goal - count;
      // Never slower than this, so the last digit clicks into place instead of creeping.
      const step = Math.max(Math.abs(left) * (1 - Math.exp(-9 * seconds)), 5 * seconds);
      count = still || Math.abs(left) <= step ? goal : count + Math.sign(left) * step;
      showCount();
      counting = count === goal ? 0 : requestAnimationFrame(roll);
    };

    const drawRuler = (at: number) => {
      const height = window.innerHeight - HEADER;
      const marker = INSET + at * trackHeight();
      // The counter hangs under the marker, and sits on top of it where the page ends.
      const label = marker + (at > 0.97 ? -12 : 12);
      counter.current!.style.transform = `translateY(${label - DIGIT / 2}px)`;
      // The ruler slides against the marker, so the marker always points at its own value.
      const y = (percent: number) => marker + (percent - at * 100) * TICK_GAP;
      const line = (top: number, width: number, color: string, alpha: number, thickness = 1) => {
        context.globalAlpha = alpha;
        context.fillStyle = color;
        context.fillRect(WIDTH - width, top - thickness / 2, width, thickness);
      };
      context.clearRect(0, 0, WIDTH, height);
      context.font = font;
      context.textAlign = "right";
      context.textBaseline = "middle";
      for (let percent = 0; percent <= 100; percent++) {
        const top = y(percent);
        if (top < -10 || top > height + 10) continue;
        // Lines fade out where they would run through the counter.
        const clear = clamp((Math.abs(top - label) - 6) / 6);
        const near = clamp(1 - Math.abs(top - marker) / 90);
        const major = percent % 5 === 0;
        line(top, (major ? 16 : 8) + near * near * 12, ink, ((major ? 0.45 : 0.22) + near * 0.3) * clear);
        if (percent % 10 === 0 && Math.abs(top - marker) > 24) {
          context.globalAlpha = 0.6;
          context.fillText(String(percent), WIDTH - 24, top);
        }
      }
      // Where each section begins.
      for (const { start } of stops) line(y((start / range) * 100), 16, accent, 0.9, 2);
      line(marker, WIDTH, accent, 1, 2);
    };

    /** Each letter's centre, measured back from the end of its name. */
    let letters: { element: HTMLElement; back: number }[][] = [];
    const measureLetters = () => {
      letters = names.current.map((name) =>
        [...name!.children].map((child) => {
          const element = child as HTMLElement;
          return { element, back: name!.offsetWidth - element.offsetLeft - element.offsetWidth / 2 };
        }),
      );
    };

    const placeNames = (scroll: number) => {
      const height = window.innerHeight - HEADER;
      const travel = stops.map(({ start }, i) => {
        // Where the top of the section is on screen.
        const y = start - scroll;
        if (i === 0 || (still && y < height * 0.15)) return { y, leave: 1, arrive: 1 };
        if (still) return { y, leave: 0, arrive: 0 };
        return { y, leave: clamp((height - y) / (height * 0.4)), arrive: clamp((height * 0.34 - y) / (height * 0.32)) };
      });
      const current = travel.findLastIndex(({ arrive }) => arrive > 0.5);
      // A new section announces itself from the marker.
      if (section >= 0 && current !== section && !still) {
        ripple(window.innerWidth - WIDTH / 2, HEADER + INSET + clamp(scroll / range) * trackHeight(), 0.7);
      }
      section = current;

      names.current.forEach((name, i) => {
        const { y, leave, arrive } = travel[i]!;
        // Only the current name is large, until the next one takes its place.
        const large = 1 - smooth(travel[i + 1]?.arrive ?? 0);
        const scale = 1 + (CURRENT_SCALE - 1) * large;
        const top = 28 + i * LINE + large * 6;
        const bottom = height - 28 - (SECTIONS.length - 1 - i) * LINE;
        const ride = clamp(y, top + 28, height * 0.74);
        const count = letters[i]!.length;

        letters[i]!.forEach(({ element, back }, index) => {
          // The last letter is nearest the ruler, so it goes first.
          const turn = ((count - 1 - index) / Math.max(count - 1, 1)) * STAGGER;
          const on = smooth(clamp(leave * (1 + STAGGER) - turn));
          const off = smooth(clamp(arrive * (1 + STAGGER) - turn));
          const upright = { x: RIDE, y: ride + back };
          const at =
            off > 0
              ? // Rises into its place from below, clear of the letters that are already there.
                bend(upright, { x: -back * scale, y: top + 56 }, { x: -back * scale, y: top }, off)
              : bend({ x: -back, y: bottom }, { x: RIDE, y: bottom }, upright, on);
          const size = 1 + (scale - 1) * off;
          element.style.transform = `translate(${at.x + back}px, ${at.y - LINE / 2}px) rotate(${(off - on) * 90}deg) scale(${size})`;
          element.style.opacity = String(0.55 + 0.2 * on * (1 - off) + 0.45 * off * large);
        });
        if (i === current) name!.setAttribute("aria-current", "true");
        else name!.removeAttribute("aria-current");
      });
    };

    const update = () => {
      if (removed()) return;
      const at = clamp(window.scrollY / range);
      drawRuler(at);
      placeNames(window.scrollY);
      goal = Math.round(at * 100);
      if (!counting) {
        rolledAt = performance.now();
        counting = requestAnimationFrame(roll);
      }
      ruler.current!.setAttribute("aria-valuenow", String(Math.round(at * 100)));
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const resize = () => {
      if (removed()) return;
      const ratio = window.devicePixelRatio;
      canvas.current!.width = WIDTH * ratio;
      canvas.current!.height = (window.innerHeight - HEADER) * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stops = measure();
      range = scrollRange();
      measureLetters();
      update();
    };

    showCount();
    resize();
    // Letter widths change when the font arrives.
    let gone = false;
    void document.fonts.ready.then(() => {
      if (!gone) resize();
    });
    // Takes the place of the browser's own scrollbar, and only once it works.
    root.classList.add("has-scroll-rail");
    const resizing = new ResizeObserver(resize);
    resizing.observe(document.body);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(counting);
      root.classList.remove("has-scroll-rail");
      resizing.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule);
    };
  }, [resolvedTheme]);

  const scrollToPointer = (event: PointerEvent, instant: boolean) =>
    scrollToPosition(clamp((event.clientY - HEADER - INSET) / trackHeight()) * scrollRange(), { instant });

  return (
    <div className="pointer-events-none fixed top-14 right-0 bottom-0 z-10 hidden lg:block print:hidden">
      <nav aria-label="Sections" className="absolute inset-y-0 right-17 z-10 hidden xl:tall:block">
        {SECTIONS.map((name, i) => (
          <button
            key={name}
            ref={(element) => {
              names.current[i] = element;
            }}
            type="button"
            onClick={() => scrollToPosition(measure()[i]!.target)}
            aria-label={name}
            // The button itself stays put, so only its letters take clicks and show focus.
            className="absolute top-0 right-0 text-xs font-medium whitespace-nowrap uppercase hover:text-accent focus-visible:text-accent focus-visible:outline-none focus-visible:[&_span]:underline"
            style={{ height: LINE, lineHeight: `${LINE}px` }}
          >
            {[...name].map((letter, index) => (
              <span key={index} aria-hidden className="pointer-events-auto inline-block whitespace-pre opacity-0">
                {letter}
              </span>
            ))}
          </button>
        ))}
      </nav>

      <div
        ref={ruler}
        role="scrollbar"
        aria-label="Page position"
        aria-orientation="vertical"
        aria-controls="main"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        className="pointer-events-auto absolute inset-y-0 right-0 w-14 cursor-pointer touch-none select-none"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = true;
          scrollToPointer(event, false);
        }}
        onPointerMove={(event) => {
          const line = hover.current!;
          line.style.opacity = "1";
          line.style.transform = `translateY(${event.clientY - HEADER}px)`;
          if (dragging.current && event.movementY !== 0) scrollToPointer(event, true);
        }}
        onPointerLeave={() => {
          hover.current!.style.opacity = "0";
        }}
        onLostPointerCapture={() => {
          dragging.current = false;
        }}
      >
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full font-mono" />
        <div
          ref={counter}
          aria-hidden
          className="absolute top-0 right-1 flex overflow-hidden font-mono text-[11px] font-medium text-accent"
          style={{ height: DIGIT, lineHeight: `${DIGIT}px` }}
        >
          {[0, 1, 2].map((place) => (
            <span
              key={place}
              ref={(element) => {
                digits.current[place] = element;
              }}
              className="block will-change-transform"
            >
              {DIGITS.map((digit, i) => (
                <span key={i} className="block">
                  {digit}
                </span>
              ))}
            </span>
          ))}
          %
        </div>
        <div ref={hover} aria-hidden className="absolute top-0 right-0 h-px w-10 bg-fg opacity-0 transition-opacity" />
      </div>
    </div>
  );
}
