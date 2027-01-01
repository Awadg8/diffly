"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { BrandLoader, Wordmark } from "@/components/layout/brand";
import { errorCode } from "@/lib/client/error-code";
import { SetupScreen } from "@/components/layout/setup-screen";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/field";
import { firebase } from "@/lib/client/firebase";

const loginSchema = z.object({
  email: z.email("Enter your email address"),
  password: z.string().min(1, "Enter your password"),
});
const resetSchema = loginSchema.pick({ email: true });

/** Where people land after signing in. The shell there also explains missing access. */
const HOME = "/dashboard";

/** Only same-site paths, so a crafted link can't send people elsewhere after sign-in. */
function safeNext(value: string | null): string {
  if (!value) return HOME;
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin && value.startsWith("/") ? url.pathname + url.search : HOME;
  } catch {
    return HOME;
  }
}

const authMessage = (error: unknown) => {
  const code = errorCode(error);
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(code))
    return "That email and password don’t match an account.";
  if (code === "auth/user-disabled") return "This account has been deactivated. Ask an admin for help.";
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a few minutes, or reset your password.";
  return "Couldn’t sign in. Check your connection and try again.";
};

export function LoginScreen() {
  const auth = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [resetting, setResetting] = useState(false);
  const signedIn = auth.status === "ready" || auth.status === "noAccess" || auth.status === "profileError";

  useEffect(() => {
    if (signedIn) router.replace(auth.status === "ready" ? safeNext(params.get("next")) : HOME);
  }, [signedIn, auth.status, params, router]);

  if (auth.status === "unconfigured") return <SetupScreen />;
  if (auth.status !== "signedOut") return <BrandLoader />;
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-xs">
        <Wordmark className="text-xl" />
        <p className="mt-1 text-muted">Every change, under control.</p>
        <div className="mt-8">{resetting ? <ResetForm onBack={() => setResetting(false)} /> : <SignInForm onForgot={() => setResetting(true)} />}</div>
      </div>
    </main>
  );
}

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const submit = handleSubmit(async ({ email, password }) => {
    setFailure(null);
    try {
      await signInWithEmailAndPassword(firebase().auth, email, password);
    } catch (error) {
      setFailure(authMessage(error));
    }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {failure && <Notice tone="danger">{failure}</Notice>}
      <Field label="Email" error={formState.errors.email?.message}>
        {(ids) => <Input {...ids} type="email" autoComplete="username" autoFocus {...register("email")} />}
      </Field>
      <Field label="Password" error={formState.errors.password?.message}>
        {(ids) => <Input {...ids} type="password" autoComplete="current-password" {...register("password")} />}
      </Field>
      <Button type="submit" variant="primary" className="w-full" loading={formState.isSubmitting}>
        Sign in
      </Button>
      <button type="button" onClick={onForgot} className="text-sm text-muted hover:text-fg">
        Forgot your password?
      </button>
    </form>
  );
}

function ResetForm({ onBack }: { onBack: () => void }) {
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { email: "" } });
  const submit = handleSubmit(async ({ email }) => {
    setFailed(false);
    try {
      await sendPasswordResetEmail(firebase().auth, email);
      setSent(true);
    } catch (error) {
      // Same answer either way, so the form can't be used to discover accounts.
      if (errorCode(error) === "auth/user-not-found") setSent(true);
      else setFailed(true);
    }
  });
  if (sent)
    return (
      <div className="space-y-4">
        <Notice>If that address has an account, a reset link is on its way.</Notice>
        <Button onClick={onBack} className="w-full">
          Back to sign in
        </Button>
      </div>
    );
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {failed && <Notice tone="danger">Couldn’t send the email. Try again in a few minutes.</Notice>}
      <Field label="Email" hint="We’ll send a link to choose a new password." error={formState.errors.email?.message}>
        {(ids) => <Input {...ids} type="email" autoComplete="username" autoFocus {...register("email")} />}
      </Field>
      <Button type="submit" variant="primary" className="w-full" loading={formState.isSubmitting}>
        Send reset link
      </Button>
      <button type="button" onClick={onBack} className="text-sm text-muted hover:text-fg">
        Back to sign in
      </button>
    </form>
  );
}
