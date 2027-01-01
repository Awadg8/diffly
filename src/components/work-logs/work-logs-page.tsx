"use client";

import { Clock, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader, Stat, StatStrip } from "@/components/ui/page";
import { useUrlFilters } from "@/lib/client/hooks";
import { repeatHours, sumHours } from "@/lib/domain/analytics";
import { WORK_CATEGORIES, WORK_CATEGORY_LABELS } from "@/lib/domain/constants";
import { formatHours } from "@/lib/domain/format";
import { WorkLogDialog } from "./work-log-dialog";
import { WorkLogTable } from "./work-log-table";

const FILTERS = ["project", "developer", "category", "from", "to"] as const;

export function WorkLogsPage() {
  const actor = useActor();
  const { workLogs, requests, projects, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(FILTERS);
  const [open, setOpen] = useState(false);
  const developers = useMemo(() => [...new Map(workLogs.map((l) => [l.developer.id, l.developer.name])).entries()], [workLogs]);

  const shown = useMemo(
    () =>
      workLogs.filter((l) => {
        const date = l.workDate.toDate().toISOString().slice(0, 10);
        return (
          (!values.project || l.projectId === values.project) &&
          (!values.developer || l.developer.id === values.developer) &&
          (!values.category || l.category === values.category) &&
          (!values.from || date >= values.from) &&
          (!values.to || date <= values.to)
        );
      }),
    [workLogs, values.project, values.developer, values.category, values.from, values.to],
  );
  const canLog = actor.role !== "MANAGEMENT";
  const logButton = canLog && (
    <Button variant="primary" onClick={() => setOpen(true)}>
      <Plus /> Log work
    </Button>
  );

  return (
    <>
      <PageHeader title="Work logs" meta="Actual hours on every request come from these entries." actions={logButton} />
      <StatStrip className="mb-5 grid-cols-2 sm:grid-cols-4">
        <Stat label="Hours logged">{formatHours(sumHours(shown))}</Stat>
        <Stat label="On repeated changes">{formatHours(repeatHours(requests, shown))}</Stat>
        <Stat label="Requests worked on">{new Set(shown.map((l) => l.changeRequestId)).size}</Stat>
        <Stat label="People">{new Set(shown.map((l) => l.developer.id)).size}</Stat>
      </StatStrip>
      <FilterBar>
        <Select aria-label="Project" value={values.project} onChange={(e) => set("project", e.target.value)} className="w-44">
          <option value="">Any project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Developer" value={values.developer} onChange={(e) => set("developer", e.target.value)} className="w-40">
          <option value="">Anyone</option>
          {developers.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select aria-label="Category" value={values.category} onChange={(e) => set("category", e.target.value)} className="w-40">
          <option value="">Any category</option>
          <Options values={WORK_CATEGORIES} labels={WORK_CATEGORY_LABELS} />
        </Select>
        <Input type="date" aria-label="From" value={values.from} onChange={(e) => set("from", e.target.value)} className="w-36" />
        <Input type="date" aria-label="To" value={values.to} onChange={(e) => set("to", e.target.value)} className="w-36" />
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      <WorkLogTable
        key={JSON.stringify(values)}
        logs={shown}
        loading={loading}
        pageSize={25}
        empty={
          active ? (
            <EmptyState icon={Clock} title="No work matches these filters" action={<Button onClick={clear}>Clear filters</Button>} />
          ) : (
            <EmptyState icon={Clock} title="No work logged yet" description="Log hours against a change request to see where time goes." action={logButton} />
          )
        }
      />
      <WorkLogDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
