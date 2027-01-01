"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Skeleton } from "./feedback";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Applied to header and cells, e.g. a width or "max-md:hidden". */
  className?: string;
  align?: "right";
}

/**
 * The one table in the app. Rows stay links for keyboard and screen reader users
 * through the first column's own <a>; clicking elsewhere on a row is a shortcut.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  loading,
  empty,
  onRowClick,
  pageSize,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  pageSize?: number;
}) {
  const [page, setPage] = useState(0);
  const pages = pageSize ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  // Filtering can shrink the list under the current page.
  const current = Math.min(page, pages - 1);
  const shown = pageSize ? rows.slice(current * pageSize, (current + 1) * pageSize) : rows;

  if (!loading && rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" aria-busy={loading}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b">
              {columns.map((column) => (
                <Th key={column.key} className={cn(column.align === "right" && "text-right", column.className)}>
                  {column.header}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {columns.map((column) => (
                      <Td key={column.key} className={column.className}>
                        <Skeleton className="h-4 w-3/4" />
                      </Td>
                    ))}
                  </tr>
                ))
              : shown.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={
                      onRowClick &&
                      ((event) => {
                        // Leave links, buttons and text selection alone.
                        if ((event.target as HTMLElement).closest("a,button") || window.getSelection()?.toString()) return;
                        onRowClick(row);
                      })
                    }
                    className={cn("border-b transition-colors last:border-0", onRowClick && "cursor-pointer hover:bg-subtle")}
                  >
                    {columns.map((column) => (
                      <Td key={column.key} className={cn(column.align === "right" && "tabular text-right", column.className)}>
                        {column.cell(row)}
                      </Td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {pageSize && rows.length > pageSize && !loading && (
        <nav aria-label={`${caption} pages`} className="flex items-center justify-between border-t pt-3 text-xs text-muted">
          <span className="tabular">
            {current * pageSize + 1}–{Math.min(rows.length, (current + 1) * pageSize)} of {rows.length}
          </span>
          <span className="flex gap-1">
            <Button variant="ghost" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
              <ChevronLeft /> Previous
            </Button>
            <Button variant="ghost" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
              Next <ChevronRight />
            </Button>
          </span>
        </nav>
      )}
    </div>
  );
}

const Th = ({ className, ...props }: ComponentProps<"th">) => (
  <th scope="col" className={cn("h-8 pr-4 text-left text-xs font-normal whitespace-nowrap text-muted last:pr-0", className)} {...props} />
);
const Td = ({ className, ...props }: ComponentProps<"td">) => (
  <td className={cn("h-10 py-1.5 pr-4 align-middle last:pr-0", className)} {...props} />
);
