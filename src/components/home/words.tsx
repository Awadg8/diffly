import type { CSSProperties } from "react";

/**
 * Text split into words that can be animated one by one; the styles are in globals.css.
 * Screen readers get the sentence whole.
 */
export function Words({ children, effect }: { children: string; effect: "word-rise" | "word-reveal" | "word-read" }) {
  const words = children.split(" ");
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden style={{ "--n": words.length } as CSSProperties}>
        {words.map((word, i) => (
          <span key={i}>
            <span className={effect} style={{ "--i": i } as CSSProperties}>
              {word}
            </span>{" "}
          </span>
        ))}
      </span>
    </>
  );
}
