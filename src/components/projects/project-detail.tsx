"use client";

import { Archive, ArchiveRestore, ExternalLink, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { FormSkeleton } from "@/components/requests/request-pages";
import { useHistory } from "@/components/requests/history-page";
import { HistoryTimeline } from "@/components/requests/history-timeline";
import { RequestsTable } from "@/components/requests/requests-table";
import { ProjectStatusBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Notice, Skeleton } from "@/components/ui/feedback";
import { Properties, Property, Section, Stat, StatStrip } from "@/components/ui/page";
import { api } from "@/lib/client/api";
import { countStatus, isRepeat, pageStats, repeatedGroups } from "@/lib/domain/analytics";
import { formatDate, formatDateOnly, formatHours, plural } from "@/lib/domain/format";
import { canManageProject } from "@/lib/domain/permissions";
import type { Project } from "@/lib/domain/types";

export function ProjectDetail({ id }: { id: string }) {
  const { projects, loading } = useData();
  const project = projects.find((p) => p.id === id);
  if (loading) return <FormSkeleton />;
  if (!project)
    return <EmptyState title="This project doesn’t exist" action={<ButtonLink href="/projects">All projects</ButtonLink>} />;
  return <Detail project={project} />;
}

const OutLink = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 hover:underline">
    <span className="truncate">{children}</span>
    <ExternalLink aria-hidden className="size-3.5 shrink-0 text-muted" />
  </a>
);

function Detail({ project }: { project: Project }) {
  const actor = useActor();
  const { activeRequests, settings } = useData();
  const history = useHistory({ project: project.id, count: 8 });
  const [archiving, setArchiving] = useState(false);
  const canManage = canManageProject(actor, project);
  const requests = activeRequests.filter((r) => r.projectId === project.id);
  const groups = repeatedGroups(requests);
  const repeats = requests.filter(isRepeat);
  const hours = requests.reduce((sum, r) => sum + r.actualHours, 0);
  const frequent = pageStats(requests).filter((p) => p.count >= settings.frequentChangeThreshold);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="tabular text-sm text-muted">
            {project.id} · {project.client}
          </p>
          <h1 className="mt-0.5 text-xl font-medium tracking-tight">{project.name}</h1>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setArchiving(true)}>
              {project.archived ? <ArchiveRestore /> : <Archive />} {project.archived ? "Restore" : "Archive"}
            </Button>
            <ButtonLink href={`/projects/${project.id}/edit`}>
              <Pencil /> Edit
            </ButtonLink>
            {!project.archived && (
              <ButtonLink variant="primary" href={`/change-requests/new?project=${project.id}`}>
                <Plus /> New change request
              </ButtonLink>
            )}
          </div>
        )}
      </div>
      {project.archived && (
        <div className="mb-5">
          <Notice>This project is archived. Its records stay available, but no new requests can be added.</Notice>
        </div>
      )}
      <StatStrip className="mb-8 grid-cols-2 sm:grid-cols-4">
        <Stat label="Total changes">{requests.length}</Stat>
        <Stat label="Completed">{countStatus(requests, "COMPLETED")}</Stat>
        <Stat label="Repeated changes">{repeats.length}</Stat>
        <Stat label="Development hours" hint={repeats.length ? `${formatHours(repeats.reduce((s, r) => s + r.actualHours, 0))} on repeats` : undefined}>
          {formatHours(hours)}
        </Stat>
      </StatStrip>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <aside aria-label="Project information" className="lg:order-2">
          {project.description && <p className="mb-4 text-sm whitespace-pre-line text-muted">{project.description}</p>}
          <Properties className="border-y">
            <Property label="Status">
              <ProjectStatusBadge status={project.status} />
            </Property>
            <Property label="Owner">{project.owner.name}</Property>
            <Property label="Team">{project.developers.map((d) => d.name).join(", ") || "—"}</Property>
            <Property label="Website">
              {project.websiteUrl ? <OutLink href={project.websiteUrl}>{new URL(project.websiteUrl).hostname}</OutLink> : "—"}
            </Property>
            <Property label="Figma">{project.figmaUrl ? <OutLink href={project.figmaUrl}>Open design</OutLink> : "—"}</Property>
            <Property label="Start">{formatDateOnly(project.startDate)}</Property>
            <Property label="Target">{formatDateOnly(project.targetDate)}</Property>
            <Property label="Created">{formatDate(project.createdAt)}</Property>
            <Property label="Updated">{formatDate(project.updatedAt)}</Property>
          </Properties>
        </aside>

        <div className="min-w-0 space-y-8 lg:order-1">
          <Section title="Change requests" meta={requests.length}>
            <RequestsTable
              caption="Change requests on this project"
              requests={requests}
              pageSize={10}
              columns={["id", "title", "assignees", "priority", "status", "hours"]}
              empty={<EmptyState title="No changes recorded" description="Requests for this website will appear here." className="border-t py-8" />}
            />
          </Section>

          {groups.length > 0 && (
            <Section title="Changed more than once" meta={plural(groups.length, "feature")}>
              <ul className="divide-y border-y text-sm">
                {groups.slice(0, 6).map((g) => (
                  <li key={g.id}>
                    <Link href={`/change-requests/${g.latest.id}#chain`} className="flex min-h-11 items-center gap-4 py-1.5 hover:bg-subtle">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{g.first.title}</span>
                        <span className="tabular block truncate text-xs text-muted">{g.requests.map((r) => r.id).join(" → ")}</span>
                      </span>
                      <span className="text-muted">{plural(g.requests.length, "change")}</span>
                      <span className="tabular w-14 text-right">{formatHours(g.totalHours)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {frequent.length > 0 && (
                <p className="mt-2 text-sm text-muted">
                  Most changed pages: {frequent.slice(0, 4).map((p) => `${p.page} (${p.count})`).join(", ")}
                </p>
              )}
            </Section>
          )}

          <Section
            title="Recent history"
            action={
              <ButtonLink variant="ghost" size="sm" href={`/history?project=${project.id}`}>
                View all
              </ButtonLink>
            }
          >
            <div className="border-t pt-4">
              {history.loading ? (
                <Skeleton className="h-24" />
              ) : history.data.length ? (
                <HistoryTimeline entries={history.data} showRequest />
              ) : (
                <p className="text-sm text-muted">Nothing has happened yet.</p>
              )}
            </div>
          </Section>
        </div>
      </div>
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={project.archived ? `Restore ${project.name}?` : `Archive ${project.name}?`}
        description={
          project.archived ? "New change requests can be added again." : "Its requests and history are kept. You can restore it at any time."
        }
        confirmLabel={project.archived ? "Restore" : "Archive"}
        onConfirm={() => api("POST", `projects/${project.id}/archive`, { archived: !project.archived })}
      />
    </>
  );
}
