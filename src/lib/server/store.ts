import "server-only";
import { Timestamp, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { HISTORY_ACTION_LABELS, type HistoryAction } from "@/lib/domain/constants";
import type { Actor } from "@/lib/domain/permissions";
import type {
  AppNotification,
  ChangeRequest,
  HistoryValue,
  NotificationType,
  PersonRef,
  Project,
  UserProfile,
} from "@/lib/domain/types";
import { invalid, notFound } from "./errors";
import { db } from "./firebase-admin";

export interface ServerActor extends Actor {
  name: string;
  email: string;
}

export const personOf = (actor: ServerActor): PersonRef => ({ id: actor.id, name: actor.name });
export const unique = (ids: (string | null | undefined)[]) => [...new Set(ids.filter((id): id is string => !!id))];

/** YYYY-MM-DD to UTC midnight. */
export const dateOnly = (value: string) => Timestamp.fromDate(new Date(`${value}T00:00:00Z`));
export const optionalDateOnly = (value: string) => (value ? dateOnly(value) : null);

/**
 * Takes the next number from counters/{name}. The read locks the counter for the
 * transaction, so concurrent requests queue up and can never share a number.
 */
export async function nextNumber(tx: Transaction, name: "changeRequests" | "projects") {
  const ref = db().doc(`counters/${name}`);
  const snapshot = await tx.get(ref);
  const value = ((snapshot.data()?.current as number | undefined) ?? 0) + 1;
  return { value, commit: () => tx.set(ref, { current: value }) };
}

export async function getProject(tx: Transaction, id: string): Promise<Project> {
  const snapshot = await tx.get(db().doc(`projects/${id}`));
  if (!snapshot.exists) throw notFound("That project");
  return { ...(snapshot.data() as Project), id: snapshot.id };
}

export async function getRequest(tx: Transaction, id: string): Promise<ChangeRequest> {
  const snapshot = await tx.get(db().doc(`changeRequests/${id}`));
  if (!snapshot.exists) throw notFound(`Change request ${id}`);
  return { ...(snapshot.data() as ChangeRequest), id: snapshot.id };
}

const WORKING_ROLES = ["ADMIN", "PROJECT_MANAGER", "DEVELOPER"];

/** Resolves user IDs to names. People already on the record may stay after deactivation. */
export async function resolvePeople(
  tx: Transaction,
  ids: string[],
  options: { field: string; roles?: string[]; keep?: PersonRef[] },
): Promise<PersonRef[]> {
  if (ids.length === 0) return [];
  const roles = options.roles ?? WORKING_ROLES;
  const snapshots = await tx.getAll(...ids.map((id) => db().doc(`users/${id}`)));
  return snapshots.map((snapshot) => {
    const kept = options.keep?.find((person) => person.id === snapshot.id);
    const user = snapshot.data() as UserProfile | undefined;
    if (user?.active && roles.includes(user.role)) return { id: snapshot.id, name: user.displayName };
    if (kept) return kept;
    const message = user ? `${user.displayName} can't be given this role on a project.` : "That person was not found.";
    throw invalid(message, { [options.field]: message });
  });
}

/** Matches a requester's email to an active account. */
export async function findUserIdByEmail(tx: Transaction, email: string): Promise<string | null> {
  if (!email) return null;
  const result = await tx.get(db().collection("users").where("email", "==", email.toLowerCase()).limit(1));
  const user = result.docs[0];
  return user && (user.data() as UserProfile).active ? user.id : null;
}

export const viewersOf = (
  request: Pick<ChangeRequest, "assigneeIds" | "createdBy" | "submitterId" | "requesterUserId">,
  project: Pick<Project, "memberIds">,
) =>
  unique([
    ...project.memberIds,
    ...request.assigneeIds,
    request.createdBy.id,
    request.submitterId,
    request.requesterUserId,
  ]).sort();

export interface HistoryInput {
  action: HistoryAction;
  description?: string;
  previousValue?: HistoryValue;
  newValue?: HistoryValue;
}

type HistoryTarget = Pick<ChangeRequest, "id" | "projectId" | "projectName" | "title" | "viewerIds">;

/** Appends audit entries inside the same transaction as the change they describe. */
export function addHistory(tx: Transaction, target: HistoryTarget, actor: ServerActor, now: Timestamp, entries: HistoryInput[]) {
  entries.forEach((entry, index) => {
    tx.create(db().collection("changeHistory").doc(), {
      changeRequestId: target.id,
      projectId: target.projectId,
      projectName: target.projectName,
      requestTitle: target.title,
      action: entry.action,
      previousValue: entry.previousValue ?? null,
      newValue: entry.newValue ?? null,
      description: entry.description ?? HISTORY_ACTION_LABELS[entry.action],
      performedBy: personOf(actor),
      // One millisecond apart, so entries from one action keep their order.
      createdAt: Timestamp.fromMillis(now.toMillis() + index),
      viewerIds: target.viewerIds,
    });
  });
}

export function notify(
  tx: Transaction,
  userIds: (string | null | undefined)[],
  actor: Pick<ServerActor, "id">,
  now: Timestamp,
  message: { type: NotificationType; title: string; body: string; link: string },
) {
  for (const userId of unique(userIds)) {
    if (userId === actor.id) continue;
    const notification: Omit<AppNotification, "id"> = { userId, ...message, read: false, createdAt: now };
    tx.create(db().collection("notifications").doc(), notification);
  }
}

const CHILDREN = [
  ["changeHistory", "changeRequestId"],
  ["comments", "changeRequestId"],
  ["workLogs", "changeRequestId"],
  ["attachments", "parentId"],
] as const;

/** Refs of every document that copies the request's viewerIds. Call before any write. */
export async function readChildRefs(tx: Transaction, requestId: string): Promise<DocumentReference[]> {
  const results = await Promise.all(
    CHILDREN.map(([collection, field]) => tx.get(db().collection(collection).where(field, "==", requestId).select())),
  );
  return results.flatMap((result) => result.docs.map((doc) => doc.ref));
}

export const sameIds = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
