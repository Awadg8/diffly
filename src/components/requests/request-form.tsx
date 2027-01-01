"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Field, FormSection, Input, Options, Select, Textarea } from "@/components/ui/field";
import { MultiPicker, Picker } from "@/components/ui/picker";
import { nullableNumber, showFormError } from "@/lib/client/hooks";
import { likelyPredecessors } from "@/lib/domain/analytics";
import {
  CHANGE_TYPE_LABELS,
  CHANGE_TYPES,
  PRIORITIES,
  PRIORITY_LABELS,
  REQUEST_SOURCES,
  ROLE_LABELS,
  SOURCE_LABELS,
} from "@/lib/domain/constants";
import { formatDate, formatDateOnly, pageKey, toDateInput, todayInput } from "@/lib/domain/format";
import { canManageProject } from "@/lib/domain/permissions";
import { createChangeRequestSchema, type CreateChangeRequestInput } from "@/lib/domain/schemas";
import type { ChangeRequest } from "@/lib/domain/types";

type FormInput = z.input<typeof createChangeRequestSchema>;

export const emptyRequest = (overrides: Partial<FormInput> = {}): FormInput => ({
  projectId: "",
  title: "",
  description: "",
  affectedPage: "",
  source: "EMAIL",
  requesterName: "",
  requesterEmail: "",
  requesterDepartment: "",
  requestDate: todayInput(),
  priority: "MEDIUM",
  changeType: "CONTENT",
  estimatedHours: null,
  figmaUrl: "",
  figmaFrame: "",
  assigneeIds: [],
  relatedRequestId: null,
  ...overrides,
});

export const requestToForm = (r: ChangeRequest): FormInput => ({
  projectId: r.projectId,
  title: r.title,
  description: r.description,
  affectedPage: r.affectedPage,
  source: r.source,
  requesterName: r.requesterName,
  requesterEmail: r.requesterEmail,
  requesterDepartment: r.requesterDepartment,
  requestDate: toDateInput(r.requestDate),
  priority: r.priority,
  changeType: r.changeType,
  estimatedHours: r.estimatedHours,
  figmaUrl: r.figmaUrl,
  figmaFrame: r.figmaFrame,
  assigneeIds: r.assigneeIds,
  relatedRequestId: r.relatedRequestId,
});

/** People who can own or work on projects. */
export function useWorkers() {
  const { users } = useData();
  return useMemo(() => users.filter((u) => u.active && ["ADMIN", "PROJECT_MANAGER", "DEVELOPER"].includes(u.role)), [users]);
}
export const workerOptions = (workers: ReturnType<typeof useWorkers>) =>
  workers.map((u) => ({ value: u.id, label: u.displayName, hint: u.jobTitle || ROLE_LABELS[u.role] }));

/** Department names already in use, offered as suggestions. */
export function useDepartments() {
  const { settings, users, requests } = useData();
  return useMemo(
    () =>
      [...new Set([...settings.departments, ...users.map((u) => u.department), ...requests.map((r) => r.requesterDepartment)])]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [settings, users, requests],
  );
}

const DETAIL_FIELDS = ["requesterEmail", "requesterDepartment", "requestDate", "changeType", "estimatedHours", "figmaUrl", "figmaFrame"] as const;

