"use client";

import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Input } from "./field";

export function PageHeader({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-medium tracking-tight text-balance">{title}</h1>
        {meta && <div className="mt-1 text-sm text-muted">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

export function Section({
  title,
  meta,
  action,
  children,
  className,
  id,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section aria-label={title} id={id} className={cn("min-w-0 print:break-avoid", className)}>
      <div className="mb-2 flex min-h-8 items-center justify-between gap-4">
        <h2 className="text-lg font-medium">
          {title}
          {meta != null && <span className="ml-2 text-sm font-normal text-muted">{meta}</span>}
        </h2>
        {action && <div className="shrink-0 print:hidden">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export const FilterBar = ({ children }: { children: ReactNode }) => (
  <div role="search" className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
    {children}
  </div>
);

export function SearchInput({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="pl-8" />
    </div>
  );
}

/** Label and value rows, for record details. */
export const Properties = ({ children, className }: { children: ReactNode; className?: string }) => (
  <dl className={cn("divide-y text-sm", className)}>{children}</dl>
);
export const Property = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-9 items-center justify-between gap-4 py-1.5">
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 text-right break-words">{children}</dd>
  </div>
);

/** Compact figures in one bordered strip, separated by hairlines. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <dl className={cn("grid gap-px overflow-hidden rounded-lg border bg-line", className ?? "grid-cols-2 sm:grid-cols-4")}>{children}</dl>
  );
}
export const Stat = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <div className="bg-bg px-4 py-3">
    <dt className="truncate text-xs text-muted">{label}</dt>
    <dd className="mt-0.5 text-[1.125rem] leading-6 font-medium">{children}</dd>
    {hint && <dd className="text-xs text-muted">{hint}</dd>}
  </div>
);
