"use client";

import { Plus, Repeat2 } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { useHistory } from "@/components/requests/history-page";
import { HistoryTimeline } from "@/components/requests/history-timeline";
import { RequestsTable } from "@/components/requests/requests-table";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { PageHeader, Section, Stat, StatStrip } from "@/components/ui/page";
import { countBy, countStatus, developerWorkload, monthlyTrend, pageStats, repeatedGroups } from "@/lib/domain/analytics";
import { SOURCE_LABELS } from "@/lib/domain/constants";
import { formatHours, plural } from "@/lib/domain/format";
import { canCreateProject, canCreateRequests, canSubmitIncoming, canViewWorkLogs } from "@/lib/domain/permissions";
import { BarList, MonthlyChart, SourceDonut } from "./charts";

export function Dashboard() {
  const actor = useActor();
  const { projects, activeRequests: requests, workLogs, settings, loading } = useData();
  const history = useHistory({ count: 8 });

  const stats = useMemo(() => {
    const current = projects.filter((p) => !p.archived).length;
    return [
      { label: "Projects", value: current, href: "/projects" },
      { label: "Change requests", value: requests.length, href: "/change-requests" },
      { label: "New", value: countStatus(requests, "NEW"), href: "/change-requests?status=NEW" },
      { label: "Pending review", value: countStatus(requests, "UNDER_REVIEW"), href: "/change-requests?status=UNDER_REVIEW" },
      { label: "In progress", value: countStatus(requests, "IN_PROGRESS"), href: "/change-requests?status=IN_PROGRESS" },
      { label: "Completed", value: countStatus(requests, "COMPLETED"), href: "/change-requests?status=COMPLETED" },
      { label: "On hold", value: countStatus(requests, "ON_HOLD"), href: "/change-requests?status=ON_HOLD" },
      { label: "Reopened", value: countStatus(requests, "REOPENED"), href: "/change-requests?status=REOPENED" },
    ];
  }, [projects, requests]);

  const groups = useMemo(() => repeatedGroups(requests), [requests]);
  const pages = useMemo(
    () => pageStats(requests).filter((p) => p.count >= settings.frequentChangeThreshold),
    [requests, settings.frequentChangeThreshold],
  );
  const workload = useMemo(() => developerWorkload(requests, workLogs), [requests, workLogs]);
  const repeatedHours = groups.reduce((sum, g) => sum + g.repeatHours, 0);

  const action = canCreateRequests(actor) ? (
    projects.length === 0 && canCreateProject(actor) ? (
      <ButtonLink href="/projects/new" variant="primary">
        <Plus /> New project
      </ButtonLink>
    ) : (
      <ButtonLink href="/change-requests/new" variant="primary">
        <Plus /> New change request
      </ButtonLink>
    )
  ) : canSubmitIncoming(actor) ? (
    <ButtonLink href="/incoming/new" variant="primary">
      <Plus /> Submit a request
    </ButtonLink>
  ) : null;

  return (
    <>
      <PageHeader title="Dashboard" actions={action} />
      <StatStrip className="mb-8 grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map((s) => (
          <Stat key={s.label} label={s.label}>
            {loading ? (
              <Skeleton className="my-1 h-4 w-8" />
            ) : (
              <Link href={s.href} className="hover:text-accent" aria-label={`${s.value} ${s.label}`}>
                {s.value}
              </Link>
            )}
          </Stat>
        ))}
      </StatStrip>

      <Section
        title="Recent change requests"
        action={
          <ButtonLink href="/change-requests" variant="ghost" size="sm">
            View all
          </ButtonLink>
        }
      >
        <RequestsTable
          caption="Recent change requests"
          requests={requests.slice(0, 8)}
          loading={loading}
          columns={["id", "title", "project", "requester", "assignees", "priority", "status", "date"]}
          empty={
            <EmptyState
              className="border-t"
              title="No change requests yet"
              description={
                projects.length ? "Record the first change someone asks for." : "Start by adding a website project, then record its changes."
              }
              action={action}
            />
          }
        />
      </Section>

      <div className="mt-10 grid gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-10">
          <Section title="Repeated changes" meta={groups.length ? `${formatHours(repeatedHours)} of extra work` : undefined}>
            {groups.length ? (
              <ul className="divide-y border-y text-sm">
                {groups.slice(0, 5).map((g) => (
                  <li key={g.id}>
                    <Link href={`/change-requests/${g.latest.id}#chain`} className="flex min-h-12 items-center gap-4 py-2 transition-colors hover:bg-subtle">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{g.first.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {g.first.projectName} · {g.first.affectedPage} · <span className="tabular">{g.requests.map((r) => r.id).join(" → ")}</span>
                        </span>
                      </span>
                      <span className="flex items-center gap-1 whitespace-nowrap text-muted">
                        <Repeat2 aria-hidden className="size-3.5" /> {plural(g.requests.length, "change")}
                      </span>
                      <span className="tabular w-14 text-right whitespace-nowrap">{formatHours(g.totalHours)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t pt-3 text-sm text-muted">
                {loading ? "Loading…" : "Nothing has been changed twice yet. Follow-up changes appear here with the hours they add."}
              </p>
            )}
            {pages.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                Pages changed most: {pages.slice(0, 4).map((p) => `${p.page} on ${p.projectName} (${p.count})`).join(", ")}
              </p>
            )}
          </Section>

          {requests.length > 0 && (
            <div className="grid gap-10 md:grid-cols-2">
              <Section title="Monthly change requests" meta="Last 12 months">
                <MonthlyChart points={monthlyTrend(requests, 12)} />
              </Section>
              <Section title="Requests by source">
                <div className="pt-4">
                  <SourceDonut buckets={countBy(requests, (r) => r.source, (r) => SOURCE_LABELS[r.source])} />
                </div>
              </Section>
              <Section title="Most frequently changed projects">
                <BarList
                  limit={5}
                  rows={countBy(requests, (r) => r.projectId, (r) => r.projectName).map((b) => ({
                    key: b.key,
                    label: b.label,
                    value: b.count,
                    href: `/projects/${b.key}`,
                  }))}
                />
              </Section>
              {canViewWorkLogs(actor) && (
                <Section title="Developer workload">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y text-xs text-muted">
                        <th scope="col" className="h-8 text-left font-normal">
                          Developer
                        </th>
                        <th scope="col" className="text-right font-normal">
                          Open
                        </th>
                        <th scope="col" className="text-right font-normal">
                          Assigned
                        </th>
                        <th scope="col" className="text-right font-normal">
                          Hours logged
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {workload.slice(0, 6).map((d) => (
                        <tr key={d.id} className="border-b last:border-0">
                          <th scope="row" className="h-9 max-w-40 truncate text-left font-normal">
                            {d.name}
                          </th>
                          <td className="tabular text-right">{d.open}</td>
                          <td className="tabular text-right">{d.total}</td>
                          <td className="tabular text-right">{formatHours(d.hours)}</td>
                        </tr>
                      ))}
                      {!workload.length && (
                        <tr>
                          <td colSpan={4} className="pt-3 text-muted">
                            Nobody has been assigned yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Section>
              )}
            </div>
          )}
        </div>

        <Section
          title="Recent activity"
          action={
            <ButtonLink href="/history" variant="ghost" size="sm">
              View all
            </ButtonLink>
          }
        >
          <div className="border-t pt-4">
            {history.loading ? (
              <Skeleton className="h-40" />
            ) : history.data.length ? (
              <HistoryTimeline entries={history.data} showRequest />
            ) : (
              <p className="text-sm text-muted">Actions on change requests appear here.</p>
            )}
          </div>
        </Section>
      </div>
    </>
  );
}
