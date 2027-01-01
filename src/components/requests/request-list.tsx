"use client";

import { GitPullRequestArrow, Plus } from "lucide-react";
import { useMemo } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader, SearchInput } from "@/components/ui/page";
import { useUrlFilters } from "@/lib/client/hooks";
import { isRepeat } from "@/lib/domain/analytics";
import {
  PRIORITIES,
  PRIORITY_LABELS,
  REQUEST_SOURCES,
  REQUEST_STATUSES,
  SOURCE_LABELS,
  STATUS_LABELS,
  type RequestStatus,
} from "@/lib/domain/constants";
import { plural } from "@/lib/domain/format";
import { canCreateRequests, canSubmitIncoming } from "@/lib/domain/permissions";
import { OPEN_STATUSES } from "@/lib/domain/workflow";
import { RequestsTable } from "./requests-table";

const FILTERS = ["q", "status", "priority", "project", "source", "view"] as const;

export function RequestList() {
  const actor = useActor();
  const { requests, projects, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(FILTERS);

  const shown = useMemo(() => {
    const term = values.q.trim().toLowerCase();
    return requests.filter((r) => {
      if (r.archived !== (values.view === "archived")) return false;
      if (values.view === "mine" && !r.assigneeIds.includes(actor.id)) return false;
      if (values.view === "repeats" && !isRepeat(r)) return false;
      if (values.status === "OPEN" ? !OPEN_STATUSES.includes(r.status) : values.status && r.status !== (values.status as RequestStatus)) return false;
      if (values.priority && r.priority !== values.priority) return false;
      if (values.project && r.projectId !== values.project) return false;
      if (values.source && r.source !== values.source) return false;
      return (
        !term || `${r.id} ${r.title} ${r.affectedPage} ${r.requesterName} ${r.projectName} ${r.description}`.toLowerCase().includes(term)
      );
    });
  }, [requests, values.q, values.status, values.priority, values.project, values.source, values.view, actor.id]);

  const create = canCreateRequests(actor) ? (
    <ButtonLink href="/change-requests/new" variant="primary">
      <Plus /> New change request
    </ButtonLink>
  ) : canSubmitIncoming(actor) ? (
    <ButtonLink href="/incoming/new" variant="primary">
      <Plus /> Submit a request
    </ButtonLink>
  ) : null;

  return (
    <>
      <PageHeader title="Change requests" meta={loading ? "Loading…" : plural(shown.length, "request")} actions={create} />
      <FilterBar>
        <SearchInput label="Search requests" value={values.q} onChange={(v) => set("q", v)} />
        <Select aria-label="Show" value={values.view} onChange={(e) => set("view", e.target.value)} className="w-40">
          <option value="">All requests</option>
          {actor.role === "DEVELOPER" && <option value="mine">Assigned to me</option>}
          <option value="repeats">Repeated changes</option>
          <option value="archived">Archived</option>
        </Select>
        <Select aria-label="Status" value={values.status} onChange={(e) => set("status", e.target.value)} className="w-36">
          <option value="">Any status</option>
          <option value="OPEN">All open</option>
          <Options values={REQUEST_STATUSES} labels={STATUS_LABELS} />
        </Select>
        <Select aria-label="Priority" value={values.priority} onChange={(e) => set("priority", e.target.value)} className="w-32">
          <option value="">Any priority</option>
          <Options values={PRIORITIES} labels={PRIORITY_LABELS} />
        </Select>
        <Select aria-label="Project" value={values.project} onChange={(e) => set("project", e.target.value)} className="w-44">
          <option value="">Any project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Source" value={values.source} onChange={(e) => set("source", e.target.value)} className="w-32">
          <option value="">Any source</option>
          <Options values={REQUEST_SOURCES} labels={SOURCE_LABELS} />
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      <RequestsTable
        key={JSON.stringify(values)}
        caption="Change requests"
        requests={shown}
        loading={loading}
        pageSize={25}
        columns={["id", "title", "project", "requester", "assignees", "priority", "status", "source", "hours", "date"]}
        empty={
          active ? (
            <EmptyState
              icon={GitPullRequestArrow}
              title="No requests match these filters"
              action={<Button onClick={clear}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              icon={GitPullRequestArrow}
              title="No change requests yet"
              description="Record the first change someone asks for, however it reached you."
              action={create}
            />
          )
        }
      />
    </>
  );
}
