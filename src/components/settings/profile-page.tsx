"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendPasswordResetEmail } from "firebase/auth";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useActor } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, FormSection, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page";
import { api } from "@/lib/client/api";
import { firebase } from "@/lib/client/firebase";
import { showFormError } from "@/lib/client/hooks";
import { ROLE_LABELS } from "@/lib/domain/constants";
import { profileSchema } from "@/lib/domain/schemas";

export function ProfilePage() {
  const { profile } = useActor();
  const [sending, setSending] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: profile.displayName, department: profile.department, jobTitle: profile.jobTitle },
  });
  const submit = handleSubmit(async (values) => {
    try {
      await api("PATCH", "me", values);
      reset(values);
      toast.success("Profile saved");
    } catch (error) {
      showFormError(error, setError);
    }
  });
  const sendLink = async () => {
    setSending(true);
    try {
      await sendPasswordResetEmail(firebase().auth, profile.email);
      toast.success(`Password link sent to ${profile.email}`);
    } catch {
      toast.error("Couldn’t send the email. Try again in a few minutes.");
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="max-w-2xl">
      <PageHeader title="Profile" meta={`${profile.email} · ${ROLE_LABELS[profile.role]}`} />
      <form onSubmit={submit} noValidate>
        <FormSection title="About you">
          <Field label="Name" error={errors.displayName?.message} className="sm:col-span-2">
            {(ids) => <Input {...ids} autoComplete="name" {...register("displayName")} />}
          </Field>
          <Field label="Department" optional error={errors.department?.message}>
            {(ids) => <Input {...ids} {...register("department")} />}
          </Field>
          <Field label="Job title" optional error={errors.jobTitle?.message}>
            {(ids) => <Input {...ids} autoComplete="organization-title" {...register("jobTitle")} />}
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </div>
        </FormSection>
      </form>
      <FormSection title="Password" description="We’ll email you a link to choose a new one.">
        <div>
          <Button loading={sending} onClick={sendLink}>
            Send password link
          </Button>
        </div>
      </FormSection>
    </div>
  );
}
