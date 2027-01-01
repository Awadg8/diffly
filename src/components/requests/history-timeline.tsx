"use client";

import Link from "next/link";
import {
  HISTORY_ACTION_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type HistoryAction,
  type Priority,
  type RequestStatus,
} from "@/lib/domain/constants";
import { formatDateTime, formatRelative } from "@/lib/domain/format";
import type { ChangeHistoryEntry, HistoryValue } from "@/lib/domain/types";
import { cn } from "@/lib/cn";

const STATUS_ACTIONS: HistoryAction[] = ["STATUS_CHANGED", "REQUEST_COMPLETED", "REQUEST_REOPENED"];

export function historyValue(action: HistoryAction, value: HistoryValue): string {
  if (value === null || value === "") return "";
  if (Array.isArray(value)) return value.join(", ");
  if (STATUS_ACTIONS.includes(action)) return STATUS_LABELS[value as RequestStatus] ?? String(value);
  if (action === "PRIORITY_CHANGED") return PRIORITY_LABELS[value as Priority] ?? String(value);
  return String(value);
}

/** Actions where before and after say more than the description alone. */
const SHOWS_CHANGE: HistoryAction[] = [
  "REQUEST_EDITED",
  "DESCRIPTION_MODIFIED",
  "PRIORITY_CHANGED",
  "WORK_LOG_EDITED",
  "WORK_LOG_DELETED",
  ...STATUS_ACTIONS,
];

const dotTone = (action: HistoryAction) =>
  action === "REQUEST_COMPLETED" ? "bg-success" : action === "REQUEST_REOPENED" ? "bg-warning" : "bg-line-strong";

export function HistoryTimeline({ entries, showRequest }: { entries: ChangeHistoryEntry[]; showRequest?: boolean }) {
  return (
    <ol className="relative">
      {entries.map((entry, index) => {
        const before = historyValue(entry.action, entry.previousValue);
        const after = historyValue(entry.action, entry.newValue);
        const isStatus = STATUS_ACTIONS.includes(entry.action);
        const label = entry.action === "REQUEST_EDITED" ? entry.description : HISTORY_ACTION_LABELS[entry.action];
        const note = entry.action !== "REQUEST_EDITED" && entry.description !== label ? entry.description : "";
        return (
          <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
            {index < entries.length - 1 && <span aria-hidden className="absolute top-3 bottom-0 left-[3.5px] w-px bg-line" />}
            <span aria-hidden className={cn("relative mt-1.5 size-2 shrink-0 rounded-full", dotTone(entry.action))} />
            <div className="min-w-0 flex-1 text-sm">
              <p>
                <span className="font-medium">{entry.performedBy.name}</span> <span className="text-muted">·</span> {label}
                {showRequest && (
                  <>
                    {" "}
                    <span className="text-muted">on</span>{" "}
                    <Link href={`/change-requests/${entry.changeRequestId}`} className="tabular hover:underline">
                      {entry.changeRequestId}
                    </Link>
                  </>
                )}
              </p>
              {SHOWS_CHANGE.includes(entry.action) && (before || after) && (
                <p className="mt-0.5 line-clamp-4 break-words whitespace-pre-line text-muted">
                  {before && <span className={cn(!isStatus && "line-through decoration-line-strong")}>{before}</span>}
                  {before && after && <span aria-label="changed to"> → </span>}
                  {after && <span className="text-fg">{after}</span>}
                </p>
              )}
              {entry.action === "COMMENT_ADDED" ? (
                <p className="mt-0.5 line-clamp-2 text-muted">{after}</p>
              ) : (
                note && !(isStatus && note.startsWith("Status changed to")) && <p className="mt-0.5 break-words text-muted">{note}</p>
              )}
              <time dateTime={entry.createdAt.toDate().toISOString()} title={formatDateTime(entry.createdAt)} className="text-xs text-muted">
                {showRequest ? formatRelative(entry.createdAt) : formatDateTime(entry.createdAt)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
