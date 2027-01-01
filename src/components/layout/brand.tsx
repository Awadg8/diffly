import { cn } from "@/lib/cn";

export const Wordmark = ({ className }: { className?: string }) => (
  <span className={cn("text-[17px] font-semibold tracking-tight", className)} aria-label="Diffly">
    diffly<span className="text-accent">.</span>
  </span>
);

export const BrandMark = () => (
  <span aria-label="Diffly" className="grid size-7 place-items-center rounded-md bg-fg text-xs font-semibold text-bg">
    DF
  </span>
);

export const BrandLoader = () => (
  <div role="status" aria-label="Loading Diffly" className="grid min-h-dvh place-items-center">
    <Wordmark className="animate-pulse text-xl" />
  </div>
);
