"use client";

import { collection, orderBy, query, where } from "firebase/firestore";
import { ArrowRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { useCollection, useData } from "@/components/providers/data-provider";
import { emptyRequest, RequestForm } from "@/components/requests/request-form";
import { FormSkeleton } from "@/components/requests/request-pages";
import { IncomingStatusBadge } from "@/components/ui/badges";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Field, Textarea } from "@/components/ui/field";
import { AttachmentList, FileButton } from "@/components/ui/files";
import { PageHeader, Properties, Property, Section } from "@/components/ui/page";
import { api, errorMessage } from "@/lib/client/api";
import { firebase } from "@/lib/client/firebase";
import { uploadAll } from "@/lib/client/upload";
import { SOURCE_LABELS } from "@/lib/domain/constants";
import { uploadsEnabled } from "@/lib/domain/features";
import { formatBytes, formatDateOnly, formatDateTime, toDateInput } from "@/lib/domain/format";
import { canEditIncoming, canReadEverything, canReviewIncoming } from "@/lib/domain/permissions";
import type { Attachment, IncomingRequest } from "@/lib/domain/types";
import { IncomingForm, incomingToForm } from "./incoming-form";

export function IncomingDetail({ id }: { id: string }) {
  const { incoming, loading } = useData();
  const record = incoming.find((i) => i.id === id);
  if (loading) return <FormSkeleton />;
  if (!record)
    return (
      <EmptyState
        title="This request isn’t available"
        description="It doesn’t exist, or you don’t have access to it."
        action={<ButtonLink href="/incoming">Incoming requests</ButtonLink>}
      />
    );
  return <Detail record={record} />;
}

