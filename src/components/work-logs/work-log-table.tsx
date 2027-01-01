"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/ui/table";
import { api } from "@/lib/client/api";
import { WORK_CATEGORY_LABELS } from "@/lib/domain/constants";
import { formatDateOnly, formatHours } from "@/lib/domain/format";
import { canEditWorkLog } from "@/lib/domain/permissions";
import type { WorkLog } from "@/lib/domain/types";
import { WorkLogDialog } from "./work-log-dialog";

export function WorkLogTable({
  logs,
  hide = [],
  loading,
  empty,
  pageSize,
}: {
  logs: WorkLog[];
  hide?: ("request" | "project")[];
  loading?: boolean;
  empty?: ReactNode;
  pageSize?: number;
}) {
  const actor = useActor();
  const [editing, setEditing] = useState<WorkLog | null>(null);
  const [deleting, setDeleting] = useState<WorkLog | null>(null);

  const columns: Column<WorkLog>[] = [
    { key: "date", header: "Date", className: "w-28 whitespace-nowrap", cell: (l) => formatDateOnly(l.workDate) },
    {
      key: "request",
      header: "Request",
      cell: (l) => (
        <Link href={`/change-requests/${l.changeRequestId}`} className="block max-w-64 truncate hover:underline">
          <span className="tabular mr-2 text-xs text-muted">{l.changeRequestId}</span>
          {l.requestTitle}
        </Link>
      ),
    },
    {
      key: "project",
      header: "Project",
      className: "max-lg:hidden",
      cell: (l) => <span className="block max-w-40 truncate text-muted">{l.projectName}</span>,
    },
    { key: "developer", header: "Developer", cell: (l) => <span className="whitespace-nowrap">{l.developer.name}</span> },
    { key: "description", header: "Work", className: "max-md:hidden", cell: (l) => <span className="line-clamp-2">{l.description}</span> },
    { key: "category", header: "Category", className: "max-md:hidden", cell: (l) => <span className="text-muted">{WORK_CATEGORY_LABELS[l.category]}</span> },
    { key: "hours", header: "Hours", align: "right", className: "w-16", cell: (l) => formatHours(l.hours) },
    {
      key: "actions",
      header: "",
      align: "right",
      className: "w-16 print:hidden",
      cell: (l) =>
        canEditWorkLog(actor, l) && (
          <span className="flex justify-end">
            <Button variant="ghost" size="sm" className="px-1.5" aria-label="Edit work log" onClick={() => setEditing(l)}>
              <Pencil className="size-3.5!" />
            </Button>
            <Button variant="ghost" size="sm" className="px-1.5" aria-label="Delete work log" onClick={() => setDeleting(l)}>
              <Trash2 className="size-3.5!" />
            </Button>
          </span>
        ),
    },
  ];
  return (
    <>
      <DataTable
        caption="Work logs"
        columns={columns.filter((c) => !hide.includes(c.key as "request" | "project"))}
        rows={logs}
        rowKey={(l) => l.id}
        loading={loading}
        empty={empty}
        pageSize={pageSize}
      />
      <WorkLogDialog open={!!editing} onOpenChange={() => setEditing(null)} editing={editing ?? undefined} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete this work log?"
        description={
          deleting && `${formatHours(deleting.hours)} will be removed from ${deleting.changeRequestId}. The deletion is kept in its history.`
        }
        confirmLabel="Delete"
        danger
        onConfirm={() => api("DELETE", `work-logs/${deleting!.id}`)}
      />
    </>
  );
}
