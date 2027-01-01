"use client";

import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type Query,
  type QueryConstraint,
} from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { firebase } from "@/lib/client/firebase";
import { liveQueryMessage, watchQuery } from "@/lib/client/live-query";
import { canReadEverything, canReviewIncoming, canViewTeam, canViewWorkLogs } from "@/lib/domain/permissions";
import {
  DEFAULT_SETTINGS,
  type AppNotification,
  type ChangeRequest,
  type GeneralSettings,
  type IncomingRequest,
  type Project,
  type UserProfile,
  type WorkLog,
} from "@/lib/domain/types";
import { useActor } from "./auth-provider";

/** Newest records kept live. Reaching a limit shows a notice instead of silently hiding data. */
export const LIVE_LIMITS = { requests: 5000, workLogs: 10_000, incoming: 1000, notifications: 50 };

interface AppData {
  projects: Project[];
  /** Includes archived requests. Most screens want activeRequests. */
  requests: ChangeRequest[];
  activeRequests: ChangeRequest[];
  workLogs: WorkLog[];
  users: UserProfile[];
  incoming: IncomingRequest[];
  notifications: AppNotification[];
  settings: GeneralSettings;
  loading: boolean;
  error: string | null;
  truncated: boolean;
}

const DataContext = createContext<AppData | null>(null);

/** Live query. Pass null to skip it. The query must be memoised by the caller. */
export function useCollection<T extends { id: string }>(source: Query<DocumentData> | null) {
  const [state, setState] = useState<{ source: typeof source; data: T[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!source) return;
    return watchQuery(
      (onData, onError) =>
        onSnapshot(
          source,
          (snapshot) => {
            onData();
            const data = snapshot.docs.map((d) => ({ ...d.data({ serverTimestamps: "estimate" }), id: d.id }) as unknown as T);
            setState({ source, data, error: null });
          },
          onError,
        ),
      (error) => {
        console.error("[diffly] Live query failed", error);
        setState({ source, data: [], error: liveQueryMessage(error) });
      },
    );
  }, [source]);
  const current = state?.source === source ? state : null;
  return { data: current?.data ?? (EMPTY as T[]), loading: !!source && !current, error: current?.error ?? null };
}
const EMPTY: never[] = [];

export function DataProvider({ children }: { children: ReactNode }) {
  const { id, role } = useActor();

  const queries = useMemo(() => {
    const { db } = firebase();
    const actor = { id, role };
    // Rules reject unscoped lists, so everyone else asks only for what lists them.
    const scoped = (name: string, everything: boolean, ...rest: QueryConstraint[]) =>
      query(collection(db, name), ...(everything ? [] : [where("viewerIds", "array-contains", id)]), ...rest);
    const all = canReadEverything(actor);
    return {
      projects: query(collection(db, "projects"), orderBy("number", "desc")),
      requests: scoped("changeRequests", all, orderBy("number", "desc"), limit(LIVE_LIMITS.requests)),
      workLogs: canViewWorkLogs(actor) ? scoped("workLogs", all, orderBy("workDate", "desc"), limit(LIVE_LIMITS.workLogs)) : null,
      users: canViewTeam(actor) ? query(collection(db, "users"), orderBy("displayName")) : null,
      incoming: scoped("incomingRequests", all || canReviewIncoming(actor), orderBy("createdAt", "desc"), limit(LIVE_LIMITS.incoming)),
      notifications: query(
        collection(db, "notifications"),
        where("userId", "==", id),
        orderBy("createdAt", "desc"),
        limit(LIVE_LIMITS.notifications),
      ),
    };
  }, [id, role]);

  const projects = useCollection<Project>(queries.projects);
  const requests = useCollection<ChangeRequest>(queries.requests);
  const workLogs = useCollection<WorkLog>(queries.workLogs);
  const users = useCollection<UserProfile>(queries.users);
  const incoming = useCollection<IncomingRequest>(queries.incoming);
  const notifications = useCollection<AppNotification>(queries.notifications);
  const [settings, setSettings] = useState<GeneralSettings>(DEFAULT_SETTINGS);

  useEffect(
    () =>
      onSnapshot(
        doc(firebase().db, "settings/general"),
        (snapshot) => setSettings({ ...DEFAULT_SETTINGS, ...snapshot.data() }),
        (error) => console.error("[diffly] Settings could not be loaded", error),
      ),
    [],
  );

  const activeRequests = useMemo(() => requests.data.filter((r) => !r.archived), [requests.data]);
  const value = useMemo<AppData>(
    () => ({
      projects: projects.data,
      requests: requests.data,
      activeRequests,
      workLogs: workLogs.data,
      users: users.data,
      incoming: incoming.data,
      notifications: notifications.data,
      settings,
      loading: projects.loading || requests.loading || workLogs.loading || users.loading || incoming.loading,
      error: projects.error ?? requests.error ?? workLogs.error ?? users.error ?? incoming.error,
      truncated:
        requests.data.length >= LIVE_LIMITS.requests ||
        workLogs.data.length >= LIVE_LIMITS.workLogs ||
        incoming.data.length >= LIVE_LIMITS.incoming,
    }),
    [projects, requests, activeRequests, workLogs, users, incoming, notifications, settings],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): AppData {
  const data = useContext(DataContext);
  if (!data) throw new Error("useData must be used inside DataProvider");
  return data;
}
