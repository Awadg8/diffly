"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as Radix } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { useData } from "@/components/providers/data-provider";
import { StatusBadge } from "@/components/ui/badges";
import { cn } from "@/lib/cn";

const MAX_RESULTS = 8;

/** Searches everything the signed-in person can see. Opens with Ctrl K or ⌘ K. */
export function GlobalSearch() {
  const router = useRouter();
  const { requests, projects } = useData();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const matches = (...parts: string[]) => {
      const text = parts.join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    };
    return [
      ...projects
        .filter((p) => matches(p.id, p.name, p.client))
        .slice(0, 4)
        .map((p) => ({ href: `/projects/${p.id}`, id: p.id, title: p.name, detail: p.client, status: null })),
      ...requests
        .filter((r) => matches(r.id, r.title, r.projectName, r.affectedPage, r.requesterName, r.description))
        .map((r) => ({ href: `/change-requests/${r.id}`, id: r.id, title: r.title, detail: r.projectName, status: r.status })),
    ].slice(0, MAX_RESULTS);
  }, [term, projects, requests]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <Radix.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setTerm("");
        setActive(0);
      }}
    >
      <Radix.Trigger asChild>
        <button className="flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted transition-colors hover:bg-hover sm:w-56 sm:border sm:border-line-strong">
          <Search aria-hidden className="size-4" />
          <span className="flex-1 text-left max-sm:sr-only">Search</span>
          <kbd className="font-sans text-xs max-sm:hidden">Ctrl K</kbd>
        </button>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 animate-[fade-in_100ms_ease-out] bg-black/30 dark:bg-black/60" />
        <Radix.Content
          aria-describedby={undefined}
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 animate-[fade-in_100ms_ease-out] overflow-hidden rounded-lg border bg-bg shadow-pop focus:outline-none"
        >
          <Radix.Title className="sr-only">Search Diffly</Radix.Title>
          <input
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `search-${active}` : undefined}
            aria-label="Search projects and change requests"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") setActive(Math.min(results.length - 1, active + 1));
              else if (event.key === "ArrowUp") setActive(Math.max(0, active - 1));
              else if (event.key === "Enter" && results[active]) go(results[active].href);
              else return;
              event.preventDefault();
            }}
            placeholder="Search by ID, title, page, project or requester"
            className="h-12 w-full bg-transparent px-4 text-base outline-none max-sm:text-[16px]"
          />
          {term.trim() && (
            <ul id="search-results" role="listbox" aria-label="Results" className="border-t p-1">
              {results.map((result, index) => (
                <li
                  key={result.href}
                  id={`search-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onPointerMove={() => setActive(index)}
                  onClick={() => go(result.href)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm", index === active && "bg-hover")}
                >
                  <span className="tabular w-16 shrink-0 text-xs text-muted">{result.id}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {result.title} <span className="text-muted">· {result.detail}</span>
                  </span>
                  {result.status && (
                    <span className="text-xs text-muted">
                      <StatusBadge status={result.status} />
                    </span>
                  )}
                </li>
              ))}
              {!results.length && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{term.trim()}”.</li>}
            </ul>
          )}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
