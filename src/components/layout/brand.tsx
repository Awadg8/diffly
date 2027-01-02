import { cn } from "@/lib/cn";

/** In a 32 by 32 box, filled even-odd. */
export const LOGO_PATH =
  "M7 2h8a14 14 0 0 1 0 28H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM12 6h4v4h4v4h-4v4h-4v-4H8v-4h4zM8 22h12v4H8z";

/**
 * The mark: a D with the plus and minus of a diff cut out of it. Takes the text colour.
 * The same drawing is in src/app/icon.svg and public/brand.
 */
export const LogoMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" aria-hidden className={cn("size-[1.15em] shrink-0 text-accent", className)}>
    <path
      fill="currentColor"
      fillRule="evenodd"
      d={LOGO_PATH}
    />
  </svg>
);

/** The full logo: mark and name. */
export const Wordmark = ({ className }: { className?: string }) => (
  <span role="img" className={cn("inline-flex items-center gap-[0.3em] text-[17px] font-semibold tracking-tight", className)} aria-label="Diffly">
    <LogoMark />
    <span>
      diffly<span className="text-accent">.</span>
    </span>
  </span>
);

/** The mark alone, where there is no room for the name. */
export const BrandMark = () => (
  <span role="img" aria-label="Diffly" className="grid size-7 place-items-center">
    <LogoMark className="size-6" />
  </span>
);

export const BrandLoader = () => (
  <div role="status" aria-label="Loading Diffly" className="grid min-h-dvh place-items-center">
    <Wordmark className="animate-pulse text-xl" />
  </div>
);
