"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { useDepartments, useWorkers, workerOptions } from "@/components/requests/request-form";
import { FormSkeleton } from "@/components/requests/request-pages";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Field, FormSection, Input, Options, Select, Textarea } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page";
import { MultiPicker } from "@/components/ui/picker";
import { TagInput } from "@/components/ui/tag-input";
import { api } from "@/lib/client/api";
import { showFormError } from "@/lib/client/hooks";
import { PROJECT_STATUS_LABELS, PROJECT_STATUSES } from "@/lib/domain/constants";
import { toDateInput } from "@/lib/domain/format";
import { canCreateProject, canManageProject } from "@/lib/domain/permissions";
import { projectSchema, type ProjectInput } from "@/lib/domain/schemas";

type FormInput = z.input<typeof projectSchema>;

function ProjectForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: FormInput;
  submitLabel: string;
  onSubmit: (values: ProjectInput) => Promise<void>;
}) {
  const router = useRouter();
  const { users } = useData();
  const workers = useWorkers();
  const departments = useDepartments();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(projectSchema), defaultValues: initial });
  const owners = workers.filter((u) => u.role !== "DEVELOPER");
  const currentOwner = users.find((u) => u.id === initial.ownerId);
  if (currentOwner && !owners.includes(currentOwner)) owners.push(currentOwner);

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      showFormError(error, setError);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="max-w-2xl">
      <FormSection title="Project">
        <Field label="Name" error={errors.name?.message} className="sm:col-span-2">
          {(ids) => <Input {...ids} placeholder="Corporate website" {...register("name")} />}
        </Field>
        <Field label="Client or department" error={errors.client?.message}>
          {(ids) => (
            <>
              <Input {...ids} list="project-clients" autoComplete="off" {...register("client")} />
              <datalist id="project-clients">
                {departments.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Status" error={errors.status?.message}>
          {(ids) => (
            <Select {...ids} {...register("status")}>
              <Options values={PROJECT_STATUSES} labels={PROJECT_STATUS_LABELS} />
            </Select>
          )}
        </Field>
        <Field label="Description" optional error={errors.description?.message} className="sm:col-span-2">
          {(ids) => <Textarea {...ids} rows={3} {...register("description")} />}
        </Field>
      </FormSection>
      <FormSection title="Links and pages">
        <Field label="Website" optional error={errors.websiteUrl?.message}>
          {(ids) => <Input {...ids} type="url" placeholder="https://" {...register("websiteUrl")} />}
        </Field>
        <Field label="Figma design" optional error={errors.figmaUrl?.message}>
          {(ids) => <Input {...ids} type="url" placeholder="https://www.figma.com/…" {...register("figmaUrl")} />}
        </Field>
        <Field
          label="Website pages"
          optional
          error={errors.pages?.message}
          hint="Suggested when someone records a change, so page names stay consistent."
          className="sm:col-span-2"
        >
          {(ids) => (
            <Controller
              control={control}
              name="pages"
              render={({ field }) => (
                <TagInput {...ids} value={field.value} onChange={field.onChange} noun="page" placeholder="Home, About, Contact" />
              )}
            />
          )}
        </Field>
      </FormSection>
      <FormSection title="Team and dates">
        <Field label="Owner" error={errors.ownerId?.message}>
          {(ids) => (
            <Select {...ids} {...register("ownerId")}>
              <option value="">Choose an owner</option>
              {owners.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Team" optional error={errors.developerIds?.message} hint="They can see every request on this project.">
          {(ids) => (
            <Controller
              control={control}
              name="developerIds"
              render={({ field }) => (
                <MultiPicker {...ids} value={field.value} onChange={field.onChange} placeholder="Nobody yet" options={workerOptions(workers)} />
              )}
            />
          )}
        </Field>
        <Field label="Start date" optional error={errors.startDate?.message}>
          {(ids) => <Input {...ids} type="date" {...register("startDate")} />}
        </Field>
        <Field label="Target completion" optional error={errors.targetDate?.message}>
          {(ids) => <Input {...ids} type="date" {...register("targetDate")} />}
        </Field>
      </FormSection>
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

const noAccess = (
  <EmptyState
    title="You can’t manage this project"
    description="Ask its owner or an admin if you need access."
    action={<ButtonLink href="/projects">All projects</ButtonLink>}
  />
);

export function NewProject() {
  const actor = useActor();
  const router = useRouter();
  const { loading } = useData();
  if (loading) return <FormSkeleton />;
  if (!canCreateProject(actor)) return noAccess;
  return (
    <>
      <PageHeader title="New project" />
      <ProjectForm
        submitLabel="Create project"
        initial={{
          name: "",
          description: "",
          websiteUrl: "",
          figmaUrl: "",
          client: "",
          ownerId: actor.id,
          developerIds: [],
          pages: [],
          startDate: "",
          targetDate: "",
          status: "IN_DEVELOPMENT",
        }}
        onSubmit={async (values) => {
          const { id } = await api("POST", "projects", values);
          toast.success("Project created");
          router.push(`/projects/${id}`);
        }}
      />
    </>
  );
}

export function EditProject({ id }: { id: string }) {
  const actor = useActor();
  const router = useRouter();
  const { projects, loading } = useData();
  if (loading) return <FormSkeleton />;
  const project = projects.find((p) => p.id === id);
  if (!project || !canManageProject(actor, project)) return noAccess;
  return (
    <>
      <PageHeader title={`Edit ${project.name}`} />
      <ProjectForm
        submitLabel="Save changes"
        initial={{
          name: project.name,
          description: project.description,
          websiteUrl: project.websiteUrl,
          figmaUrl: project.figmaUrl,
          client: project.client,
          ownerId: project.owner.id,
          developerIds: project.developers.map((d) => d.id),
          pages: project.pages,
          startDate: toDateInput(project.startDate),
          targetDate: toDateInput(project.targetDate),
          status: project.status,
        }}
        onSubmit={async (values) => {
          await api("PATCH", `projects/${id}`, values);
          toast.success("Project saved");
          router.push(`/projects/${id}`);
        }}
      />
    </>
  );
}
