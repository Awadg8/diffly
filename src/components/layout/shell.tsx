"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { logOut, useAuth } from "@/components/providers/auth-provider";
import { DataProvider, useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { isPreparing, onPreparingChange } from "@/lib/client/live-query";
import { BrandLoader, Wordmark } from "./brand";
import { SetupScreen } from "./setup-screen";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

const KEY = "diffly:sidebar";
const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
};

/** Sends signed-out visitors to the login page. Data itself is protected by rules and the API. */
export function Shell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) === "collapsed",
    () => false,
  );
  const toggle = () => {
    localStorage.setItem(KEY, collapsed ? "open" : "collapsed");
    window.dispatchEvent(new Event("storage"));
  };

  useEffect(() => {
    if (auth.status !== "signedOut") return;
    const target = pathname + window.location.search;
    router.replace(target === "/dashboard" ? "/login" : `/login?next=${encodeURIComponent(target)}`);
  }, [auth.status, pathname, router]);

  if (auth.status === "unconfigured") return <SetupScreen />;
  if (auth.status === "noAccess")
    return (
      <AccessMessage
        title="This account doesn’t have access"
        description={`${auth.email} is signed in, but it isn’t an active Diffly member. Ask an admin to add you.`}
      />
    );
  if (auth.status === "profileError")
    return (
      <AccessMessage
        title="Your profile couldn’t be loaded"
        description={
          auth.blocked
            ? `You’re signed in as ${auth.email}, but the database refused the request. Its security rules probably haven’t been deployed. An admin can do that with “npm run deploy:rules”, as the README describes.`
            : `You’re signed in as ${auth.email}, but the database didn’t answer as expected. Try again in a moment.`
        }
        retry
      />
    );
  if (auth.status !== "ready") return <BrandLoader />;

  return (
    <DataProvider key={auth.profile.id}>
      <a
        href="#main"
        className="sr-only z-50 rounded-md border bg-bg px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-dvh">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
        <div className="min-w-0 flex-1">
          <Topbar />
          <main id="main" className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 print:max-w-none print:p-0">
            <DataNotices />
            <Suspense>{children}</Suspense>
          </main>
        </div>
      </div>
    </DataProvider>
  );
}

function AccessMessage({ title, description, retry }: { title: string; description: string; retry?: boolean }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="text-center">
        <Wordmark />
        <EmptyState
          className="py-6"
          title={title}
          description={description}
          action={
            <div className="flex justify-center gap-2">
              {retry && (
                <Button variant="primary" onClick={() => window.location.reload()}>
                  Try again
                </Button>
              )}
              <Button onClick={() => void logOut()}>Sign out</Button>
            </div>
          }
        />
      </div>
    </main>
  );
}

function DataNotices() {
  const { error, truncated } = useData();
  const preparing = useSyncExternalStore(onPreparingChange, isPreparing, () => false);
  if (!error && !truncated && !preparing) return null;
  return (
    <div className="mb-4 space-y-2 print:hidden">
      {error && <Notice tone="danger">{error}</Notice>}
      {preparing && (
        <Notice>
          The database is still being prepared, so some data is missing. It will appear here by itself, usually within a few minutes.
        </Notice>
      )}
      {truncated && (
        <Notice tone="warning">There are more records than this view keeps live, so totals cover the most recent ones only.</Notice>
      )}
    </div>
  );
}
