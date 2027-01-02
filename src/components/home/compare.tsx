"use client";

import { ChevronsLeftRight } from "lucide-react";
import { useState } from "react";

const DIFF = [
  ["Grey office photo", "New image, cropped for phones"],
  ["Text in the middle of the photo", "Text with room of its own"],
  ["A small link", "A button that is easy to find"],
] as const;

/** The example's homepage banner before and after its five changes, with a handle to pull between them. */
export function Compare() {
  const [at, setAt] = useState(50);
  return (
    <div className="mt-10">
      <div className="@container relative aspect-[4/3] overflow-hidden rounded-lg border select-none sm:aspect-[2/1]">
        <Before />
        <div aria-hidden className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${at}%)` }}>
          <After />
        </div>
        <Tag side="left" shown={at > 18}>
          Before
        </Tag>
        <Tag side="right" shown={at < 82}>
          After
        </Tag>
        {/* A real slider on top, so it also works with keys and screen readers. */}
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={at}
          onChange={(event) => setAt(event.target.valueAsNumber)}
          aria-label="Compare the banner before and after"
          aria-valuetext={`${Math.round(at)}% before, ${Math.round(100 - at)}% after`}
          className="peer absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
        />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent" style={{ left: `${at}%` }} />
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 grid size-11 -translate-1/2 place-items-center rounded-full bg-accent text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent dark:text-black"
          style={{ left: `${at}%` }}
        >
          <ChevronsLeftRight className="size-5" />
        </div>
      </div>
      <ul className="mt-6 grid gap-x-10 gap-y-4 text-base sm:grid-cols-3">
        {DIFF.map(([before, after]) => (
          <li key={after}>
            <p className="flex gap-2 text-muted">
              <span aria-hidden className="w-3 text-center font-medium text-danger">−</span>
              <span className="sr-only">Removed: </span>
              {before}
            </p>
            <p className="mt-1 flex gap-2">
              <span aria-hidden className="w-3 text-center font-medium text-success">+</span>
              <span className="sr-only">Added: </span>
              {after}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Tag = ({ side, shown, children }: { side: "left" | "right"; shown: boolean; children: string }) => (
  <span
    className={`absolute bottom-3 rounded-md bg-[#111]/85 px-2.5 py-1 text-sm font-medium text-white transition-opacity ${side === "left" ? "left-3" : "right-3"} ${shown ? "" : "opacity-0"}`}
  >
    {children}
  </span>
);

/* The two banners are a made-up customer's website, so they keep their own colours in both themes. Sizes follow the frame. */

const Menu = ({ className }: { className: string }) => (
  <div className={`relative flex h-[11cqw] items-center justify-between px-[4cqw] text-[max(1.3cqw,0.6875rem)] sm:h-[6cqw] ${className}`}>
    <span className="text-[1.35em] font-semibold tracking-tight">Alder &amp; Co</span>
    <span className="flex gap-[2.5cqw]">
      <span>Chairs</span>
      <span>Tables</span>
      <span>Contact</span>
    </span>
  </div>
);

const Before = () => (
  <div aria-hidden className="absolute inset-0 bg-[#d9dadb] font-[Georgia,serif] text-[#3c3f43]">
    <Menu className="bg-[#f4f4f4]" />
    <div className="absolute inset-x-0 top-[11cqw] bottom-0 sm:top-[6cqw]">
      <svg viewBox="0 0 200 94" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <rect width="200" height="94" fill="#b9bcc0" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={i} x={6 + i * 33} y="8" width="26" height="40" fill="#cfd2d5" />
        ))}
        <rect y="70" width="200" height="24" fill="#9b9ea3" />
        {[12, 78, 144].map((x) => (
          <g key={x} fill="#85888d">
            <rect x={x} y="58" width="44" height="3" />
            <rect x={x + 3} y="61" width="2" height="18" />
            <rect x={x + 39} y="61" width="2" height="18" />
            <rect x={x + 14} y="44" width="16" height="11" />
            <rect x={x + 21} y="55" width="2" height="3" />
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center bg-[#5a5d62]/45 text-center text-[#f2f2f2]">
        <p className="text-[6cqw] leading-tight sm:text-[4.2cqw]">Welcome to our website</p>
        <p className="mt-[1cqw] text-[max(1.5cqw,0.75rem)]">Quality furniture since 1984</p>
        <p className="mt-[1.5cqw] text-[max(1.2cqw,0.6875rem)] underline">Click here to read more</p>
      </div>
    </div>
  </div>
);

const After = () => (
  <div className="absolute inset-0 bg-[#e4ecdf] text-[#17301f]">
    <Menu className="" />
    <svg viewBox="0 0 120 110" className="absolute right-[3cqw] bottom-0 h-[58%] sm:right-[5cqw] sm:h-[88%]">
      <circle cx="62" cy="52" r="44" fill="#c3d6b6" />
      <rect x="0" y="98" width="120" height="12" fill="#aec6a0" />
      {/* A lamp and an armchair. */}
      <path d="M96 98V34" stroke="#17301f" strokeWidth="1.6" />
      <path d="M84 34h24l-5-16H89z" fill="#f2b544" />
      <rect x="89" y="97" width="14" height="2" rx="1" fill="#17301f" />
      <path d="M32 82l-5 16M76 82l5 16" stroke="#6b4a2b" strokeWidth="3" strokeLinecap="round" />
      <rect x="30" y="34" width="48" height="44" rx="11" fill="#d8643a" />
      <rect x="30" y="62" width="48" height="20" rx="6" fill="#e9794d" />
      <rect x="22" y="52" width="13" height="32" rx="6.5" fill="#c5562e" />
      <rect x="73" y="52" width="13" height="32" rx="6.5" fill="#c5562e" />
    </svg>
    <div className="absolute top-[16cqw] left-[4cqw] max-w-[62cqw] sm:top-[13cqw] sm:max-w-[46cqw]">
      <p className="text-[7.4cqw] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[5.6cqw]">A chair for the next forty years</p>
      <p className="mt-[1.6cqw] text-[max(1.55cqw,0.75rem)] leading-snug sm:max-w-[36cqw]">Solid wood, made to order and repaired for life.</p>
      <span className="mt-[2.4cqw] inline-block rounded-full bg-[#17301f] px-[2.2em] py-[0.85em] text-[max(1.35cqw,0.75rem)] leading-none font-medium text-[#f4f8f1]">
        See the chairs
      </span>
    </div>
  </div>
);