export function RequestForm({
  initial,
  editing,
  submitLabel,
  onSubmit,
  onCancel,
  children,
}: {
  initial: FormInput;
  /** Set when changing an existing request. Project, assignees and links have their own controls. */
  editing?: ChangeRequest;
  submitLabel: string;
  onSubmit: (values: CreateChangeRequestInput) => Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const actor = useActor();
  const { projects, requests } = useData();
  const workers = useWorkers();
  const departments = useDepartments();
  const listId = useId();
  const [detailsOpen, setDetailsOpen] = useState(!!editing);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(createChangeRequestSchema), defaultValues: initial });
  const [projectId, affectedPage, relatedId] = useWatch({ control, name: ["projectId", "affectedPage", "relatedRequestId"] });

  const available = projects.filter((p) => p.id === initial.projectId || (!p.archived && canManageProject(actor, p)));
  const project = projects.find((p) => p.id === projectId);
  const pages = useMemo(() => {
    const names = new Map<string, string>();
    for (const page of project?.pages ?? []) names.set(pageKey(page), page);
    for (const r of requests) if (r.projectId === projectId && !names.has(r.affectedPageKey)) names.set(r.affectedPageKey, r.affectedPage);
    return [...names.values()];
  }, [project, projectId, requests]);

  const earlier = useMemo(
    () => requests.filter((r) => r.projectId === projectId && r.id !== editing?.id).sort((a, b) => b.number - a.number),
    [requests, projectId, editing],
  );
  const samePage = editing ? [] : likelyPredecessors(earlier, projectId, pageKey(affectedPage));
  const related = requests.find((r) => r.id === relatedId);
  const hiddenError = DETAIL_FIELDS.some((name) => errors[name]);

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      showFormError(error, setError);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      <FormSection title="Change">
        <Field label="Project" error={errors.projectId?.message} className="sm:col-span-2">
          {(ids) => (
            <Select
              {...ids}
              {...register("projectId", { onChange: () => setValue("relatedRequestId", null) })}
              disabled={!!editing}
            >
              <option value="">Choose a project</option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title" error={errors.title?.message} className="sm:col-span-2">
          {(ids) => <Input {...ids} placeholder="Replace homepage banner" {...register("title")} />}
        </Field>
        <Field label="What should change" error={errors.description?.message} className="sm:col-span-2">
          {(ids) => <Textarea {...ids} rows={5} {...register("description")} />}
        </Field>
        <Field label="Affected page" error={errors.affectedPage?.message}>
          {(ids) => (
            <>
              <Input {...ids} list={`${listId}-pages`} autoComplete="off" placeholder="Home" {...register("affectedPage")} />
              <datalist id={`${listId}-pages`}>
                {pages.map((page) => (
                  <option key={page} value={page} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Priority" error={errors.priority?.message}>
          {(ids) => (
            <Select {...ids} {...register("priority")}>
              <Options values={PRIORITIES} labels={PRIORITY_LABELS} />
            </Select>
          )}
        </Field>

        {!editing && samePage.length > 0 && !related && (
          <div className="rounded-md border border-l-2 border-l-accent bg-subtle px-3 py-2.5 sm:col-span-2">
            <p className="text-sm font-medium">This page has been changed before</p>
            <p className="text-sm text-muted">If this repeats one of these, link it so the repeated effort is counted.</p>
            <ul className="mt-2 divide-y border-t">
              {samePage.slice(0, 3).map((r) => (
                <li key={r.id} className="flex min-h-10 items-center gap-3 py-1 text-sm">
                  <span className="tabular text-xs text-muted">{r.id}</span>
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  <span className="text-xs text-muted max-sm:hidden">
                    {r.completedAt ? `Completed ${formatDate(r.completedAt)}` : <StatusBadge status={r.status} />}
                  </span>
                  <Button size="sm" onClick={() => setValue("relatedRequestId", r.id)} aria-label={`Link to ${r.id}`}>
                    Link
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!editing && projectId && earlier.length > 0 && (
          <Field
            label="Follows an earlier change"
            optional
            className="sm:col-span-2"
            error={errors.relatedRequestId?.message}
            hint={
              related
                ? `${related.id} stays as it is. This becomes a new, linked request.`
                : "Pick the request this repeats or builds on."
            }
          >
            {(ids) => (
              <Controller
                control={control}
                name="relatedRequestId"
                render={({ field }) => (
                  <Picker
                    {...ids}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="None"
                    options={earlier.map((r) => ({
                      value: r.id,
                      label: `${r.id} · ${r.title}`,
                      hint: `${r.affectedPage} · ${formatDateOnly(r.requestDate)}`,
                    }))}
                  />
                )}
              />
            )}
          </Field>
        )}
      </FormSection>

      <FormSection title="Request">
        <Field label="Requested by" error={errors.requesterName?.message}>
          {(ids) => <Input {...ids} {...register("requesterName")} />}
        </Field>
        <Field label="Source" error={errors.source?.message}>
          {(ids) => (
            <Select {...ids} {...register("source")}>
              <Options values={REQUEST_SOURCES} labels={SOURCE_LABELS} />
            </Select>
          )}
        </Field>
        {!editing && (
          <Field label="Assign to" optional className="sm:col-span-2" error={errors.assigneeIds?.message}>
            {(ids) => (
              <Controller
                control={control}
                name="assigneeIds"
                render={({ field }) => (
                  <MultiPicker {...ids} value={field.value} onChange={field.onChange} placeholder="Nobody yet" options={workerOptions(workers)} />
                )}
              />
            )}
          </Field>
        )}
        <div className="sm:col-span-2">
          <button
            type="button"
            aria-expanded={detailsOpen || hiddenError}
            onClick={() => setDetailsOpen(!detailsOpen)}
            className="flex items-center gap-1 text-sm text-muted hover:text-fg"
          >
            <ChevronRight aria-hidden className={`size-4 transition-transform ${detailsOpen || hiddenError ? "rotate-90" : ""}`} />
            More details
          </button>
        </div>
        {(detailsOpen || hiddenError) && (
          <>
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
            <Field
              label="Requester’s email"
              optional
              error={errors.requesterEmail?.message}
              hint="If they have a Diffly account, they can follow the request."
            >
              {(ids) => <Input {...ids} type="email" {...register("requesterEmail")} />}
            </Field>
            <Field label="Request date" error={errors.requestDate?.message}>
              {(ids) => <Input {...ids} type="date" {...register("requestDate")} />}
            </Field>
            <Field label="Change type" error={errors.changeType?.message}>
              {(ids) => (
                <Select {...ids} {...register("changeType")}>
                  <Options values={CHANGE_TYPES} labels={CHANGE_TYPE_LABELS} />
                </Select>
              )}
            </Field>
            <Field label="Estimated hours" optional error={errors.estimatedHours?.message}>
              {(ids) => (
                <Input {...ids} type="number" step="0.25" min="0" inputMode="decimal" {...register("estimatedHours", { setValueAs: nullableNumber })} />
              )}
            </Field>
            <Field label="Figma link" optional error={errors.figmaUrl?.message}>
              {(ids) => <Input {...ids} type="url" placeholder="https://www.figma.com/…" {...register("figmaUrl")} />}
            </Field>
            <Field label="Figma page or frame" optional error={errors.figmaFrame?.message}>
              {(ids) => <Input {...ids} {...register("figmaFrame")} />}
            </Field>
          </>
        )}
      </FormSection>
      {children}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
