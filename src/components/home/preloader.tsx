"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LOGO_PATH } from "@/components/layout/brand";
import { createFlight } from "./flight";
import { loadedPart, reportLoaded, sceneGate, textGate } from "./opening";

/** The logo is a stack of slices, like the versions of a page. Loading closes the gaps between them. */
const SLICES = 12;
const MIDDLE = (SLICES - 1) / 2;
/** Pixels between slices, before and after loading. */
const GAP = { open: 17, closed: 2.5 };
/** Distance from the eye to the logo, in pixels. The same in CSS and on the canvas. */
const EYE = 900;
/** Centre of the plus in the logo, where the camera flies through. */
const PLUS = { x: 14, y: 12 };

/** Milliseconds. */
const COUNT = 1300;
const PATIENCE = 7000;
const TURN = 680;
const FLY = 1300;

const TILT = -22;
const sliceColor = (i: number) => `color-mix(in srgb, var(--accent) ${45 + (55 * i) / (SLICES - 1)}%, black)`;

let played = false;

/**
 * Covers the page until the 3D scene can be drawn, then flies through the plus of the logo into it.
 * The logo turns in CSS, so it stays smooth while scripts are busy. The flight is drawn
 * by flight.ts, because browsers redraw or blur an element that grows this much.
 */
export function Preloader() {
  const [gone, setGone] = useState(played);
  const root = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (played) return;
    const cover = root.current!;
    const stack = logo.current!;
    let flight: ReturnType<typeof createFlight> = null;
    const finish = () => {
      played = true;
      sceneGate.open();
      textGate.open();
      flight?.dispose();
      setGone(true);
    };
    // Hidden by CSS: motion is off, or scripts took so long that the page was shown without them.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || getComputedStyle(cover).visibility === "hidden") {
      finish();
      return;
    }
    cover.dataset.running = "";
    reportLoaded(0.2);
    void document.fonts.ready.then(() => reportLoaded(0.4));

    flight = createFlight(canvas.current!, SLICES);
    let warm = false;
    let frame = 0;
    let hurried = false;
    let turning: Animation | null = null;
    const started = performance.now();
    let last = started;
    let shown = 0;
    const digits = [...counter.current!.children].map((c) => c.firstElementChild as HTMLElement);

    const count = (now: number) => {
      const passed = now - started;
      const ready = hurried || passed > PATIENCE;
      const target = ready ? 1 : Math.min(loadedPart(), passed / COUNT);
      shown += (target - shown) * (1 - Math.exp((-(now - last) / 1000) * (hurried ? 16 : 9)));
      if (target === 1 && shown > 0.994) shown = 1;
      last = now;

      // Each wheel waits for the one on its right to pass nine.
      const value = shown * 100;
      const ones = value % 10;
      const tens = Math.floor(value / 10) + Math.max(ones - 9, 0);
      const hundreds = Math.max(value - 99, 0);
      [hundreds, tens, ones].forEach((n, i) => (digits[i]!.style.transform = `translateY(${(-n * 100) / 11}%)`));
      stack.style.setProperty("--gap", `${GAP.open + (GAP.closed - GAP.open) * shown}px`);

      // The first drawing can take the graphics driver half a second. The logo keeps turning meanwhile.
      if (!warm && shown > 0.5) {
        warm = true;
        prepare()?.(0);
      }

      if (shown < 1) frame = requestAnimationFrame(count);
      else turn();
    };

    /** Brings the logo round to face the reader, from wherever it has got to. */
    const turn = () => {
      const [spin] = stack.getAnimations();
      const at = ((spin?.effect?.getComputedTiming().progress ?? 0) as number) * 360;
      const end = at > 220 ? 720 : 360;
      cover.dataset.turning = "";
      turning = stack.animate(
        [{ transform: `rotateX(${TILT}deg) rotateY(${at}deg)` }, { transform: `rotateX(0deg) rotateY(${end}deg)` }],
        { duration: TURN, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "forwards" },
      );
      turning.finished.then(fly, () => {});
    };

    /** Sets the flight up for the window as it is now. Returns what draws it, or null without WebGL. */
    const prepare = () => {
      const unit = stack.offsetWidth / 32;
      const styles = getComputedStyle(cover);
      const back = -MIDDLE * GAP.closed;
      const from = EYE - back;
      // Near enough for the middle of the plus to be larger than the window.
      const to = (2 * unit * EYE) / (Math.hypot(cover.clientWidth, cover.clientHeight) / 2);
      const started = flight?.start({
        gap: GAP.closed,
        scale: EYE * unit,
        closest: to,
        accent: styles.getPropertyValue("--accent"),
        paper: styles.getPropertyValue("--bg"),
      });
      if (!started) return null;
      return (t: number) => {
        // An even rate of growth looks like an even speed.
        const near = t ** 1.45;
        const pan = 1 - (1 - Math.min(t / 0.6, 1)) ** 3;
        flight!.draw({
          camera: [16 + (PLUS.x - 16) * pan, 16 + (PLUS.y - 16) * pan],
          eye: from * (to / from) ** near + back,
          near,
        });
      };
    };

    const fly = () => {
      const draw = prepare();
      if (!draw) return finish();
      let begun = 0;

      const step = (now: number) => {
        begun ||= now;
        const t = Math.min((now - begun) / FLY, 1);
        if (t > 0.2) sceneGate.open();
        if (t > 0.6) textGate.open();
        if (t === 1) return finish();

        draw(t);
        cover.dataset.flying = "";
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(count);

    const hurry = () => {
      hurried = true;
    };
    // The page stays where it is until it can be seen.
    const hold = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", hurry);
    cover.addEventListener("pointerdown", hurry);
    cover.addEventListener("wheel", hold, { passive: false });
    cover.addEventListener("touchmove", hold, { passive: false });
    return () => {
      cancelAnimationFrame(frame);
      turning?.cancel();
      window.removeEventListener("keydown", hurry);
      cover.removeEventListener("pointerdown", hurry);
      cover.removeEventListener("wheel", hold);
      cover.removeEventListener("touchmove", hold);
    };
  }, []);

  if (gone) return null;
  return (
    <div ref={root} aria-hidden className="preloader group fixed inset-0 z-50 touch-none overflow-hidden select-none">
      <div className="absolute inset-0 grid place-items-center bg-bg group-data-flying:hidden" style={{ perspective: EYE }}>
        <div
          ref={logo}
          className="preloader-logo relative size-[clamp(6.5rem,22vmin,11rem)] transform-3d"
          style={{ "--gap": `${GAP.open}px` } as CSSProperties}
        >
          {Array.from({ length: SLICES }, (_, i) => (
            <svg
              key={i}
              viewBox="0 0 32 32"
              className="absolute inset-0 size-full"
              style={{ color: sliceColor(i), transform: `translateZ(calc(${i - MIDDLE} * var(--gap)))` }}
            >
              <path fill="currentColor" fillRule="evenodd" d={LOGO_PATH} />
            </svg>
          ))}
        </div>
      </div>
      <canvas ref={canvas} className="absolute inset-0 hidden size-full group-data-flying:block" />
      <div
        ref={counter}
        className="tabular absolute inset-x-0 bottom-[12vh] flex h-[1em] justify-center overflow-hidden text-[2.5rem] leading-none font-semibold tracking-tight transition duration-300 group-data-turning:translate-y-3 group-data-turning:opacity-0"
      >
        {[0, 1, 2].map((wheel) => (
          <span key={wheel} className="block">
            <span className="block will-change-transform">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n, i) => (
                <span key={i} className="block h-[1em]">
                  {n}
                </span>
              ))}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
