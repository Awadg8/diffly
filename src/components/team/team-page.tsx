"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendPasswordResetEmail } from "firebase/auth";
import { UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Avatar } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Options, Select } from "@/components/ui/field";
import { FilterBar, PageHeader, SearchInput } from "@/components/ui/page";
import { DataTable, type Column } from "@/components/ui/table";
import { api } from "@/lib/client/api";
import { firebase } from "@/lib/client/firebase";
import { showFormError, useUrlFilters } from "@/lib/client/hooks";
import { developerWorkload } from "@/lib/domain/analytics";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES } from "@/lib/domain/constants";
import { formatHours, plural } from "@/lib/domain/format";
import { canManageUsers, canViewTeam } from "@/lib/domain/permissions";
import { createUserSchema, updateUserSchema, type CreateUserInput } from "@/lib/domain/schemas";
import type { UserProfile } from "@/lib/domain/types";

async function sendInvite(email: string) {
  try {
    await sendPasswordResetEmail(firebase().auth, email);
    toast.success(`Sent ${email} a link to set their password`);
  } catch {
    toast.error("The account exists, but the email couldn’t be sent. Try again from the person’s row.");
  }
}

export function TeamPage() {
  const actor = useActor();
  const { users, activeRequests, workLogs, loading } = useData();
  const { values, set, clear, active } = useUrlFilters(["q", "role", "view"]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const admin = canManageUsers(actor);
  const workload = useMemo(
    () => new Map(developerWorkload(activeRequests, workLogs).map((d) => [d.id, d])),
    [activeRequests, workLogs],
  );

  if (!canViewTeam(actor)) return <EmptyState title="The team list isn’t available for your role" />;
  const term = values.q.trim().toLowerCase();
  const shown = users.filter(
    (u) =>
      u.active === (values.view !== "inactive") &&
      (!values.role || u.role === values.role) &&
      (!term || `${u.displayName} ${u.email} ${u.department} ${u.jobTitle}`.toLowerCase().includes(term)),
  );
  const columns: Column<UserProfile>[] = [
    {
      key: "name",
      header: "Name",
      cell: (u) => (
        <span className="flex min-w-44 items-center gap-2.5">
          <Avatar name={u.displayName} />
          <span className="min-w-0">
            <span className="block truncate font-medium">{u.displayName}</span>
            <span className="block truncate text-xs text-muted">{u.email}</span>
          </span>
        </span>
      ),
    },
    { key: "role", header: "Role", cell: (u) => ROLE_LABELS[u.role] },
    { key: "department", header: "Department", className: "max-md:hidden", cell: (u) => <span className="text-muted">{u.department || "—"}</span> },
    { key: "title", header: "Job title", className: "max-lg:hidden", cell: (u) => <span className="text-muted">{u.jobTitle || "—"}</span> },
    { key: "open", header: "Open requests", align: "right", className: "max-sm:hidden", cell: (u) => workload.get(u.id)?.open ?? 0 },
    { key: "hours", header: "Hours logged", align: "right", className: "max-sm:hidden", cell: (u) => formatHours(workload.get(u.id)?.hours ?? 0) },
    ...(admin
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            className: "w-16",
            cell: (u: UserProfile) => (
              <Button variant="ghost" size="sm" onClick={() => setEditing(u)} aria-label={`Edit ${u.displayName}`}>
                Edit
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <>
      <PageHeader
        title="Team members"
        meta={loading ? "Loading…" : plural(shown.length, "person", "people")}
        actions={
          admin && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <UserPlus /> Add person
            </Button>
          )
        }
      />
      <FilterBar>
        <SearchInput label="Search people" value={values.q} onChange={(v) => set("q", v)} />
        <Select aria-label="Role" value={values.role} onChange={(e) => set("role", e.target.value)} className="w-40">
          <option value="">Any role</option>
          <Options values={ROLES} labels={ROLE_LABELS} />
        </Select>
        <Select aria-label="Show" value={values.view} onChange={(e) => set("view", e.target.value)} className="w-32">
          <option value="">Active</option>
          <option value="inactive">Deactivated</option>
        </Select>
        {active && (
          <Button variant="ghost" onClick={clear}>
            Clear
          </Button>
        )}
      </FilterBar>
      <DataTable
        key={JSON.stringify(values)}
        caption="Team members"
        columns={columns}
        rows={shown}
        rowKey={(u) => u.id}
        loading={loading}
        pageSize={25}
        empty={<EmptyState title="Nobody matches" action={active && <Button onClick={clear}>Clear filters</Button>} />}
      />
      <Dialog
        open={adding}
        onOpenChange={setAdding}
        title="Add a person"
        description="They get an email with a link to choose their own password."
      >
        <AddForm onDone={() => setAdding(false)} />
      </Dialog>
      <Dialog open={!!editing} onOpenChange={() => setEditing(null)} title={editing?.displayName ?? ""} description={editing?.email}>
        {editing && <EditForm user={editing} self={editing.id === actor.id} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: { email: "", displayName: "", role: "DEVELOPER" as CreateUserInput["role"], department: "", jobTitle: "" },
  });
  const role = useWatch({ control, name: "role" });
  const submit = handleSubmit(async (values) => {
    try {
      await api("POST", "users", values);
      onDone();
      await sendInvite(values.email);
    } catch (error) {
      showFormError(error, setError);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Name" error={errors.displayName?.message}>
        {(ids) => <Input {...ids} {...register("displayName")} />}
      </Field>
      <Field label="Work email" error={errors.email?.message}>
        {(ids) => <Input {...ids} type="email" {...register("email")} />}
      </Field>
      <Field label="Role" error={errors.role?.message} hint={ROLE_DESCRIPTIONS[role]}>
        {(ids) => (
          <Select {...ids} {...register("role")}>
            <Options values={ROLES} labels={ROLE_LABELS} />
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Department" optional error={errors.department?.message}>
          {(ids) => <Input {...ids} {...register("department")} />}
        </Field>
        <Field label="Job title" optional error={errors.jobTitle?.message}>
          {(ids) => <Input {...ids} {...register("jobTitle")} />}
        </Field>
      </div>
      <DialogActions>
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Add and send link
        </Button>
      </DialogActions>
    </form>
  );
}

function EditForm({ user, self, onDone }: { user: UserProfile; self: boolean; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(updateUserSchema),
    defaultValues: { displayName: user.displayName, role: user.role, department: user.department, jobTitle: user.jobTitle, active: user.active },
  });
  const role = useWatch({ control, name: "role" });
  const submit = handleSubmit(async (values) => {
    try {
      // Disabled inputs report undefined, so the values an admin can't change on themselves are restated.
      await api("PATCH", `users/${user.id}`, { ...values, ...(self && { role: user.role, active: true }) });
      toast.success("Changes saved");
      onDone();
    } catch (error) {
      showFormError(error, setError);
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Name" error={errors.displayName?.message}>
        {(ids) => <Input {...ids} {...register("displayName")} />}
      </Field>
      <Field
        label="Role"
        error={errors.role?.message}
        hint={self ? "Another admin has to change your own role." : ROLE_DESCRIPTIONS[role ?? user.role]}
      >
        {(ids) => (
          <Select {...ids} aria-disabled={self} {...register("role")} className={self ? "pointer-events-none opacity-60" : undefined}>
            <Options values={ROLES} labels={ROLE_LABELS} />
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Department" optional error={errors.department?.message}>
          {(ids) => <Input {...ids} {...register("department")} />}
        </Field>
        <Field label="Job title" optional error={errors.jobTitle?.message}>
          {(ids) => <Input {...ids} {...register("jobTitle")} />}
        </Field>
      </div>
      {!self && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-(--accent)" {...register("active")} />
          <span>
            Can sign in
            <span className="block text-xs text-muted">Turning this off signs them out. Their work stays on record.</span>
          </span>
        </label>
      )}
      <DialogActions>
        {user.active && !self && (
          <Button variant="ghost" className="mr-auto" onClick={() => void sendInvite(user.email)}>
            Send password link
          </Button>
        )}
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