function Detail({ record }: { record: IncomingRequest }) {
  const actor = useActor();
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | number>("view");
  const [dismissing, setDismissing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { id: actorId, role } = actor;

  const attachments = useCollection<Attachment>(
    useMemo(() => {
      const seesAll = canReadEverything({ id: actorId, role }) || canReviewIncoming({ id: actorId, role });
      return query(
        collection(firebase().db, "attachments"),
        where("parentId", "==", record.id),
        where("parentType", "==", "incomingRequest"),
        ...(seesAll ? [] : [where("viewerIds", "array-contains", actorId)]),
        orderBy("createdAt", "desc"),
      );
    }, [actorId, role, record.id]),
  );

  const title = record.email?.subject ?? record.meeting?.name ?? record.items[0]?.title ?? "Incoming request";
  const reviewing = record.status === "PENDING" && canReviewIncoming(actor);
  const editable = canEditIncoming(actor, record);

  if (mode === "edit" && editable)
    return (
      <>
        <PageHeader title="Edit incoming request" meta={title} />
        <IncomingForm
          initial={incomingToForm(record)}
          lockSource={!!record.email}
          submitLabel="Save changes"
          onCancel={() => setMode("view")}
          onSubmit={async (values) => {
            await api("PATCH", `incoming/${record.id}`, values);
            toast.success("Changes saved");
            setMode("view");
          }}
        />
      </>
    );

  if (typeof mode === "number" && reviewing) {
    const item = record.items[mode]!;
    return (
      <>
        <PageHeader title="Create change request" meta="Check every field against the original before you confirm." />
        <RequestForm
          submitLabel="Confirm and create"
          onCancel={() => setMode("view")}
          initial={emptyRequest({
            projectId: record.projectId ?? "",
            title: item.title,
            description: item.description,
            affectedPage: item.affectedPage,
            source: record.source,
            requesterName: record.requesterName,
            requesterEmail: record.requesterEmail,
            requesterDepartment: record.requesterDepartment,
            requestDate: toDateInput(record.requestDate),
            figmaUrl: record.figmaUrl,
            figmaFrame: record.figmaFrame,
          })}
          onSubmit={async (request) => {
            const { id } = await api("POST", `incoming/${record.id}/convert`, { itemIndex: mode, request });
            toast.success(`${id} created`);
            const more = record.items.some((other, index) => index !== mode && !other.convertedRequestId);
            if (more) setMode("view");
            else router.push(`/change-requests/${id}`);
          }}
        />
      </>
    );
  }

  const upload = async (files: File[]) => {
    setUploading(true);
    const failed = await uploadAll(files, "incomingRequest", record.id);
    setUploading(false);
    if (failed.length) toast.error(`Couldn’t upload ${failed.join(", ")}.`);
  };

  return (
    <>
      <PageHeader
        title={title}
        meta={`${SOURCE_LABELS[record.source]} from ${record.requesterName}`}
        actions={
          <>
            {editable && (
              <Button onClick={() => setMode("edit")}>
                <Pencil /> {reviewing ? "Edit" : "Add information"}
              </Button>
            )}
            {reviewing && <Button onClick={() => setDismissing(true)}>Dismiss</Button>}
          </>
        }
      />
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <aside aria-label="Properties" className="lg:order-2">
          <Properties className="border-y">
            <Property label="Status">
              <IncomingStatusBadge status={record.status} />
            </Property>
            <Property label="Project">
              {record.projectId ? (
                <Link href={`/projects/${record.projectId}`} className="hover:underline">
                  {record.projectName}
                </Link>
              ) : (
                <span className="text-muted">Not set</span>
              )}
            </Property>
            <Property label="Department">{record.requesterDepartment || "—"}</Property>
            <Property label="Email">{record.requesterEmail || "—"}</Property>
            <Property label={record.meeting ? "Meeting date" : "Request date"}>{formatDateOnly(record.requestDate)}</Property>
            {record.receivedBy && <Property label="Received by">{record.receivedBy}</Property>}
            {record.meeting && <Property label="Participants">{record.meeting.participants.join(", ") || "—"}</Property>}
            {record.figmaUrl && (
              <Property label="Figma">
                <a href={record.figmaUrl} target="_blank" rel="noreferrer" className="hover:underline">
                  {record.figmaFrame || "Open design"}
                </a>
              </Property>
            )}
            {record.designVersionNotes && <Property label="Version notes">{record.designVersionNotes}</Property>}
            <Property label="Added by">{record.submittedBy.name}</Property>
            <Property label="Added">{formatDateTime(record.createdAt)}</Property>
          </Properties>
        </aside>
        <div className="min-w-0 space-y-8 lg:order-1">
          {record.extraction && (
            <Notice tone={record.extraction.status === "FAILED" || record.extraction.isChangeRequest === false ? "warning" : "neutral"}>
              {record.extraction.isChangeRequest === false
                ? "AI thinks this email isn’t asking for a website change. Check it before dismissing."
                : record.extraction.note}
            </Notice>
          )}
          {record.dismissReason && (
            <Notice>
              <span className="font-medium">Dismissed.</span> {record.dismissReason}
            </Notice>
          )}
          <Section title={record.items.length > 1 ? "Requested changes" : "Requested change"}>
            <ol className="divide-y border-y">
              {record.items.map((item, index) => (
                <li key={index} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-64 text-sm">
                    <p className="font-medium">{item.title}</p>
                    <p className="mt-0.5 break-words whitespace-pre-line">{item.description}</p>
                    {item.affectedPage && <p className="mt-1 text-xs text-muted">Page: {item.affectedPage}</p>}
                  </div>
                  {item.convertedRequestId ? (
                    <ButtonLink href={`/change-requests/${item.convertedRequestId}`} size="sm" variant="ghost">
                      {item.convertedRequestId} <ArrowRight />
                    </ButtonLink>
                  ) : (
                    reviewing && (
                      <Button size="sm" variant="primary" onClick={() => setMode(index)}>
                        Review and create
                      </Button>
                    )
                  )}
                </li>
              ))}
            </ol>
          </Section>
          {record.email && (
            <Section title="Original email">
              <div className="border-t pt-3 text-sm">
                <p className="text-muted">
                  {record.email.from} · {formatDateTime(record.email.receivedAt)}
                </p>
                <p className="mt-3 max-w-[75ch] break-words whitespace-pre-line">{record.email.body}</p>
                {record.email.attachments.length > 0 && (
                  <p className="mt-3 text-muted">
                    In Gmail: {record.email.attachments.map((a) => `${a.fileName} (${formatBytes(a.size)})`).join(", ")}.
                    {uploadsEnabled() && " Add any you want to keep below."}
                  </p>
                )}
              </div>
            </Section>
          )}
          {record.notes && (
            <Section title="Notes">
              <div className="border-t pt-3">
                <p className="max-w-[75ch] text-sm break-words whitespace-pre-line">{record.notes}</p>
              </div>
            </Section>
          )}
          {(uploadsEnabled() || attachments.data.length > 0) && (
            <Section title="Evidence" action={editable && uploadsEnabled() && <FileButton onFiles={upload} loading={uploading} />}>
              {attachments.data.length ? (
                <AttachmentList attachments={attachments.data} />
              ) : (
                <p className="border-t pt-3 text-sm text-muted">{attachments.loading ? "Loading…" : "No files attached."}</p>
              )}
            </Section>
          )}
        </div>
      </div>
      <Dialog
        open={dismissing}
        onOpenChange={setDismissing}
        title="Dismiss this request?"
        description="It stays on record, and the person who submitted it is told why."
      >
        <DismissForm id={record.id} onDone={() => setDismissing(false)} />
      </Dialog>
    </>
  );
}

function DismissForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const dismiss = async () => {
    setBusy(true);
    try {
      await api("POST", `incoming/${id}/dismiss`, { reason });
      toast.success("Request dismissed");
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Field label="Reason">
        {(ids) => (
          <Textarea
            {...ids}
            rows={3}
            maxLength={1000}
            placeholder="Duplicate, out of scope…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
      <DialogActions>
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" loading={busy} disabled={!reason.trim()} onClick={dismiss}>
          Dismiss
        </Button>
      </DialogActions>
    </>
  );
}
