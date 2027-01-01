import "server-only";
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import type { z } from "zod";
import { WORK_CATEGORY_LABELS } from "@/lib/domain/constants";
import { formatDateOnly, formatHours, roundHours } from "@/lib/domain/format";
import { canEditWorkLog, canLogWork } from "@/lib/domain/permissions";
import type { editWorkLogSchema, WorkLogInput } from "@/lib/domain/schemas";
import type { WorkLog } from "@/lib/domain/types";
import { conflict, forbidden, notFound } from "../errors";
import { db, transact } from "../firebase-admin";
import { addHistory, dateOnly, getProject, getRequest, personOf, type ServerActor } from "../store";

type WorkFields = z.infer<typeof editWorkLogSchema>;
const logRef = (id: string) => db().doc(`workLogs/${id}`);

/** Hours on the request's other logs. Re-summing means the total cannot drift. */
async function otherHours(tx: Transaction, requestId: string, exceptId?: string) {
  const logs = await tx.get(db().collection("workLogs").where("changeRequestId", "==", requestId).select("hours"));
  return logs.docs.filter((doc) => doc.id !== exceptId).reduce((sum, doc) => sum + (doc.get("hours") as number), 0);
}

async function getLog(tx: Transaction, id: string): Promise<WorkLog> {
  const snapshot = await tx.get(logRef(id));
  if (!snapshot.exists) throw notFound("That work log");
  return { ...(snapshot.data() as WorkLog), id };
}

const describe = (log: { hours: number; category: WorkLog["category"]; workDate: WorkLog["workDate"] }) =>
  `${formatHours(log.hours)} ${WORK_CATEGORY_LABELS[log.category].toLowerCase()} on ${formatDateOnly(log.workDate)}`;

const setActualHours = (tx: Transaction, requestId: string, hours: number, now: Timestamp) =>
  tx.update(db().doc(`changeRequests/${requestId}`), { actualHours: roundHours(hours), updatedAt: now });

export const createWorkLog = (actor: ServerActor, input: WorkLogInput): Promise<{ id: string }> =>
  transact(async (tx) => {
    const request = await getRequest(tx, input.changeRequestId);
    const project = await getProject(tx, request.projectId);
    if (!canLogWork(actor, request, project)) throw forbidden("You can only log work on requests assigned to you.");
    if (request.archived) throw conflict(`${request.id} is archived. Restore it before logging work.`);
    const others = await otherHours(tx, request.id);
    const now = Timestamp.now();
    const ref = db().collection("workLogs").doc();
    const log = {
      changeRequestId: request.id,
      requestTitle: request.title,
      projectId: request.projectId,
      projectName: request.projectName,
      developer: personOf(actor),
      workDate: dateOnly(input.workDate),
      hours: input.hours,
      description: input.description,
      category: input.category,
      viewerIds: request.viewerIds,
      createdAt: now,
      updatedAt: now,
    };
    tx.create(ref, log);
    setActualHours(tx, request.id, others + input.hours, now);
    addHistory(tx, request, actor, now, [{ action: "WORK_LOGGED", newValue: input.hours, description: describe(log) }]);
    return { id: ref.id };
  });

export async function updateWorkLog(actor: ServerActor, id: string, input: WorkFields): Promise<void> {
  await transact(async (tx) => {
    const log = await getLog(tx, id);
    if (!canEditWorkLog(actor, log)) throw forbidden("You can only edit your own work logs.");
    const request = await getRequest(tx, log.changeRequestId);
    const others = await otherHours(tx, request.id, id);
    const now = Timestamp.now();
    const next = { ...input, workDate: dateOnly(input.workDate) };
    tx.update(logRef(id), { ...next, updatedAt: now });
    setActualHours(tx, request.id, others + input.hours, now);
    addHistory(tx, request, actor, now, [
      {
        action: "WORK_LOG_EDITED",
        previousValue: `${describe(log)}: ${log.description}`,
        newValue: `${describe(next)}: ${next.description}`,
        description: `Work log by ${log.developer.name} edited`,
      },
    ]);
  });
}

export async function deleteWorkLog(actor: ServerActor, id: string): Promise<void> {
  await transact(async (tx) => {
    const log = await getLog(tx, id);
    if (!canEditWorkLog(actor, log)) throw forbidden("You can only delete your own work logs.");
    const request = await getRequest(tx, log.changeRequestId);
    const others = await otherHours(tx, request.id, id);
    const now = Timestamp.now();
    tx.delete(logRef(id));
    setActualHours(tx, request.id, others, now);
    addHistory(tx, request, actor, now, [
      {
        action: "WORK_LOG_DELETED",
        previousValue: `${describe(log)}: ${log.description}`,
        description: `Work log by ${log.developer.name} deleted`,
      },
    ]);
  });
}
