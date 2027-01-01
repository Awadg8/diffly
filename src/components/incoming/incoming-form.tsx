"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { useDepartments } from "@/components/requests/request-form";
import { FormSkeleton } from "@/components/requests/request-pages";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Field, FormSection, Input, Select, Textarea } from "@/components/ui/field";
import { StagedFiles } from "@/components/ui/files";
import { PageHeader } from "@/components/ui/page";
import { TagInput } from "@/components/ui/tag-input";
import { api } from "@/lib/client/api";
import { showFormError } from "@/lib/client/hooks";
import { uploadAll } from "@/lib/client/upload";
import { REQUEST_SOURCES, SOURCE_LABELS, type RequestSource } from "@/lib/domain/constants";
import { uploadsEnabled } from "@/lib/domain/features";
import { toDateInput, todayInput } from "@/lib/domain/format";
import { canSubmitIncoming } from "@/lib/domain/permissions";
import { incomingSchema, type IncomingInput } from "@/lib/domain/schemas";
import type { IncomingRequest } from "@/lib/domain/types";
import { cn } from "@/lib/cn";

type FormInput = z.input<typeof incomingSchema>;

/** Each channel asks only for what it can supply. */
const NOTES: Record<RequestSource, { label: string; hint?: string; fileHint?: string }> = {
  VERBAL: { label: "Notes or transcript", fileHint: "Attach a voice recording below if you have one." },
  PHONE: { label: "Call notes or transcript", fileHint: "Attach a voice recording below if you have one." },
  MEETING: { label: "Discussion notes" },
  WHATSAPP: { label: "Message text", hint: "Paste the message.", fileHint: "Paste the message, and attach a screenshot below." },
  EMAIL: { label: "Email text", hint: "Paste the original message." },
  FIGMA: { label: "Notes" },
  OTHER: { label: "Notes" },
};

export const incomingToForm = (i: IncomingRequest): FormInput => ({
  source: i.source,
  projectId: i.projectId,
  requesterName: i.requesterName,
  requesterEmail: i.requesterEmail,
  requesterDepartment: i.requesterDepartment,
  requestDate: toDateInput(i.requestDate),
  receivedBy: i.receivedBy,
  notes: i.notes,
  figmaUrl: i.figmaUrl,
  figmaFrame: i.figmaFrame,
  designVersionNotes: i.designVersionNotes,
  meetingName: i.meeting?.name ?? "",
  participants: i.meeting?.participants ?? [],
  items: i.items.map(({ title, description, affectedPage }) => ({ title, description, affectedPage })),
});

const emptyItem = { title: "", description: "", affectedPage: "" };

