"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { textGate } from "./opening";

/*
 * The "Telegram" effect from Codrops' Text Character Animations, rewritten without GSAP.
 * https://github.com/codrops/TextCharacterAnimations (MIT, Copyright (c) 2009 - 2026 Codrops)
 *
 * Each line first shows only its content words, packed together like a telegram. Then they slide
 * apart to where they belong, the small words rise into the gaps, and the punctuation drops in last.
 */

/** What a telegram leaves out. */
const SMALL_WORDS = new Set(
  "a an the and or but of to in on at by for as if is are was were be it its they their them with from into onto so no not that this then you your who how any when".split(" "),
);

/** Seconds. */
const TIMING = {
  letter: 0.015,
  word: 0.09,
  line: 0.3,
  enter: 0.35,
  open: 0.12,
  slide: 0.65,
  slideStagger: 0.025,
  /** Later than the original's 0.15, so large words have made room first. */
  rise: 0.32,
  riseStagger: 0.015,
  punctuate: 0.2,
  drop: 0.1,
  land: 0.45,
};
const EXPO_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const CUBIC_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const IN_OUT = "cubic-bezier(0.76, 0, 0.24, 1)";

interface Word {
  element: HTMLElement;
  letters: HTMLElement[];
  punctuation: HTMLElement[];
  small: boolean;
}

const readWord = (element: HTMLElement): Word => {
  const all = [...element.children] as HTMLElement[];
  const end = all.findLastIndex((c) => !/^[.,;:!?]$/.test(c.textContent)) + 1;
  const letters = all.slice(0, end);
  return {
    element,
    letters,
    punctuation: all.slice(end),
    small: SMALL_WORDS.has(letters.map((c) => c.textContent).join("").toLowerCase()),
  };
};

/** Words by the line they were laid out on, so it works at every width. */
function readLines(root: HTMLElement): Word[][] {
  const lines: Word[][] = [];
  let top = NaN;
  for (const word of ([...root.children] as HTMLElement[]).map(readWord)) {
    if (word.element.offsetTop !== top) lines.push([]);
    top = word.element.offsetTop;
    lines.at(-1)!.push(word);
  }
  // With nothing to leave out, a line would not open at all, so it holds back its first word.
  for (const line of lines) if (line.length > 1 && !line.some((w) => w.small)) line[0]!.small = true;
  return lines;
}

/** Measures the text, and returns what plays it. */
function prepare(root: HTMLElement, delay: number): () => Animation[] {
  const running: Animation[] = [];
  const animate = (element: HTMLElement, from: Keyframe, to: Keyframe, at: number, duration: number, easing: string) =>
    running.push(element.animate([from, to], { delay: at * 1000, duration: duration * 1000, easing, fill: "both" }));
  const appear = (letter: HTMLElement, from: string, at: number, duration: number, easing: string) =>
    animate(letter, { opacity: 0, transform: `translateY(${from})` }, { opacity: 1, transform: "none" }, at, duration, easing);

  const space = parseFloat(getComputedStyle(root).fontSize) * 0.24;
  // Everything is measured before anything moves.
  const lines = readLines(root).map((words) => {
    const content = words.filter((w) => !w.small && w.letters.length);
    let edge = words[0]!.element.offsetLeft;
    const packed = content.map(({ element, letters }) => {
      const shift = edge - element.offsetLeft;
      const last = letters.at(-1)!;
      edge += last.offsetLeft + last.offsetWidth + space;
      return shift;
    });
    return { words, content, packed };
  });

  return () => {
    lines.forEach(({ words, content, packed }, lineIndex) => {
      const start = delay + lineIndex * TIMING.line;
      const open = start + Math.max(0, content.length - 1) * TIMING.word + TIMING.open;
      content.forEach((word, i) => {
        word.letters.forEach((letter, n) => appear(letter, "40%", start + i * TIMING.word + n * TIMING.letter, TIMING.enter, EXPO_OUT));
        const from = { transform: `translateX(${packed[i]}px)` };
        animate(word.element, from, { transform: "none" }, open + i * TIMING.slideStagger, TIMING.slide, IN_OUT);
      });
      words
        .filter((w) => w.small)
        .flatMap((w) => w.letters)
        .forEach((letter, n) => appear(letter, "40%", open + TIMING.rise + n * TIMING.riseStagger, TIMING.land, CUBIC_OUT));
      words
        .flatMap((w) => w.punctuation)
        .forEach((mark, n) => appear(mark, "-60%", open + TIMING.rise + TIMING.punctuate + n * TIMING.drop, TIMING.land, CUBIC_OUT));
    });
    return running;
  };
}

/** A word and its closing punctuation, which comes in by itself. */
const splitWord = (word: string) => word.split(/(?=[.,;:!?]+$)/).flatMap((part, i) => (i ? [...part] : part));

interface TelegramProps {
  children: string;
  delay?: number;
  className?: string;
  /** What moves by itself. Long text goes by word: in small type it looks the same, with a fifth of the work. */
  by?: "letter" | "word";
}

/** Plays each time the text comes into view. Screen readers get the sentence whole. */
export function Telegram({ children, delay = 0, className, by = "letter" }: TelegramProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = ref.current!;
    let running: Animation[] = [];
    let run = 0;
    const clear = () => {
      run++;
      running.forEach((a) => a.cancel());
      running = [];
    };
    const start = async () => {
      if (running.length || root.dataset.shown !== undefined) return;
      const mine = ++run;
      // Line breaks depend on the font, and nothing can be seen behind the loader.
      await Promise.all([document.fonts.ready, textGate.promise]);
      if (mine !== run) return;
      const play = prepare(root, delay);
      // Texts often start together. Once all are measured they can move, or each would make the next one wait for a new layout.
      await Promise.resolve();
      if (mine !== run) return;
      running = play();
      await Promise.all(running.map((a) => a.finished)).catch(() => {});
      if (mine !== run) return;
      // Back to plain text, which can wrap differently when the window changes.
      root.dataset.shown = "";
      clear();
    };
    // Text waits until it is clear of the bottom edge. A button must never be seen without its label.
    const rootMargin = root.closest("a, button") ? "0px" : "0px 0px -14% 0px";
    const entering = new IntersectionObserver(([entry]) => entry!.isIntersecting && void start(), { rootMargin });
    // Ready to play again, but only once nobody can see it go.
    const leaving = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting) return;
      clear();
      delete root.dataset.shown;
    });
    entering.observe(root);
    leaving.observe(root);
    return () => {
      entering.disconnect();
      leaving.disconnect();
      clear();
    };
  }, [delay]);

  return (
    <>
      <span className="sr-only">{children}</span>
      <span ref={ref} aria-hidden className={cn("telegram relative block", className)}>
        {children.split(" ").flatMap((word, i) => [
          i > 0 && " ",
          <span key={i} className="relative inline-block whitespace-nowrap">
            {(by === "word" ? splitWord(word) : [...word]).map((letter, n) => (
              <span key={n} className="telegram-letter inline-block">
                {letter}
              </span>
            ))}
          </span>,
        ])}
      </span>
    </>
  );
}
