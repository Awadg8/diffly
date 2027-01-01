"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { FormSection } from "@/components/ui/field";
import { StagedFiles } from "@/components/ui/files";
import { PageHeader } from "@/components/ui/page";
import { api } from "@/lib/client/api";
import { uploadAll } from "@/lib/client/upload";
import { STATUS_LABELS } from "@/lib/domain/constants";
import { uploadsEnabled } from "@/lib/domain/features";
import { canCreateRequests, canManageRequest } from "@/lib/domain/permissions";
import { isClosed } from "@/lib/domain/workflow";
import { emptyRequest, RequestForm, requestToForm } from "./request-form";

export const FormSkeleton = () => (
  <div className="max-w-2xl space-y-4" role="status" aria-label="Loading">
    <Skeleton className="h-7 w-56" />
    <Skeleton className="h-8" />
    <Skeleton className="h-8" />
    <Skeleton className="h-28" />
  </div>
);

/** Also handles follow-ups: /change-requests/new?follows=CR-0001 */
export function NewRequest() {
  const actor = useActor();
  const router = useRouter();
  const params = useSearchParams();
  const { requests, loading } = useData();
  const [files, setFiles] = useState<File[]>([]);

  if (loading) return <FormSkeleton />;
  if (!canCreateRequests(actor))
    return (
      <EmptyState
        title="Submit it for review instead"
        description="Your request goes to the team’s inbox, and you can follow it from there."
        action={<ButtonLink href="/incoming/new">Submit a request</ButtonLink>}
      />
    );

  const follows = requests.find((r) => r.id === params.get("follows"));
  const initial = follows
    ? emptyRequest({
        projectId: follows.projectId,
        affectedPage: follows.affectedPage,
        changeType: follows.changeType,
        requesterName: follows.requesterName,
        requesterEmail: follows.requesterEmail,
        requesterDepartment: follows.requesterDepartment,
        assigneeIds: follows.assigneeIds,
        relatedRequestId: follows.id,
      })
    : emptyRequest({ projectId: params.get("project") ?? "" });

  return (
    <>
      <PageHeader
        title={follows ? "New follow-up change" : "New change request"}
        meta={follows && `Follows ${follows.id}: ${follows.title}`}
      />
      <RequestForm
        initial={initial}
        submitLabel="Create request"
        onCancel={() => router.back()}
        onSubmit={async (values) => {
          const { id } = await api("POST", "change-requests", values);
          const failed = await uploadAll(files, "changeRequest", id);
          toast.success(`${id} created`);
          if (failed.length) toast.error(`Couldn’t upload ${failed.join(", ")}. Add it again from the request.`);
          router.push(`/change-requests/${id}`);
        }}
      >
        {uploadsEnabled() && (
          <FormSection title="Attachments">
            <div className="sm:col-span-2">
              <StagedFiles files={files} onChange={setFiles} />
            </div>
          </FormSection>
        )}
      </RequestForm>
    </>
  );
}

export function EditRequest({ id }: { id: string }) {
  const actor = useActor();
  const router = useRouter();
  const { requests, projects, loading } = useData();
  if (loading) return <FormSkeleton />;

  const request = requests.find((r) => r.id === id);
  const back = <ButtonLink href={request ? `/change-requests/${id}` : "/change-requests"}>Go back</ButtonLink>;
  if (!request || !canManageRequest(actor, projects.find((p) => p.id === request.projectId)))
    return <EmptyState title="You can’t edit this request" description="It doesn’t exist, or you don’t manage its project." action={back} />;
  if (isClosed(request.status) || request.archived)
    return (
      <EmptyState
        title={`${id} is ${request.archived ? "archived" : STATUS_LABELS[request.status].toLowerCase()}`}
        description="Finished requests are kept as they were. Record new work as a follow-up change."
        action={back}
      />
    );
  return (
    <>
      <PageHeader title={`Edit ${id}`} meta="Every edit is added to the request’s history." />
      <RequestForm
        initial={requestToForm(request)}
        editing={request}
        submitLabel="Save changes"
        onCancel={() => router.back()}
        onSubmit={async ({ projectId: _project, assigneeIds: _assignees, relatedRequestId: _related, ...fields }) => {
          await api("PATCH", `change-requests/${id}`, fields);
          toast.success("Changes saved");
          router.push(`/change-requests/${id}`);
        }}
      />
    </>
  );
}
