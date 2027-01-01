"use client";

import { Download, Printer } from "lucide-react";
import { useMemo } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Wordmark } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/field";
import { Menu, MenuItem } from "@/components/ui/menu";
import { FilterBar, PageHeader, Section, Stat, StatStrip } from "@/components/ui/page";
import { saveBlob } from "@/lib/client/api";
import { useUrlFilters } from "@/lib/client/hooks";
import {
  countBy,
  countStatus,
  developerWorkload,
  filterReport,
  isRepeat,
  monthlyTrend,
  pageStats,
  repeatedGroups,
  repeatHours,
  sumHours,
  type Bucket,
} from "@/lib/domain/analytics";
import {
  CHANGE_TYPE_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  REQUEST_STATUSES,
  SOURCE_LABELS,
  STATUS_LABELS,
  WORK_CATEGORY_LABELS,
} from "@/lib/domain/constants";
import { toCsv } from "@/lib/domain/csv";
import { formatHours, toDateInput, todayInput } from "@/lib/domain/format";
import { canViewReports } from "@/lib/domain/permissions";
import { OPEN_STATUSES } from "@/lib/domain/workflow";
import { BarList, MonthlyChart } from "./charts";

const FILTERS = ["from", "to", "project", "developer", "department"] as const;
const bars = (buckets: Bucket[]) => buckets.map((b) => ({ key: b.key, label: b.label, value: b.count }));
const inOrder = (buckets: Bucket[], order: readonly string[]) => [...buckets].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

function monthsBetween(from: string, to: string): number {
  const end = to ? new Date(to) : new Date();
  if (!from) return 12;
  const start = new Date(from);
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1;
  return Math.min(36, Math.max(1, months));
}

