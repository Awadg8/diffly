"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, FormSection, Input } from "@/components/ui/field";
import { PageHeader, Properties, Property } from "@/components/ui/page";
import { TagInput } from "@/components/ui/tag-input";
import { api, errorMessage } from "@/lib/client/api";
import { showFormError } from "@/lib/client/hooks";
import type { GmailStatus } from "@/lib/domain/integrations";
import { plural } from "@/lib/domain/format";
import { canConfigure } from "@/lib/domain/permissions";
import { settingsSchema } from "@/lib/domain/schemas";

export function SettingsPage() {
  const actor = useActor();
  if (!canConfigure(actor)) return <EmptyState title="Only admins can change settings" />;
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <GeneralForm />
      <GmailSettings />
    </div>
  );
}

function GeneralForm() {
  const { settings } = useData();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(settingsSchema), values: settings });
  const submit = handleSubmit(async (values) => {
    try {
      await api("PATCH", "settings", values);
      toast.success("Settings saved");
    } catch (error) {
      showFormError(error, setError);
    }
  });
  return (
    <form onSubmit={submit} noValidate>
      <FormSection title="Recording changes">
        <Field
          label="Departments"
          optional
          error={errors.departments?.message}
          hint="Suggested on every request form, so reports group them correctly."
          className="sm:col-span-2"
        >
          {(ids) => (
            <Controller
              control={control}
              name="departments"
              render={({ field }) => (
                <TagInput {...ids} value={field.value} onChange={field.onChange} noun="department" placeholder="Marketing, Sales" />
              )}
            />
          )}
        </Field>
        <Field
          label="Frequently changed after"
          error={errors.frequentChangeThreshold?.message}
          hint="Changes to one page before it’s called out."
        >
          {(ids) => <Input {...ids} type="number" min={2} max={100} {...register("frequentChangeThreshold", { valueAsNumber: true })} />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
            Save changes
          </Button>
        </div>
      </FormSection>
    </form>
  );
}

const RESULTS: Record<string, { ok: boolean; message: string }> = {
  connected: { ok: true, message: "Gmail connected" },
  denied: { ok: false, message: "Gmail wasn’t connected because access wasn’t granted." },
  expired: { ok: false, message: "The Google sign-in expired. Start again." },
  failed: { ok: false, message: "Gmail couldn’t be connected. Check the server settings." },
};

function GmailSettings() {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"connect" | "sync" | "query" | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const load = useCallback(
    () =>
      api<GmailStatus>("GET", "integrations/gmail")
        .then(setStatus)
        .catch(() => setFailed(true)),
    [],
  );
  useEffect(() => void load(), [load]);

  const result = params.get("gmail");
  useEffect(() => {
    const outcome = result && RESULTS[result];
    if (!outcome) return;
    (outcome.ok ? toast.success : toast.error)(outcome.message);
    router.replace("/settings");
  }, [result, router]);

  const run = async (name: NonNullable<typeof busy>, action: () => Promise<void>) => {
    setBusy(name);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };
  const connect = () =>
    run("connect", async () => window.location.assign((await api<{ url: string }>("POST", "integrations/gmail/connect")).url));
  const sync = () =>
    run("sync", async () => {
      try {
        const { imported } = await api<{ imported: number }>("POST", "integrations/gmail/sync");
        toast.success(imported ? `${plural(imported, "email")} added to the inbox` : "No new email");
      } finally {
        await load();
      }
    });
  const saveQuery = () =>
    run("query", async () => {
      await api("PATCH", "integrations/gmail", { query });
      toast.success("Search saved");
      setQuery(null);
      await load();
    });

  return (
    <FormSection
      title="Gmail import"
      description="Adds matching emails to the inbox as drafts. A person always reviews them before they become change requests."
    >
      <div className="space-y-4 sm:col-span-2">
        {failed && <Notice tone="danger">The Gmail status could not be loaded. Reload the page to try again.</Notice>}
        {!status && !failed && <Skeleton className="h-20" />}
        {status?.state === "NOT_CONFIGURED" && (
          <Notice tone="warning">
            <p className="font-medium">Not set up. No email is being imported.</p>
            <p className="mt-1">Add these server settings, then restart. The README explains where to find them.</p>
            <ul className="mt-2 font-mono text-xs">
              {status.missing.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </Notice>
        )}
        {status?.state === "DISCONNECTED" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Ready to connect. Diffly asks for read-only access to one mailbox.</p>
            <Button variant="primary" loading={busy === "connect"} onClick={connect}>
              Connect Gmail
            </Button>
          </div>
        )}
        {status?.state === "CONNECTED" && (
          <>
            {status.lastError && <Notice tone="danger">The last import failed: {status.lastError}</Notice>}
            <Properties className="border-y">
              <Property label="Mailbox">{status.mailbox}</Property>
              <Property label="Last import">{status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString("en-GB") : "Never"}</Property>
              <Property label="Automatic import">{status.scheduleConfigured ? "Endpoint ready, needs a scheduler" : "Off"}</Property>
              <Property label="AI suggestions">{status.aiConfigured ? "On" : "Off, emails arrive unanalysed"}</Property>
            </Properties>
            <div className="flex items-end gap-2">
              <Field label="Import emails matching" hint="Any Gmail search. A label keeps unrelated mail out." className="flex-1">
                {(ids) => <Input {...ids} value={query ?? status.query} maxLength={500} onChange={(e) => setQuery(e.target.value)} />}
              </Field>
              <Button className="mb-6" loading={busy === "query"} disabled={!query?.trim() || query === status.query} onClick={saveQuery}>
                Save
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" loading={busy === "sync"} onClick={sync}>
                Import now
              </Button>
              <Button onClick={() => setDisconnecting(true)}>Disconnect</Button>
            </div>
          </>
        )}
      </div>
      <ConfirmDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        title="Disconnect Gmail?"
        description="Diffly deletes its access. Emails already imported stay in the inbox."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          await api("DELETE", "integrations/gmail");
          await load();
        }}
      />
    </FormSection>
  );
}
