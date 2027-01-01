"use client";

import { FolderClosed, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { ProjectStatusBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader, SearchInput } from "@/components/ui/page";
import { DataTable, type Column } from "@/components/ui/table";
import { useUrlFilters } from "@/lib/client/hooks";
import { isRepeat } from "@/lib/domain/analytics";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES } from "@/lib/domain/constants";
import { formatDateOnly, formatHours, plural } from "@/lib/domain/format";
import { canCreateProject } from "@/lib/domain/permissions";
import type { Project } from "@/lib/domain/types";
import { isClosed } from "@/lib/domain/workflow";

export function ProjectList() {
  const actor = useActor();
  const router = useRouter();
  const { projects, activeRequests, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(["q", "status", "view"]);

  const totals = useMemo(() => {
    const map = new Map<string, { changes: number; open: number; repeats: number; hours: number }>();
    for (const r of activeRequests) {
      const t = map.get(r.projectId) ?? { changes: 0, open: 0, repeats: 0, hours: 0 };
      t.changes += 1;
      if (!isClosed(r.status)) t.open += 1;
      if (isRepeat(r)) t.repeats += 1;
      t.hours += r.actualHours;
      map.set(r.projectId, t);
    }
    return map;
  }, [activeRequests]);

  const term = values.q.trim().toLowerCase();
  const shown = projects.filter(
    (p) =>
      p.archived === (values.view === "archived") &&
      (values.view !== "mine" || p.memberIds.includes(actor.id)) &&
      (!values.status || p.status === values.status) &&
      (!term || `${p.id} ${p.name} ${p.client} ${p.owner.name}`.toLowerCase().includes(term)),
  );
  const create = canCreateProject(actor) && (
    <ButtonLink href="/projects/new" variant="primary">
      <Plus /> New project
    </ButtonLink>
  );
  const total = (p: Project, key: "changes" | "open" | "repeats") => totals.get(p.id)?.[key] ?? 0;
  const columns: Column<Project>[] = [
    {
      key: "name",
      header: "Project",
      cell: (p) => (
        <Link href={`/projects/${p.id}`} className="block min-w-40 font-medium hover:underline">
          {p.name}
          <span className="tabular block text-xs font-normal text-muted">{p.id}</span>
        </Link>
      ),
    },
    { key: "client", header: "Client or department", className: "max-md:hidden", cell: (p) => <span className="text-muted">{p.client}</span> },
    { key: "owner", header: "Owner", className: "max-lg:hidden", cell: (p) => <span className="text-muted">{p.owner.name}</span> },
    { key: "status", header: "Status", cell: (p) => <ProjectStatusBadge status={p.status} /> },
    { key: "target", header: "Target", className: "max-lg:hidden whitespace-nowrap", cell: (p) => <span className="text-muted">{formatDateOnly(p.targetDate)}</span> },
    { key: "open", header: "Open", align: "right", className: "max-sm:hidden", cell: (p) => total(p, "open") },
    { key: "changes", header: "Changes", align: "right", cell: (p) => total(p, "changes") },
    { key: "repeats", header: "Repeats", align: "right", className: "max-sm:hidden", cell: (p) => total(p, "repeats") },
    { key: "hours", header: "Hours", align: "right", className: "max-md:hidden", cell: (p) => formatHours(totals.get(p.id)?.hours ?? 0) },
  ];

  return (
    <>
      <PageHeader title="Projects" meta={loading ? "Loading…" : plural(shown.length, "project")} actions={create} />
      <FilterBar>
        <SearchInput label="Search projects" value={values.q} onChange={(v) => set("q", v)} />
        <Select aria-label="Show" value={values.view} onChange={(e) => set("view", e.target.value)} className="w-36">
          <option value="">Current</option>
          <option value="mine">My projects</option>
          <option value="archived">Archived</option>
        </Select>
        <Select aria-label="Status" value={values.status} onChange={(e) => set("status", e.target.value)} className="w-40">
          <option value="">Any status</option>
          <Options values={PROJECT_STATUSES} labels={PROJECT_STATUS_LABELS} />
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      <DataTable
        key={JSON.stringify(values)}
        caption="Projects"
        columns={columns}
        rows={shown}
        rowKey={(p) => p.id}
        loading={loading}
        pageSize={25}
        onRowClick={(p) => router.push(`/projects/${p.id}`)}
        empty={
          active ? (
            <EmptyState icon={FolderClosed} title="No projects match" action={<Button onClick={clear}>Clear filters</Button>} />
          ) : (
            <EmptyState
              icon={FolderClosed}
              title="No projects yet"
              description="Add a website your team builds, then record the changes people ask for."
              action={create}
            />
          )
        }
      />
    </>
  );
}