export function ReportsPage() {
  const actor = useActor();
  const { activeRequests, workLogs, projects, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(FILTERS);
  const { from, to, project, developer, department } = values;

  const { requests, completed, logs } = useMemo(
    () => filterReport(activeRequests, workLogs, { from, to, project, developer, department }),
    [activeRequests, workLogs, from, to, project, developer, department],
  );
  const developers = useMemo(
    () =>
      [...new Map([...activeRequests.flatMap((r) => r.assignees), ...workLogs.map((l) => l.developer)].map((p) => [p.id, p.name])).entries()].sort(
        (a, b) => a[1].localeCompare(b[1]),
      ),
    [activeRequests, workLogs],
  );
  const departments = useMemo(
    () => [...new Set(activeRequests.map((r) => r.requesterDepartment).filter(Boolean))].sort(),
    [activeRequests],
  );

  if (!canViewReports(actor)) return <EmptyState title="Reports aren’t available for your role" />;
  if (loading) return <Skeleton className="h-96" />;

  const hours = sumHours(logs);
  // Judged against every request, so a repeat outside the date range still counts as one.
  const onRepeats = repeatHours(activeRequests, logs);
  const groups = repeatedGroups(requests);
  const pages = pageStats(requests);
  const workload = developerWorkload(requests, logs).filter((d) => !developer || d.id === developer);
  const hoursByProject = new Map<string, number>();
  for (const l of logs) hoursByProject.set(l.projectId, (hoursByProject.get(l.projectId) ?? 0) + l.hours);
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? id;
  const none = "Not recorded";
  const months = monthsBetween(from, to);
  const end = to ? new Date(to) : new Date();
  const completions = monthlyTrend(completed, months, end);
  const trend = monthlyTrend(requests, months, end).map((point, i) => ({ ...point, completed: completions[i]!.completed }));

  const exportCsv = (name: string, header: string[], rows: (string | number | null)[][]) =>
    // The byte-order mark makes Excel read accented names correctly.
    saveBlob(new Blob(["\uFEFF", toCsv(header, rows)], { type: "text/csv;charset=utf-8" }), `diffly-${name}-${todayInput()}.csv`);

  const exportRequests = () =>
    exportCsv(
      "change-requests",
      ["ID", "Title", "Project", "Page", "Status", "Priority", "Source", "Type", "Requester", "Department", "Requested", "Completed", "Assigned to", "Estimated hours", "Actual hours", "Follows", "First in chain"],
      requests.map((r) => [
        r.id, r.title, r.projectName, r.affectedPage, STATUS_LABELS[r.status], PRIORITY_LABELS[r.priority], SOURCE_LABELS[r.source],
        CHANGE_TYPE_LABELS[r.changeType], r.requesterName, r.requesterDepartment, toDateInput(r.requestDate), toDateInput(r.completedAt),
        r.assignees.map((a) => a.name).join("; "), r.estimatedHours, r.actualHours, r.relatedRequestId, r.changeGroupId,
      ]),
    );
  const exportLogs = () => {
    const repeats = new Set(activeRequests.filter(isRepeat).map((r) => r.id));
    exportCsv(
      "work-logs",
      ["Date", "Request", "Title", "Project", "Developer", "Category", "Hours", "Repeated change", "Work"],
      logs.map((l) => [
        toDateInput(l.workDate), l.changeRequestId, l.requestTitle, l.projectName, l.developer.name, WORK_CATEGORY_LABELS[l.category], l.hours,
        repeats.has(l.changeRequestId) ? "Yes" : "No", l.description,
      ]),
    );
  };
  const exportPages = () =>
    exportCsv(
      "pages",
      ["Project", "Page", "Changes", "Repeats", "Hours"],
      pages.map((p) => [p.projectName, p.page, p.count, p.repeats, p.hours]),
    );

  return (
    <>
      <div className="mb-4 hidden print:block">
        <Wordmark />
      </div>
      <PageHeader
        title="Reports & analytics"
        meta={
          <span className="hidden print:inline">
            {[from && `From ${from}`, to && `to ${to}`, project && projectName(project), department, developers.find(([id]) => id === developer)?.[1]]
              .filter(Boolean)
              .join(" · ") || "All records"}{" "}
            · Printed {todayInput()}
          </span>
        }
        actions={
          <>
            <Button onClick={() => window.print()}>
              <Printer /> Print
            </Button>
            <Menu
              trigger={
                <Button>
                  <Download /> Export CSV
                </Button>
              }
            >
              <MenuItem onSelect={exportRequests}>Change requests</MenuItem>
              <MenuItem onSelect={exportLogs}>Work logs</MenuItem>
              <MenuItem onSelect={exportPages}>Pages changed</MenuItem>
            </Menu>
          </>
        }
      />
      <FilterBar>
        <Input type="date" aria-label="From" value={from} max={to || undefined} onChange={(e) => set("from", e.target.value)} className="w-36" />
        <Input type="date" aria-label="To" value={to} min={from || undefined} onChange={(e) => set("to", e.target.value)} className="w-36" />
        <Select aria-label="Project" value={project} onChange={(e) => set("project", e.target.value)} className="w-44">
          <option value="">Any project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Developer" value={developer} onChange={(e) => set("developer", e.target.value)} className="w-40">
          <option value="">Any developer</option>
          {developers.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select aria-label="Department" value={department} onChange={(e) => set("department", e.target.value)} className="w-40">
          <option value="">Any department</option>
          {departments.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>

      <StatStrip className="mb-8 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Change requests">{requests.length}</Stat>
        <Stat label="Completed">{completed.length}</Stat>
        <Stat label="Still open">{countStatus(requests, ...OPEN_STATUSES)}</Stat>
        <Stat label="Repeated changes">{requests.filter(isRepeat).length}</Stat>
        <Stat label="Development hours">{formatHours(hours)}</Stat>
        <Stat label="Hours on repeats" hint={hours ? `${Math.round((onRepeats / hours) * 100)}% of the time` : undefined}>
          {formatHours(onRepeats)}
        </Stat>
      </StatStrip>

      <div className="grid gap-x-10 gap-y-10 md:grid-cols-2">
        <Section title="Requested and completed per month" className="md:col-span-2">
          <MonthlyChart points={trend} height={220} />
        </Section>

        <Section title="Repeated changes" className="md:col-span-2" meta={groups.length ? "Features changed more than once" : undefined}>
          {groups.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y text-xs text-muted [&_th]:h-8 [&_th]:pr-4 [&_th]:font-normal">
                    <th scope="col" className="text-left">Feature</th>
                    <th scope="col" className="text-left max-sm:hidden">Page</th>
                    <th scope="col" className="text-left max-sm:hidden">Requests</th>
                    <th scope="col" className="text-right">Repeats</th>
                    <th scope="col" className="text-right">Total</th>
                    <th scope="col" className="pr-0! text-right">On repeats</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.slice(0, 15).map((g) => (
                    <tr key={g.id} className="border-b [&_td]:h-10 [&_td]:pr-4">
                      <td className="font-medium">
                        {g.first.title}
                        <span className="block text-xs font-normal text-muted">{g.first.projectName}</span>
                      </td>
                      <td className="text-muted max-sm:hidden">{g.first.affectedPage}</td>
                      <td className="tabular text-xs text-muted max-sm:hidden">{g.requests.map((r) => r.id).join(", ")}</td>
                      <td className="tabular text-right">{g.repeatCount}</td>
                      <td className="tabular text-right">{formatHours(g.totalHours)}</td>
                      <td className="tabular pr-0! text-right">{formatHours(g.repeatHours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="border-t pt-3 text-sm text-muted">No linked changes for these filters.</p>
          )}
        </Section>

        <Section title="Changes by project">
          <BarList rows={bars(countBy(requests, (r) => r.projectId, (r) => r.projectName))} />
        </Section>
        <Section title="Most changed pages">
          <BarList rows={pages.map((p) => ({ key: p.key, label: p.page, hint: p.projectName, value: p.count }))} />
        </Section>
        <Section title="Changes by department">
          <BarList rows={bars(countBy(requests, (r) => r.requesterDepartment || none))} />
        </Section>
        <Section title="Changes by requester">
          <BarList rows={bars(countBy(requests, (r) => r.requesterName))} />
        </Section>
        <Section title="Changes by source">
          <BarList rows={bars(countBy(requests, (r) => r.source, (r) => SOURCE_LABELS[r.source]))} />
        </Section>
        <Section title="Changes by status">
          <BarList limit={9} rows={bars(inOrder(countBy(requests, (r) => r.status, (r) => STATUS_LABELS[r.status]), REQUEST_STATUSES))} />
        </Section>
        <Section title="Changes by priority">
          <BarList rows={bars(inOrder(countBy(requests, (r) => r.priority, (r) => PRIORITY_LABELS[r.priority]), [...PRIORITIES].reverse()))} />
        </Section>
        <Section title="Hours by project">
          <BarList
            format={formatHours}
            rows={[...hoursByProject.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([id, value]) => ({ key: id, label: projectName(id), value }))}
          />
        </Section>
        <Section title="Developer workload" className="md:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y text-xs text-muted [&_th]:h-8 [&_th]:font-normal">
                <th scope="col" className="text-left">Developer</th>
                <th scope="col" className="text-right">Open</th>
                <th scope="col" className="text-right">Assigned</th>
                <th scope="col" className="text-right">Hours</th>
                <th scope="col" className="text-right">On repeats</th>
              </tr>
            </thead>
            <tbody>
              {workload.map((d) => (
                <tr key={d.id} className="tabular border-b text-right">
                  <th scope="row" className="h-9 text-left font-normal">{d.name}</th>
                  <td>{d.open}</td>
                  <td>{d.total}</td>
                  <td>{formatHours(d.hours)}</td>
                  <td>{formatHours(d.repeatHours)}</td>
                </tr>
              ))}
              {!workload.length && (
                <tr>
                  <td colSpan={5} className="pt-3 text-muted">No assignments or logged work for these filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Section>
      </div>
    </>
  );
}
