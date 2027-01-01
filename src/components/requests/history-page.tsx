"use client";

import { collection, limit, orderBy, query, where, type QueryConstraint } from "firebase/firestore";
import { History } from "lucide-react";
import { useMemo, useState } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useCollection, useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader } from "@/components/ui/page";
import { firebase } from "@/lib/client/firebase";
import { useUrlFilters } from "@/lib/client/hooks";
import { HISTORY_ACTION_LABELS, HISTORY_ACTIONS } from "@/lib/domain/constants";
import { canReadEverything } from "@/lib/domain/permissions";
import type { ChangeHistoryEntry } from "@/lib/domain/types";
import { HistoryTimeline } from "./history-timeline";

const PAGE = 50;

/** Newest history first. Filters run in Firestore, so they cover the whole record, not just this page. */
export function useHistory({ project = "", action = "", count }: { project?: string; action?: string; count: number }) {
  const { id, role } = useActor();
  const source = useMemo(() => {
    const constraints: QueryConstraint[] = [];
    if (action) constraints.push(where("action", "==", action));
    if (project) constraints.push(where("projectId", "==", project));
    if (!canReadEverything({ id, role })) constraints.push(where("viewerIds", "array-contains", id));
    return query(collection(firebase().db, "changeHistory"), ...constraints, orderBy("createdAt", "desc"), limit(count));
  }, [id, role, project, action, count]);
  return useCollection<ChangeHistoryEntry>(source);
}

const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function HistoryPage() {
  const { projects } = useData();
  const { values, set, clear, active } = useUrlFilters(["project", "action"]);
  const [count, setCount] = useState(PAGE);
  const { data, loading, error } = useHistory({ ...values, count });

  const days = useMemo(() => {
    const groups = new Map<string, ChangeHistoryEntry[]>();
    for (const entry of data) {
      const day = dayFormat.format(entry.createdAt.toDate());
      groups.set(day, [...(groups.get(day) ?? []), entry]);
    }
    return [...groups.entries()];
  }, [data]);

  return (
    <>
      <PageHeader title="Change history" meta="A permanent record of every action. Entries can’t be edited or deleted." />
      <FilterBar>
        <Select aria-label="Project" value={values.project} onChange={(e) => set("project", e.target.value)} className="w-48">
          <option value="">Any project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Action" value={values.action} onChange={(e) => set("action", e.target.value)} className="w-48">
          <option value="">Any action</option>
          <Options values={HISTORY_ACTIONS} labels={HISTORY_ACTION_LABELS} />
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      {loading && !data.length ? (
        <Skeleton className="mt-4 h-48 max-w-2xl" />
      ) : days.length ? (
        <div className="max-w-2xl space-y-6 pt-2">
          {days.map(([day, entries]) => (
            <section key={day} aria-label={day}>
              <h2 className="mb-3 border-b pb-1.5 text-xs text-muted">{day}</h2>
              <HistoryTimeline entries={entries} showRequest />
            </section>
          ))}
          {data.length >= count && (
            <Button loading={loading} onClick={() => setCount(count + PAGE)}>
              Show older
            </Button>
          )}
        </div>
      ) : (
        <EmptyState
          icon={History}
          title={error ? "History could not be loaded" : active ? "Nothing matches these filters" : "No history yet"}
          description={error ?? (active ? undefined : "Actions on change requests appear here as they happen.")}
        />
      )}
    </>
  );
}
