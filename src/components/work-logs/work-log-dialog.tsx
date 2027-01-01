"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Field, Input, Options, Select, Textarea } from "@/components/ui/field";
import { Picker } from "@/components/ui/picker";
import { api } from "@/lib/client/api";
import { showFormError } from "@/lib/client/hooks";
import { WORK_CATEGORIES, WORK_CATEGORY_LABELS } from "@/lib/domain/constants";
import { toDateInput, todayInput } from "@/lib/domain/format";
import { canLogWork } from "@/lib/domain/permissions";
import { workLogSchema } from "@/lib/domain/schemas";
import type { WorkLog } from "@/lib/domain/types";

type FormInput = z.input<typeof workLogSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fixed request, when opened from its page. */
  requestId?: string;
  editing?: WorkLog;
}

export function WorkLogDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange} title={props.editing ? "Edit work log" : "Log work"}>
      {/* Mounted per opening, so it always starts from fresh values. */}
      <WorkLogForm {...props} />
    </Dialog>
  );
}

function WorkLogForm({ onOpenChange, requestId, editing }: Props) {
  const actor = useActor();
  const { activeRequests, projects } = useData();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(workLogSchema),
    defaultValues: {
      changeRequestId: editing?.changeRequestId ?? requestId ?? "",
      workDate: editing ? toDateInput(editing.workDate) : todayInput(),
      hours: editing?.hours ?? ("" as unknown as number),
      description: editing?.description ?? "",
      category: editing?.category ?? "DEVELOPMENT",
    } satisfies FormInput,
  });
  const loggable = activeRequests.filter((r) => canLogWork(actor, r, projects.find((p) => p.id === r.projectId)));

  const submit = handleSubmit(async ({ changeRequestId, ...fields }) => {
    try {
      if (editing) await api("PATCH", `work-logs/${editing.id}`, fields);
      else await api("POST", "work-logs", { changeRequestId, ...fields });
      toast.success(editing ? "Work log updated" : "Work logged");
      onOpenChange(false);
    } catch (error) {
      showFormError(error, setError);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-2 gap-4">
      {!requestId && !editing && (
        <Field label="Change request" error={errors.changeRequestId?.message} className="col-span-2">
          {(ids) => (
            <Controller
              control={control}
              name="changeRequestId"
              render={({ field }) => (
                <Picker
                  {...ids}
                  value={field.value || null}
                  onChange={(value) => field.onChange(value ?? "")}
                  placeholder="Choose a request"
                  emptyText="No requests you can log work on"
                  options={loggable.map((r) => ({ value: r.id, label: `${r.id} · ${r.title}`, hint: r.projectName }))}
                />
              )}
            />
          )}
        </Field>
      )}
      <Field label="Date" error={errors.workDate?.message}>
        {(ids) => <Input {...ids} type="date" {...register("workDate")} />}
      </Field>
      <Field label="Hours" error={errors.hours?.message}>
        {(ids) => (
          <Input {...ids} type="number" step="0.25" min="0.25" max="24" inputMode="decimal" placeholder="1.5" {...register("hours", { valueAsNumber: true })} />
        )}
      </Field>
      <Field label="Category" error={errors.category?.message} className="col-span-2">
        {(ids) => (
          <Select {...ids} {...register("category")}>
            <Options values={WORK_CATEGORIES} labels={WORK_CATEGORY_LABELS} />
          </Select>
        )}
      </Field>
      <Field label="What you did" error={errors.description?.message} className="col-span-2">
        {(ids) => <Textarea {...ids} rows={3} {...register("description")} />}
      </Field>
      <div className="col-span-2">
        <DialogActions>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            {editing ? "Save" : "Log work"}
          </Button>
        </DialogActions>
      </div>
    </form>
  );
}
