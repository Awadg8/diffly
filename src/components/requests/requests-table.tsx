"use client";

import { Repeat2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { useData } from "@/components/providers/data-provider";
import { People, PriorityBadge, StatusBadge } from "@/components/ui/badges";
import { DataTable, type Column } from "@/components/ui/table";
import { SOURCE_LABELS } from "@/lib/domain/constants";
import { formatDateOnly, formatHours, plural } from "@/lib/domain/format";
import type { ChangeRequest } from "@/lib/domain/types";

type ColumnKey =
    | "id"
    | "title"
    | "project"
    | "requester"
    | "assignees"
    | "priority"
    | "status"
    | "source"
    | "hours"
    | "date";

/** Position of each request in its chain, e.g. third change to the same feature. */
function useChainPositions() {
    const { requests } = useData();
    return useMemo(() => {
        const groups = new Map<string, ChangeRequest[]>();
        for (const r of requests)
            groups.set(r.changeGroupId, [
                ...(groups.get(r.changeGroupId) ?? []),
                r,
            ]);
        const positions = new Map<string, number>();
        for (const list of groups.values())
            if (list.length > 1)
                list.sort((a, b) => a.number - b.number).forEach((r, i) =>
                    positions.set(r.id, i + 1),
                );
        return positions;
    }, [requests]);
}

export function RequestsTable({
    caption,
    requests,
    columns,
    loading,
    empty,
    pageSize,
}: {
    caption: string;
    requests: ChangeRequest[];
    columns: ColumnKey[];
    loading?: boolean;
    empty?: ReactNode;
    pageSize?: number;
}) {
    const router = useRouter();
    const positions = useChainPositions();
    const href = (r: ChangeRequest) => `/change-requests/${r.id}`;

    const all: Record<ColumnKey, Column<ChangeRequest>> = {
        id: {
            key: "id",
            header: "ID",
            className: "w-20 whitespace-nowrap",
            cell: (r) => (
                <span className="tabular text-xs text-muted">{r.id}</span>
            ),
        },
        title: {
            key: "title",
            header: "Request",
            cell: (r) => {
                const position = positions.get(r.id);
                return (
                    <span className="flex min-w-32 items-center gap-2 sm:min-w-48">
                        <Link
                            href={href(r)}
                            className="line-clamp-2 font-medium hover:underline"
                        >
                            {r.title}
                        </Link>
                        {position && position > 1 && (
                            <span
                                className="tabular flex shrink-0 items-center gap-0.5 text-xs text-muted"
                                title={`Change ${position} to the same feature`}
                            >
                                <Repeat2
                                    aria-hidden
                                    className="size-3.5"
                                />
                                {position}
                                <span className="sr-only">
                                    th change to the same feature
                                </span>
                            </span>
                        )}
                        {r.archived && (
                            <span className="shrink-0 text-xs text-muted">
                                Archived
                            </span>
                        )}
                    </span>
                );
            },
        },
        project: {
            key: "project",
            header: "Project",
            className: "max-md:hidden",
            cell: (r) => (
                <span className="block max-w-44 truncate text-muted">
                    {r.projectName}
                </span>
            ),
        },
        requester: {
            key: "requester",
            header: "Requester",
            className: "max-xl:hidden",
            cell: (r) => (
                <span className="block max-w-36 truncate text-muted">
                    {r.requesterName}
                </span>
            ),
        },
        assignees: {
            key: "assignees",
            header: "Assigned to",
            className: "max-md:hidden",
            cell: (r) => <People people={r.assignees} />,
        },
        priority: {
            key: "priority",
            header: "Priority",
            className: "w-24 max-sm:hidden",
            cell: (r) => <PriorityBadge priority={r.priority} />,
        },
        status: {
            key: "status",
            header: "Status",
            className: "w-28",
            cell: (r) => <StatusBadge status={r.status} />,
        },
        source: {
            key: "source",
            header: "Source",
            className: "max-[1600px]:hidden",
            cell: (r) => (
                <span className="text-muted">{SOURCE_LABELS[r.source]}</span>
            ),
        },
        hours: {
            key: "hours",
            header: "Hours",
            align: "right",
            className: "max-md:hidden",
            cell: (r) => formatHours(r.actualHours),
        },
        date: {
            key: "date",
            header: "Requested",
            align: "right",
            className: "w-28 whitespace-nowrap max-lg:hidden",
            cell: (r) => (
                <span className="text-muted">
                    {formatDateOnly(r.requestDate)}
                </span>
            ),
        },
    };
    return (
        <DataTable
            caption={`${caption}, ${plural(requests.length, "request")}`}
            columns={columns.map((key) => all[key])}
            rows={requests}
            rowKey={(r) => r.id}
            loading={loading}
            empty={empty}
            pageSize={pageSize}
            onRowClick={(r) => router.push(href(r))}
        />
    );
}