export function IncomingForm({
  initial,
  lockSource,
  submitLabel,
  onSubmit,
  onCancel,
  files,
  onFiles,
}: {
  initial: FormInput;
  lockSource?: boolean;
  submitLabel: string;
  onSubmit: (values: IncomingInput) => Promise<void>;
  onCancel: () => void;
  files?: File[];
  onFiles?: (files: File[]) => void;
}) {
  const actor = useActor();
  const { projects } = useData();
  const departments = useDepartments();
  const listId = useId();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(incomingSchema), defaultValues: initial });
  const items = useFieldArray({ control, name: "items" });
  const source = useWatch({ control, name: "source" });
  const isRequester = actor.role === "REQUESTER";
  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      showFormError(error, setError);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      {!isRequester && !lockSource && (
        <fieldset className="mb-6">
          <legend className="mb-1.5 text-sm font-medium">How did it reach you?</legend>
          <div className="flex flex-wrap gap-1">
            {REQUEST_SOURCES.map((value) => (
              <label
                key={value}
                className={cn(
                  "flex h-8 cursor-pointer items-center rounded-md border px-3 text-sm transition-colors hover:bg-hover",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
                  source === value ? "border-accent font-medium text-accent" : "border-line-strong text-muted",
                )}
              >
                <input
                  type="radio"
                  name="source"
                  className="sr-only"
                  checked={source === value}
                  onChange={() => setValue("source", value)}
                />
                {SOURCE_LABELS[value]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {source === "MEETING" && (
        <FormSection title="Meeting">
          <Field label="Meeting name" error={errors.meetingName?.message} className="sm:col-span-2">
            {(ids) => <Input {...ids} placeholder="Weekly website review" {...register("meetingName")} />}
          </Field>
          <Field label="Participants" optional error={errors.participants?.message} className="sm:col-span-2">
            {(ids) => (
              <Controller
                control={control}
                name="participants"
                render={({ field }) => (
                  <TagInput {...ids} value={field.value} onChange={field.onChange} noun="participant" placeholder="Type a name and press Enter" />
                )}
              />
            )}
          </Field>
        </FormSection>
      )}
      {source === "FIGMA" && (
        <FormSection title="Design" description="An edited design isn’t a request by itself. Describe what the team should build from it.">
          <Field label="Figma file link" error={errors.figmaUrl?.message} className="sm:col-span-2">
            {(ids) => <Input {...ids} type="url" placeholder="https://www.figma.com/…" {...register("figmaUrl")} />}
          </Field>
          <Field label="Page or frame" optional error={errors.figmaFrame?.message}>
            {(ids) => <Input {...ids} placeholder="Home / Hero v3" {...register("figmaFrame")} />}
          </Field>
          <Field label="Design version notes" optional error={errors.designVersionNotes?.message}>
            {(ids) => <Input {...ids} {...register("designVersionNotes")} />}
          </Field>
        </FormSection>
      )}

      <FormSection title={isRequester ? "About this request" : "Who asked"}>
        <Field label="Requested by" error={errors.requesterName?.message}>
          {(ids) => <Input {...ids} {...register("requesterName")} />}
        </Field>
        <Field label="Department" optional error={errors.requesterDepartment?.message}>
          {(ids) => (
            <>
              <Input {...ids} list={`${listId}-departments`} autoComplete="off" {...register("requesterDepartment")} />
              <datalist id={`${listId}-departments`}>
                {departments.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Project" optional error={errors.projectId?.message}>
          {(ids) => (
            <Select {...ids} {...register("projectId", { setValueAs: (v: string | null) => v || null })}>
              <option value="">Not sure</option>
              {projects
                .filter((p) => !p.archived || p.id === initial.projectId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label={source === "MEETING" ? "Meeting date" : "Request date"} error={errors.requestDate?.message}>
          {(ids) => <Input {...ids} type="date" {...register("requestDate")} />}
        </Field>
        {!isRequester && (
          <>
            <Field label="Requester’s email" optional error={errors.requesterEmail?.message}>
              {(ids) => <Input {...ids} type="email" {...register("requesterEmail")} />}
            </Field>
            <Field label="Received by" optional error={errors.receivedBy?.message}>
              {(ids) => <Input {...ids} {...register("receivedBy")} />}
            </Field>
          </>
        )}
      </FormSection>

      <FormSection title={items.fields.length > 1 ? "Changes" : "Change"} description="Each change becomes its own request.">
        <ol className="space-y-5 sm:col-span-2">
          {items.fields.map((item, index) => (
            <li key={item.id} className={cn("grid gap-4 sm:grid-cols-2", items.fields.length > 1 && "border-l-2 pl-4")}>
              <Field label="Title" error={errors.items?.[index]?.title?.message} className="sm:col-span-2">
                {(ids) => <Input {...ids} placeholder="Replace homepage banner" {...register(`items.${index}.title`)} />}
              </Field>
              <Field label="What should change" error={errors.items?.[index]?.description?.message} className="sm:col-span-2">
                {(ids) => <Textarea {...ids} rows={3} {...register(`items.${index}.description`)} />}
              </Field>
              <Field label="Website page" optional error={errors.items?.[index]?.affectedPage?.message}>
                {(ids) => <Input {...ids} placeholder="Home" {...register(`items.${index}.affectedPage`)} />}
              </Field>
              {items.fields.length > 1 && (
                <div className="flex items-end justify-end">
                  <Button variant="ghost" onClick={() => items.remove(index)} aria-label={`Remove change ${index + 1}`}>
                    <Trash2 /> Remove
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="sm:col-span-2">
          <Button size="sm" onClick={() => items.append(emptyItem)}>
            <Plus /> Add another change
          </Button>
        </div>
      </FormSection>

      <FormSection title={uploadsEnabled() ? "Evidence" : "Notes"}>
        <Field label={NOTES[source].label} optional hint={(uploadsEnabled() && NOTES[source].fileHint) || NOTES[source].hint} error={errors.notes?.message} className="sm:col-span-2">
          {(ids) => <Textarea {...ids} rows={4} {...register("notes")} />}
        </Field>
        {uploadsEnabled() && files && onFiles && (
          <div className="sm:col-span-2">
            <StagedFiles files={files} onChange={onFiles} />
          </div>
        )}
      </FormSection>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function NewIncoming() {
  const actor = useActor();
  const router = useRouter();
  const { loading } = useData();
  const [files, setFiles] = useState<File[]>([]);
  if (loading) return <FormSkeleton />;
  if (!canSubmitIncoming(actor)) return <EmptyState title="Your role is read-only" description="Ask a team member to record the request." />;

  const { profile } = actor;
  const isRequester = profile.role === "REQUESTER";
  return (
    <>
      <PageHeader
        title={isRequester ? "Submit a request" : "Record a request"}
        meta={isRequester ? "The team reviews it and you’ll be notified when work starts." : "It waits in the inbox until someone reviews it."}
      />
      <IncomingForm
        submitLabel={isRequester ? "Submit request" : "Add to inbox"}
        files={files}
        onFiles={setFiles}
        onCancel={() => router.back()}
        initial={{
          source: isRequester ? "OTHER" : "VERBAL",
          projectId: null,
          requesterName: isRequester ? profile.displayName : "",
          requesterEmail: isRequester ? profile.email : "",
          requesterDepartment: isRequester ? profile.department : "",
          requestDate: todayInput(),
          receivedBy: isRequester ? "" : profile.displayName,
          notes: "",
          figmaUrl: "",
          figmaFrame: "",
          designVersionNotes: "",
          meetingName: "",
          participants: [],
          items: [emptyItem],
        }}
        onSubmit={async (values) => {
          const { id } = await api("POST", "incoming", values);
          const failed = await uploadAll(files, "incomingRequest", id);
          toast.success(isRequester ? "Request submitted" : "Added to inbox");
          if (failed.length) toast.error(`Couldn’t upload ${failed.join(", ")}. Add it again from the request.`);
          router.push(`/incoming/${id}`);
        }}
      />
    </>
  );
}
