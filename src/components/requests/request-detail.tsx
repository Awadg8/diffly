"use client";

import { collection, orderBy, query, where, type QueryConstraint } from "firebase/firestore";
import { Archive, ArchiveRestore, ChevronDown, Ellipsis, ExternalLink, Link2, Link2Off, Pencil, Plus, Repeat2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { useCollection, useData } from "@/components/providers/data-provider";
import { Avatar, PriorityBadge, StatusBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog, Dialog, DialogActions } from "@/components/ui/dialog";
import { EmptyState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/field";
import { AttachmentList, FileButton } from "@/components/ui/files";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { Properties, Property, Section } from "@/components/ui/page";
import { MultiPicker, Picker } from "@/components/ui/picker";
import { WorkLogTable } from "@/components/work-logs/work-log-table";
import { WorkLogDialog } from "@/components/work-logs/work-log-dialog";
import { api, errorMessage } from "@/lib/client/api";
import { firebase } from "@/lib/client/firebase";
import { uploadAll } from "@/lib/client/upload";
import { uploadsEnabled } from "@/lib/domain/features";
import { requestsInGroup, summariseGroup } from "@/lib/domain/analytics";
import { CHANGE_TYPE_LABELS, SOURCE_LABELS, STATUS_LABELS, type RequestStatus } from "@/lib/domain/constants";
import { formatDate, formatDateOnly, formatDateTime, formatHours, formatRelative, plural } from "@/lib/domain/format";
import { canContribute, canLogWork, canManageRequest, canReadEverything, canUpdateStatus, canViewWorkLogs } from "@/lib/domain/permissions";
import type { Attachment, ChangeHistoryEntry, ChangeRequest, Comment } from "@/lib/domain/types";
import { isClosed, nextStatuses } from "@/lib/domain/workflow";
import { ChangeChain } from "./change-chain";
import { HistoryTimeline } from "./history-timeline";
import { useWorkers, workerOptions } from "./request-form";

/** Live records belonging to one request, scoped the way firestore.rules require. */
function useRequestRecords(requestId: string) {
  const { id, role } = useActor();
  const queries = useMemo(() => {
    const { db } = firebase();
    const scope: QueryConstraint[] = canReadEverything({ id, role }) ? [] : [where("viewerIds", "array-contains", id)];
    const of = (name: string) =>
      query(collection(db, name), where("changeRequestId", "==", requestId), ...scope, orderBy("createdAt", "desc"));
    return {
      history: of("changeHistory"),
      comments: of("comments"),
      attachments: query(
        collection(db, "attachments"),
        where("parentId", "==", requestId),
        where("parentType", "==", "changeRequest"),
        ...scope,
        orderBy("createdAt", "desc"),
      ),
    };
  }, [id, role, requestId]);
  return {
    history: useCollection<ChangeHistoryEntry>(queries.history),
    comments: useCollection<Comment>(queries.comments),
    attachments: useCollection<Attachment>(queries.attachments),
  };
}

export function RequestDetail({ id }: { id: string }) {
  const { requests, loading } = useData();
  const request = requests.find((r) => r.id === id);
  if (loading)
    return (
      <div role="status" aria-label="Loading" className="space-y-4">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-40" />
      </div>
    );
  if (!request)
    return (
      <EmptyState
        title={`${id} isn’t available`}
        description="It doesn’t exist, or you don’t have access to it."
        action={<ButtonLink href="/change-requests">All change requests</ButtonLink>}
      />
    );
  return <Detail request={request} />;
}

function Detail({ request }: { request: ChangeRequest }) {
  const actor = useActor();
  const { requests, projects, workLogs } = useData();
  const { history, comments, attachments } = useRequestRecords(request.id);
  const [dialog, setDialog] = useState<"assign" | "link" | "unlink" | "archive" | "work" | null>(null);
  const [uploading, setUploading] = useState(false);
  const close = () => setDialog(null);

  const project = projects.find((p) => p.id === request.projectId);
  const canManage = canManageRequest(actor, project);
  const editable = !request.archived;
  const contribute = editable && canContribute(actor, request);
  const chain = requestsInGroup(requests, request.changeGroupId);
  const logs = workLogs.filter((log) => log.changeRequestId === request.id);
  const path = `change-requests/${request.id}`;

  const upload = async (files: File[]) => {
    setUploading(true);
    const failed = await uploadAll(files, "changeRequest", request.id);
    setUploading(false);
    if (failed.length) toast.error(`Couldn’t upload ${failed.join(", ")}.`);
    if (failed.length < files.length) toast.success(plural(files.length - failed.length, "file") + " added");
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <p className="tabular text-sm text-muted">
            {request.id}
            {request.relatedRequestId && (
              <>
                {" · follows "}
                <Link href={`/change-requests/${request.relatedRequestId}`} className="hover:text-fg hover:underline">
                  {request.relatedRequestId}
                </Link>
              </>
            )}
          </p>
          <h1 className="mt-0.5 text-xl font-medium tracking-tight text-balance">{request.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          {canManage && editable && !isClosed(request.status) && (
            <ButtonLink href={`/${path}/edit`}>
              <Pencil /> Edit
            </ButtonLink>
          )}
          {canManage && !project?.archived && (
            <ButtonLink
              href={`/change-requests/new?follows=${request.id}`}
              variant={request.status === "COMPLETED" ? "primary" : "secondary"}
            >
              <Repeat2 /> Create follow-up change
            </ButtonLink>
          )}
          {canManage && (
            <Menu
              trigger={
                <Button variant="ghost" size="icon" aria-label="More actions">
                  <Ellipsis />
                </Button>
              }
            >
              {editable && (
                <>
                  <MenuItem onSelect={() => setDialog("link")}>
                    <Link2 /> {request.relatedRequestId ? "Change linked request" : "Link to earlier request"}
                  </MenuItem>
                  {request.relatedRequestId && (
                    <MenuItem onSelect={() => setDialog("unlink")}>
                      <Link2Off /> Unlink from {request.relatedRequestId}
                    </MenuItem>
                  )}
                  <MenuSeparator />
                </>
              )}
              <MenuItem onSelect={() => setDialog("archive")}>
                {request.archived ? <ArchiveRestore /> : <Archive />} {request.archived ? "Restore" : "Archive"}
              </MenuItem>
            </Menu>
          )}
        </div>
      </div>

      {request.archived && (
        <div className="mb-6">
          <Notice>This request is archived. It’s hidden from lists and totals, and can’t be changed until it’s restored.</Notice>
        </div>
      )}

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <aside aria-label="Properties" className="lg:order-2">
          <Properties className="border-y lg:sticky lg:top-19">
            <Property label="Status">
              <StatusControl request={request} />
            </Property>
            <Property label="Priority">
              <PriorityBadge priority={request.priority} />
            </Property>
            <Property label="Project">
              <Link href={`/projects/${request.projectId}`} className="hover:underline">
                {request.projectName}
              </Link>
            </Property>
            <Property label="Assigned to">
              <span className="flex flex-col items-end gap-1">
                {request.assignees.map((p) => (
                  <span key={p.id}>{p.name}</span>
                ))}
                {canManage && editable && !isClosed(request.status) ? (
                  <button className="text-accent hover:underline" onClick={() => setDialog("assign")}>
                    {request.assignees.length ? "Change" : "Assign developers"}
                  </button>
                ) : (
                  !request.assignees.length && <span className="text-muted">Nobody</span>
                )}
              </span>
            </Property>
            <Property label="Source">{SOURCE_LABELS[request.source]}</Property>
            <Property label="Created">{formatDate(request.createdAt)}</Property>
            {request.completedAt && <Property label="Completed">{formatDate(request.completedAt)}</Property>}
            <Property label="Estimated">{formatHours(request.estimatedHours)}</Property>
            <Property label="Actual">
              <span
                className={
                  request.estimatedHours !== null && request.actualHours > request.estimatedHours
                    ? "font-medium text-warning"
                    : "font-medium"
                }
              >
                {formatHours(request.actualHours)}
                {request.estimatedHours !== null && request.actualHours > request.estimatedHours && (
                  <span className="font-normal"> · over estimate</span>
                )}
              </span>
            </Property>
          </Properties>
        </aside>

        <div className="min-w-0 space-y-8 lg:order-1">
          <section aria-label="Description">
            <p className="max-w-[70ch] break-words whitespace-pre-line">{request.description}</p>
            {request.completionNotes && (
              <div className="mt-4">
                <Notice>
                  <span className="font-medium">Completion notes.</span>{" "}
                  <span className="whitespace-pre-line">{request.completionNotes}</span>
                </Notice>
              </div>
            )}
          </section>

          {chain.length > 1 && (
            <Section title="Repeated changes" id="chain">
              <ChangeChain group={summariseGroup(request.changeGroupId, chain)} currentId={request.id} />
            </Section>
          )}

          <Section title="Details">
            <div className="grid gap-x-10 sm:grid-cols-2">
              <Properties className="border-t sm:border-b">
                <Property label="Affected page">{request.affectedPage}</Property>
                <Property label="Change type">{CHANGE_TYPE_LABELS[request.changeType]}</Property>
                <Property label="Figma">
                  {request.figmaUrl ? (
                    <a href={request.figmaUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                      {request.figmaFrame || "Open design"} <ExternalLink aria-hidden className="size-3.5 text-muted" />
                    </a>
                  ) : (
                    request.figmaFrame || "—"
                  )}
                </Property>
                <Property label="Recorded by">{request.createdBy.name}</Property>
              </Properties>
              <Properties className="border-y sm:border-t">
                <Property label="Requested by">{request.requesterName}</Property>
                <Property label="Email">
                  {request.requesterEmail ? (
                    <a href={`mailto:${request.requesterEmail}`} className="hover:underline">
                      {request.requesterEmail}
                    </a>
                  ) : (
                    "—"
                  )}
                </Property>
                <Property label="Department">{request.requesterDepartment || "—"}</Property>
                <Property label="Request date">{formatDateOnly(request.requestDate)}</Property>
              </Properties>
            </div>
            {request.incomingRequestId && (
              <p className="mt-2 text-sm">
                <Link href={`/incoming/${request.incomingRequestId}`} className="text-muted hover:text-fg hover:underline">
                  View the original incoming request
                </Link>
              </p>
            )}
          </Section>

          {(uploadsEnabled() || attachments.data.length > 0) && (
            <Section
              title="Attachments"
              meta={attachments.data.length || undefined}
              action={contribute && uploadsEnabled() && <FileButton onFiles={upload} loading={uploading} />}
            >
              {attachments.data.length ? (
                <AttachmentList attachments={attachments.data} />
              ) : (
                <p className="border-t pt-3 text-sm text-muted">{attachments.loading ? "Loading…" : "No files yet."}</p>
              )}
            </Section>
          )}

          {canViewWorkLogs(actor) && (
            <Section
              title="Work logs"
              meta={logs.length ? formatHours(request.actualHours) : undefined}
              action={
                editable &&
                canLogWork(actor, request, project) && (
                  <Button size="sm" onClick={() => setDialog("work")}>
                    <Plus /> Log work
                  </Button>
                )
              }
            >
              {logs.length ? (
                <WorkLogTable logs={logs} hide={["request", "project"]} />
              ) : (
                <p className="border-t pt-3 text-sm text-muted">No work logged yet. Actual hours come from these entries.</p>
              )}
            </Section>
          )}

          <Section title="Comments" meta={comments.data.length || undefined}>
            <ul className="space-y-4 border-t pt-4">
              {[...comments.data].reverse().map((comment) => (
                <li key={comment.id} className="flex gap-2.5 text-sm">
                  <Avatar name={comment.author.name} />
                  <div className="min-w-0 flex-1">
                    <p>
                      <span className="font-medium">{comment.author.name}</span>{" "}
                      <time className="text-xs text-muted" title={formatDateTime(comment.createdAt)}>
                        {formatRelative(comment.createdAt)}
                      </time>
                    </p>
                    <p className="mt-0.5 break-words whitespace-pre-line">{comment.body}</p>
                  </div>
                </li>
              ))}
              {!comments.data.length && !contribute && <li className="text-sm text-muted">No comments.</li>}
            </ul>
            {contribute && <CommentForm path={path} />}
          </Section>

          <Section title="Activity">
            <div className="border-t pt-4">
              {history.loading ? <Skeleton className="h-24" /> : <HistoryTimeline entries={history.data} />}
            </div>
          </Section>
        </div>
      </div>

      <WorkLogDialog open={dialog === "work"} onOpenChange={close} requestId={request.id} />
      <Dialog open={dialog === "assign"} onOpenChange={close} title="Assign developers" description={`Who is working on ${request.id}?`}>
        <AssignForm request={request} onDone={close} />
      </Dialog>
      <Dialog
        open={dialog === "link"}
        onOpenChange={close}
        title="Link to an earlier request"
        description="Both records stay separate. Their hours are counted together."
      >
        <LinkForm request={request} onDone={close} />
      </Dialog>
      <ConfirmDialog
        open={dialog === "unlink"}
        onOpenChange={close}
        title={`Unlink from ${request.relatedRequestId}?`}
        description="Later changes that follow this one stay linked to it."
        confirmLabel="Unlink"
        onConfirm={() => api("POST", `${path}/related`, { relatedRequestId: null })}
      />
      <ConfirmDialog
        open={dialog === "archive"}
        onOpenChange={close}
        title={request.archived ? `Restore ${request.id}?` : `Archive ${request.id}?`}
        description={
          request.archived
            ? "It returns to lists and totals."
            : "It’s hidden from lists and totals. Nothing is deleted, and you can restore it at any time."
        }
        confirmLabel={request.archived ? "Restore" : "Archive"}
        onConfirm={() => api("POST", `${path}/archive`, { archived: !request.archived })}
      />
    </>
  );
}

const ASKS_FOR_NOTE: RequestStatus[] = ["COMPLETED", "REOPENED", "ON_HOLD", "REJECTED", "CANCELLED"];
const NOTE_LABELS: Partial<Record<RequestStatus, string>> = {
  COMPLETED: "Completion notes",
  REOPENED: "What still needs fixing",
};

function StatusControl({ request }: { request: ChangeRequest }) {
  const actor = useActor();
  const { projects } = useData();
  const [target, setTarget] = useState<RequestStatus | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const project = projects.find((p) => p.id === request.projectId);
  const options =
    !request.archived && canUpdateStatus(actor, request, project)
      ? nextStatuses(request.status, { developerOnly: !canManageRequest(actor, project), hasAssignees: request.assigneeIds.length > 0 })
      : [];

  const save = async (status: RequestStatus) => {
    setBusy(true);
    try {
      await api("POST", `change-requests/${request.id}/status`, { status, note });
      toast.success(`${request.id} is ${STATUS_LABELS[status].toLowerCase()}`);
      setTarget(null);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (!options.length) return <StatusBadge status={request.status} />;
  return (
    <>
      <Menu
        trigger={
          <Button size="sm" loading={busy && !target} aria-label={`Status: ${STATUS_LABELS[request.status]}. Change status`}>
            <StatusBadge status={request.status} />
            <ChevronDown className="size-3.5! text-muted" />
          </Button>
        }
      >
        {options.map((status) => (
          <MenuItem
            key={status}
            onSelect={() => {
              if (!ASKS_FOR_NOTE.includes(status)) return void save(status);
              setNote("");
              setTarget(status);
            }}
          >
            {status === "REOPENED" ? "Reopen" : <StatusBadge status={status} />}
          </MenuItem>
        ))}
      </Menu>
      <Dialog
        open={!!target}
        onOpenChange={() => setTarget(null)}
        title={
          target === "REOPENED" ? `Reopen ${request.id}` : `Mark ${request.id} as ${target ? STATUS_LABELS[target].toLowerCase() : ""}`
        }
        description={
          target === "REOPENED"
            ? "Use this when the finished work was wrong or incomplete. If someone wants something new, create a follow-up change."
            : undefined
        }
      >
        <Field label={(target && NOTE_LABELS[target]) ?? "Reason"} optional>
          {(ids) => <Textarea {...ids} rows={4} value={note} maxLength={5000} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <DialogActions>
          <Button onClick={() => setTarget(null)}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => target && save(target)}>
            {target === "REOPENED" ? "Reopen" : target === "COMPLETED" ? "Mark completed" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function useSave(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const save = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

function AssignForm({ request, onDone }: { request: ChangeRequest; onDone: () => void }) {
  const workers = useWorkers();
  const [ids, setIds] = useState(request.assigneeIds);
  const { busy, save } = useSave(onDone);
  // Someone deactivated since being assigned is still listed, so they can be removed.
  const options = workerOptions(workers);
  for (const person of request.assignees)
    if (!options.some((o) => o.value === person.id)) options.push({ value: person.id, label: person.name, hint: "No longer active" });
  return (
    <>
      <MultiPicker aria-label="Developers" value={ids} onChange={setIds} placeholder="Nobody" options={options} />
      <DialogActions>
        <Button onClick={onDone}>Cancel</Button>
        <Button
          variant="primary"
          loading={busy}
          onClick={() => save(() => api("POST", `change-requests/${request.id}/assignees`, { assigneeIds: ids }), "Assignment saved")}
        >
          Save
        </Button>
      </DialogActions>
    </>
  );
}

function LinkForm({ request, onDone }: { request: ChangeRequest; onDone: () => void }) {
  const { requests } = useData();
  const [relatedId, setRelatedId] = useState(request.relatedRequestId);
  const { busy, save } = useSave(onDone);
  const candidates = requests
    .filter((r) => r.projectId === request.projectId && r.number < request.number)
    // Same page first: the likeliest predecessor.
    .sort(
      (a, b) =>
        Number(b.affectedPageKey === request.affectedPageKey) - Number(a.affectedPageKey === request.affectedPageKey) ||
        b.number - a.number,
    );
  return (
    <>
      <Picker
        aria-label="Earlier request"
        value={relatedId}
        onChange={setRelatedId}
        placeholder="Choose a request"
        emptyText={`No earlier requests in ${request.projectName}`}
        options={candidates.map((r) => ({ value: r.id, label: `${r.id} · ${r.title}`, hint: r.affectedPage }))}
      />
      <DialogActions>
        <Button onClick={onDone}>Cancel</Button>
        <Button
          variant="primary"
          loading={busy}
          disabled={!relatedId || relatedId === request.relatedRequestId}
          onClick={() =>
            save(() => api("POST", `change-requests/${request.id}/related`, { relatedRequestId: relatedId }), "Requests linked")
          }
        >
          Link
        </Button>
      </DialogActions>
    </>
  );
}

function CommentForm({ path }: { path: string }) {
  const [body, setBody] = useState("");
  const { busy, save } = useSave(() => setBody(""));
  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim()) void save(() => api("POST", `${path}/comments`, { body }), "Comment added");
      }}
    >
      <Textarea
        aria-label="Comment"
        rows={2}
        maxLength={5000}
        placeholder="Add a comment"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="mt-2 flex justify-end">
        <Button type="submit" size="sm" loading={busy} disabled={!body.trim()}>
          Comment
        </Button>
      </div>
    </form>
  );
}
