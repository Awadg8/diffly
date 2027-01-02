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

/* The two banners are a made-up customer's website, drawn in the homepage's own colours and in both themes. Sizes follow the frame. */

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

/** The old banner: flat and grey, everything in the middle of the photo. */
const Before = () => (
  <div aria-hidden className="absolute inset-0 bg-[#d3d6db] text-[#4b5059] dark:bg-[#26282c] dark:text-[#a6aab1]">
    <Menu className="bg-[#e3e5e9] dark:bg-[#2f3136]" />
    <div className="absolute inset-x-0 top-[11cqw] bottom-0 sm:top-[6cqw]">
      <svg viewBox="0 0 200 94" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <g className="fill-[#dde0e4] dark:fill-[#2d2f34]">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={6 + i * 33} y="8" width="26" height="40" />
          ))}
        </g>
        <rect y="70" width="200" height="24" className="fill-[#c5c9cf] dark:fill-[#202226]" />
        {[12, 78, 144].map((x) => (
          <g key={x} className="fill-[#b6bbc3] dark:fill-[#3a3d43]">
            <rect x={x} y="58" width="44" height="3" />
            <rect x={x + 3} y="61" width="2" height="18" />
            <rect x={x + 39} y="61" width="2" height="18" />
            <rect x={x + 14} y="44" width="16" height="11" />
            <rect x={x + 21} y="55" width="2" height="3" />
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-[6cqw] leading-tight sm:text-[4.2cqw]">Welcome to our website</p>
        <p className="mt-[1cqw] text-[max(1.5cqw,0.75rem)]">Quality furniture since 1984</p>
        <p className="mt-[1.5cqw] text-[max(1.2cqw,0.6875rem)] underline">Click here to read more</p>
      </div>
    </div>
  </div>
);

/** The new banner: the same blocks, light and blue as the 3D model. */
const After = () => (
  <div className="absolute inset-0 bg-[#f7f9fc] text-fg dark:bg-[#0b0d12]">
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_74%_58%,color-mix(in_srgb,var(--accent)_26%,transparent),transparent_46%)]" />
    <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_srgb,var(--fg)_16%,transparent)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_left,black,transparent_75%)]" />
    <Menu className="" />
    <Armchair className="absolute right-[2cqw] bottom-[2cqw] h-[56%] sm:right-[4cqw] sm:h-[86%]" />
    <div className="absolute top-[16cqw] left-[4cqw] max-w-[62cqw] sm:top-[13cqw] sm:max-w-[46cqw]">
      <p className="text-[7.4cqw] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[5.6cqw]">A chair for the next forty years</p>
      <p className="mt-[1.6cqw] text-[max(1.55cqw,0.75rem)] leading-snug text-muted sm:max-w-[36cqw]">Solid wood, made to order and repaired for life.</p>
      <span className="mt-[2.4cqw] inline-block rounded-md bg-accent px-[1.8em] py-[0.85em] text-[max(1.35cqw,0.75rem)] leading-none font-medium text-white dark:text-black">
        See the chairs
      </span>
    </div>
  </div>
);

type Point = [x: number, y: number, z: number];

/** From the room (x to the lower right, y to the lower left, z up) to the drawing. */
const flat = ([x, y, z]: Point) => `${((x - y) * 0.866).toFixed(2)},${((x + y) * 0.5 - z).toFixed(2)}`;
const face = (...points: Point[]) => points.map(flat).join(" ");

/* Top, left and right side of a block, lit from above. */
const BLUE = ["fill-[#5b93ff] stroke-[#5b93ff]", "fill-[#2f6ff0] stroke-[#2f6ff0]", "fill-[#1d4fc0] stroke-[#1d4fc0]"];
const PALE = ["fill-[#a9c6ff] stroke-[#a9c6ff]", "fill-[#7ba7fb] stroke-[#7ba7fb]", "fill-[#5484e0] stroke-[#5484e0]"];
const SLAB = [
  "fill-[#ffffff] stroke-[#ffffff] dark:fill-[#30343d] dark:stroke-[#30343d]",
  "fill-[#dfe4ec] stroke-[#dfe4ec] dark:fill-[#20242b] dark:stroke-[#20242b]",
  "fill-[#c9d0dc] stroke-[#c9d0dc] dark:fill-[#171a20] dark:stroke-[#171a20]",
];
const METAL = [
  "fill-[#8b94a3] stroke-[#8b94a3] dark:fill-[#e6e9ef] dark:stroke-[#e6e9ef]",
  "fill-[#697283] stroke-[#697283] dark:fill-[#b9c0cc] dark:stroke-[#b9c0cc]",
  "fill-[#4e5665] stroke-[#4e5665] dark:fill-[#868e9c] dark:stroke-[#868e9c]",
];

/** One block between two corners. Its outline in the same colour rounds the corners. */
function Block({ from: [x, y, z], to: [X, Y, Z], colors, soft = 1.6 }: { from: Point; to: Point; colors: string[]; soft?: number }) {
  return (
    <g strokeWidth={soft} strokeLinejoin="round">
      <polygon className={colors[1]} points={face([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z])} />
      <polygon className={colors[2]} points={face([X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z])} />
      <polygon className={colors[0]} points={face([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z])} />
    </g>
  );
}

/** An armchair and a lamp on a slab, built from blocks. Drawn from back to front. */
const Armchair = ({ className }: { className: string }) => (
  <svg viewBox="-76 -72 164 156" className={className}>
    <Block from={[-16, -18, -6]} to={[80, 66, 0]} colors={SLAB} soft={3} />
    <polygon points={face([-2, -2, 0], [60, -2, 0], [60, 58, 0], [-2, 58, 0])} className="fill-black/10 dark:fill-black/35" />
    {[[2, 2], [45, 2], [2, 41], [45, 41]].map(([x, y]) => (
      <Block key={`${x} ${y}`} from={[x, y, 0]} to={[x + 3, y + 3, 7]} colors={METAL} soft={0.6} />
    ))}
    <Block from={[0, 0, 8]} to={[50, 11, 60]} colors={BLUE} soft={4} />
    <Block from={[0, 11, 8]} to={[9, 46, 35]} colors={BLUE} soft={4} />
    <Block from={[9, 11, 8]} to={[41, 46, 18]} colors={BLUE} soft={2} />
    <Block from={[11, 13, 20]} to={[39, 47, 26]} colors={PALE} soft={4} />
    <Block from={[41, 11, 8]} to={[50, 46, 35]} colors={BLUE} soft={4} />
    <Block from={[61, -9, 0]} to={[73, 3, 1.5]} colors={METAL} />
    <Block from={[66.4, -3.6, 1.5]} to={[67.6, -2.4, 74]} colors={METAL} soft={0.4} />
    <Block from={[58, -12, 72]} to={[76, 6, 86]} colors={PALE} soft={3} />
  </svg>
);
