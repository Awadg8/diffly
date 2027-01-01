"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/ui/badges";
import type { ChangeGroup } from "@/lib/domain/analytics";
import { formatDate, formatDateOnly, formatHours, plural } from "@/lib/domain/format";
import type { ChangeRequest } from "@/lib/domain/types";
import { cn } from "@/lib/cn";

/**
 * Every change made to the same feature, oldest first, on one line of time. The bar on
 * each step is its share of the chain's hours, so the cost of repeating is visible.
 */
export function ChangeChain({ group, currentId }: { group: ChangeGroup<ChangeRequest>; currentId?: string }) {
  const longest = Math.max(...group.requests.map((r) => r.actualHours), 1);
  return (
    <div>
      <p className="mb-3 text-sm text-muted">
        <span className="font-medium text-fg">Changed {plural(group.requests.length, "time")}</span> · {formatHours(group.totalHours)} in total
        · {formatHours(group.repeatHours)} spent on repeats
      </p>
      <ol>
        {group.requests.map((request, index) => {
          const current = request.id === currentId;
          return (
            <li key={request.id} className="relative flex gap-3">
              {index < group.requests.length - 1 && <span aria-hidden className="absolute top-4 -bottom-3 left-[9.5px] w-px bg-line-strong" />}
              <span
                aria-hidden
                className={cn(
                  "tabular relative z-10 mt-2.5 grid size-5 shrink-0 place-items-center rounded-full border border-line-strong bg-bg text-[10px] text-muted",
                  current && "border-accent bg-accent text-white dark:text-black",
                )}
              >
                {index + 1}
              </span>
              <Link
                href={`/change-requests/${request.id}`}
                aria-current={current ? "true" : undefined}
                className={cn("mb-1 min-w-0 flex-1 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-subtle", current && "bg-subtle")}
              >
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="tabular text-xs text-muted">{request.id}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{request.title}</span>
                  <span className="text-xs">
                    <StatusBadge status={request.status} />
                  </span>
                </span>
                <span className="mt-0.5 line-clamp-2 text-muted">{request.description}</span>
                <span className="mt-1.5 flex items-center gap-3 text-xs text-muted">
                  <span>
                    {request.completedAt ? `Completed ${formatDate(request.completedAt)}` : `Requested ${formatDateOnly(request.requestDate)}`}
                  </span>
                  <span aria-hidden className="h-1 max-w-32 flex-1 overflow-hidden rounded-full bg-hover">
                    <span
                      className={cn("block h-full rounded-full", index === 0 ? "bg-line-strong" : "bg-accent")}
                      style={{ width: `${(request.actualHours / longest) * 100}%` }}
                    />
                  </span>
                  <span className="tabular">{formatHours(request.actualHours)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
