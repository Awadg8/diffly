import "server-only";
import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";
import { CHANGE_TYPE_LABELS, SOURCE_LABELS, STATUS_LABELS, type RequestStatus } from "@/lib/domain/constants";
import { formatChangeId, formatDateOnly, formatHours, pageKey } from "@/lib/domain/format";
import { canContribute, canCreateRequests, canManageRequest, canUpdateStatus } from "@/lib/domain/permissions";
import type { CreateChangeRequestInput, EditChangeRequestInput } from "@/lib/domain/schemas";
import type { ChangeRequest, PersonRef } from "@/lib/domain/types";
import { isClosed, nextStatuses } from "@/lib/domain/workflow";
import { conflict, forbidden, invalid } from "../errors";
import { db, transact } from "../firebase-admin";
import {
  addHistory,
  dateOnly,
  findUserIdByEmail,
  getProject,
  getRequest,
  nextNumber,
  notify,
  personOf,
  readChildRefs,
  resolvePeople,
  sameIds,
  viewersOf,
  type HistoryInput,
  type ServerActor,
} from "../store";

const requestRef = (id: string) => db().doc(`changeRequests/${id}`);
const linkTo = (id: string) => `/change-requests/${id}`;

const assertNotArchived = (request: ChangeRequest) => {
  if (request.archived) throw conflict(`${request.id} is archived. Restore it before making changes.`);
};

/**
 * Does every read a creation needs and returns a function that does the writes,
 * so converting an incoming request can share one transaction with it.
 */
export async function prepareCreate(
  tx: Transaction,
  actor: ServerActor,
  input: CreateChangeRequestInput,
  origin: { incomingRequestId: string; submitterId: string | null } | null = null,
) {
  const project = await getProject(tx, input.projectId);
  if (!canCreateRequests(actor) || !canManageRequest(actor, project))
    throw forbidden("You can only record change requests on projects you manage.");
  if (project.archived) throw conflict(`${project.name} is archived. Restore the project first.`);

  const assignees = await resolvePeople(tx, input.assigneeIds, { field: "assigneeIds" });
  const requesterUserId = await findUserIdByEmail(tx, input.requesterEmail);
  const related = input.relatedRequestId ? await getRequest(tx, input.relatedRequestId) : null;
  if (related && related.projectId !== project.id)
    throw invalid("Related requests must belong to the same project.", { relatedRequestId: "Choose a request from this project" });
  const number = await nextNumber(tx, "changeRequests");
  const id = formatChangeId(number.value);
  const now = Timestamp.now();

  const base = {
    number: number.value,
    projectId: project.id,
    projectName: project.name,
    title: input.title,
    description: input.description,
    affectedPage: input.affectedPage,
    affectedPageKey: pageKey(input.affectedPage),
    source: input.source,
    requesterName: input.requesterName,
    requesterEmail: input.requesterEmail.toLowerCase(),
    requesterDepartment: input.requesterDepartment,
    requestDate: dateOnly(input.requestDate),
    priority: input.priority,
    status: (assignees.length ? "ASSIGNED" : "NEW") as RequestStatus,
    changeType: input.changeType,
    assignees,
    assigneeIds: input.assigneeIds,
    estimatedHours: input.estimatedHours,
    actualHours: 0,
    figmaUrl: input.figmaUrl,
    figmaFrame: input.figmaFrame,
    relatedRequestId: related?.id ?? null,
    changeGroupId: related?.changeGroupId ?? id,
    incomingRequestId: origin?.incomingRequestId ?? null,
    completionNotes: "",
    completedAt: null,
    reopenCount: 0,
    commentCount: 0,
    attachmentCount: 0,
    archived: false,
    requesterUserId,
    submitterId: origin?.submitterId ?? null,
    createdBy: personOf(actor),
    createdAt: now,
    updatedAt: now,
  };
  const record: ChangeRequest = { ...base, id, viewerIds: viewersOf(base, project) };

  const commit = (attachmentCount = 0) => {
    number.commit();
    const { id: _id, ...data } = record;
    // create() fails if the ID exists, so an earlier record can never be overwritten.
    tx.create(requestRef(id), { ...data, attachmentCount });

    const history: HistoryInput[] = [
      { action: "REQUEST_CREATED", newValue: record.title, description: `Source: ${SOURCE_LABELS[record.source]}` },
    ];
    if (related)
      history.push({ action: "RELATED_LINKED", newValue: related.id, description: `Follow-up to ${related.id}` });
    for (const person of assignees)
      history.push({ action: "DEVELOPER_ASSIGNED", newValue: person.name, description: `${person.name} assigned` });
    addHistory(tx, record, actor, now, history);

    if (related) {
      addHistory(tx, related, actor, now, [
        { action: "FOLLOW_UP_CREATED", newValue: id, description: `Changed again in ${id}` },
      ]);
    }
    notify(tx, input.assigneeIds, actor, now, { type: "ASSIGNED", title: `${id} assigned to you`, body: record.title, link: linkTo(id) });
    notify(tx, [record.submitterId, requesterUserId], actor, now, {
      type: "STATUS",
      title: `Your request is now ${id}`,
      body: record.title,
      link: linkTo(id),
    });
  };
  return { record, commit };
}

export const createChangeRequest = (actor: ServerActor, input: CreateChangeRequestInput): Promise<{ id: string }> =>
  transact(async (tx) => {
    const { record, commit } = await prepareCreate(tx, actor, input);
    commit();
    return { id: record.id };
  });

export async function editChangeRequest(actor: ServerActor, id: string, input: EditChangeRequestInput): Promise<void> {
  await transact(async (tx) => {
    const request = await getRequest(tx, id);
    const project = await getProject(tx, request.projectId);
    if (!canManageRequest(actor, project)) throw forbidden();
    assertNotArchived(request);
    if (isClosed(request.status))
      throw conflict(`${id} is ${STATUS_LABELS[request.status].toLowerCase()} and kept as a record. Create a follow-up change instead.`);

    const requesterEmail = input.requesterEmail.toLowerCase();
    const requesterUserId =
      requesterEmail === request.requesterEmail ? request.requesterUserId : await findUserIdByEmail(tx, requesterEmail);
    const viewerIds = viewersOf({ ...request, requesterUserId }, project);
    const viewersChanged = !sameIds(viewerIds, request.viewerIds);
    const children = viewersChanged ? await readChildRefs(tx, id) : [];

    const requestDate = dateOnly(input.requestDate);
    const history: HistoryInput[] = [];
    const edited = (label: string, before: string, after: string) => {
      if (before !== after)
        history.push({ action: "REQUEST_EDITED", previousValue: before, newValue: after, description: `${label} changed` });
    };
    edited("Title", request.title, input.title);
    if (request.description !== input.description)
      history.push({ action: "DESCRIPTION_MODIFIED", previousValue: request.description, newValue: input.description });
    if (request.priority !== input.priority)
      history.push({ action: "PRIORITY_CHANGED", previousValue: request.priority, newValue: input.priority });
    edited("Affected page", request.affectedPage, input.affectedPage);
    edited("Change type", CHANGE_TYPE_LABELS[request.changeType], CHANGE_TYPE_LABELS[input.changeType]);
    edited("Source", SOURCE_LABELS[request.source], SOURCE_LABELS[input.source]);
    edited("Requester", request.requesterName, input.requesterName);
    edited("Requester email", request.requesterEmail, requesterEmail);
    edited("Department", request.requesterDepartment, input.requesterDepartment);
    edited("Request date", formatDateOnly(request.requestDate), formatDateOnly(requestDate));
    edited("Estimate", formatHours(request.estimatedHours), formatHours(input.estimatedHours));
    edited("Figma link", request.figmaUrl, input.figmaUrl);
    edited("Figma frame", request.figmaFrame, input.figmaFrame);
    if (history.length === 0) return;

    const now = Timestamp.now();
    tx.update(requestRef(id), {
      ...input,
      requesterEmail,
      requesterUserId,
      requestDate,
      affectedPageKey: pageKey(input.affectedPage),
      viewerIds,
      updatedAt: now,
    });
    for (const ref of children) tx.update(ref, { viewerIds });
    addHistory(tx, { ...request, title: input.title, viewerIds }, actor, now, history);
  });
}

export async function updateStatus(actor: ServerActor, id: string, status: RequestStatus, note: string): Promise<void> {
  await transact(async (tx) => {
    const request = await getRequest(tx, id);
    const project = await getProject(tx, request.projectId);
    if (!canUpdateStatus(actor, request, project)) throw forbidden();
    assertNotArchived(request);
    const allowed = nextStatuses(request.status, {
      developerOnly: !canManageRequest(actor, project),
      hasAssignees: request.assigneeIds.length > 0,
    });
    if (!allowed.includes(status))
      throw conflict(`${id} can't move from ${STATUS_LABELS[request.status].toLowerCase()} to ${STATUS_LABELS[status].toLowerCase()}.`);

    const now = Timestamp.now();
    tx.update(requestRef(id), {
      status,
      updatedAt: now,
      ...(status === "COMPLETED" && { completedAt: now, completionNotes: note }),
      // The earlier completion stays in the audit history.
      ...(status === "REOPENED" && { completedAt: null, completionNotes: "", reopenCount: FieldValue.increment(1) }),
    });
    addHistory(tx, request, actor, now, [
      {
        action: status === "COMPLETED" ? "REQUEST_COMPLETED" : status === "REOPENED" ? "REQUEST_REOPENED" : "STATUS_CHANGED",
        previousValue: request.status,
        newValue: status,
        description: note || `Status changed to ${STATUS_LABELS[status].toLowerCase()}`,
      },
    ]);
    notify(tx, [request.createdBy.id, request.submitterId, request.requesterUserId, ...request.assigneeIds], actor, now, {
      type: "STATUS",
      title: `${id} is ${STATUS_LABELS[status].toLowerCase()}`,
      body: request.title,
      link: linkTo(id),
    });
  });
}

export async function assignDevelopers(actor: ServerActor, id: string, assigneeIds: string[]): Promise<void> {
  await transact(async (tx) => {
    const request = await getRequest(tx, id);
    const project = await getProject(tx, request.projectId);
    if (!canManageRequest(actor, project)) throw forbidden();
    assertNotArchived(request);
    if (isClosed(request.status)) throw conflict(`${id} is ${STATUS_LABELS[request.status].toLowerCase()}. Reopen it before reassigning.`);
    if (sameIds(assigneeIds, request.assigneeIds)) return;

    const assignees = await resolvePeople(tx, assigneeIds, { field: "assigneeIds", keep: request.assignees });
    const children = await readChildRefs(tx, id);
    const viewerIds = viewersOf({ ...request, assigneeIds }, project);
    const without = (list: PersonRef[], other: PersonRef[]) => list.filter((p) => !other.some((o) => o.id === p.id));
    const added = without(assignees, request.assignees);
    const removed = without(request.assignees, assignees);

    let status: RequestStatus = request.status;
    if (assignees.length && (status === "NEW" || status === "UNDER_REVIEW")) status = "ASSIGNED";
    if (!assignees.length && status === "ASSIGNED") status = "UNDER_REVIEW";

    const history: HistoryInput[] = [
      ...added.map((p): HistoryInput => ({ action: "DEVELOPER_ASSIGNED", newValue: p.name, description: `${p.name} assigned` })),
      ...removed.map((p): HistoryInput => ({ action: "DEVELOPER_REMOVED", previousValue: p.name, description: `${p.name} removed` })),
    ];
    if (status !== request.status)
      history.push({
        action: "STATUS_CHANGED",
        previousValue: request.status,
        newValue: status,
        description: `Status changed to ${STATUS_LABELS[status].toLowerCase()}`,
      });

    const now = Timestamp.now();
    tx.update(requestRef(id), { assignees, assigneeIds, viewerIds, status, updatedAt: now });
    for (const ref of children) tx.update(ref, { viewerIds });
    addHistory(tx, { ...request, viewerIds }, actor, now, history);
    notify(tx, added.map((p) => p.id), actor, now, {
      type: "ASSIGNED",
      title: `${id} assigned to you`,
      body: request.title,
      link: linkTo(id),
    });
  });
}

/**
 * Links a request to an earlier one, or unlinks it with null. The request and
 * everything that followed from it move to the new chain together.
 */
export async function setRelatedRequest(actor: ServerActor, id: string, relatedId: string | null): Promise<void> {
  await transact(async (tx) => {
    const request = await getRequest(tx, id);
    const project = await getProject(tx, request.projectId);
    if (!canManageRequest(actor, project)) throw forbidden();
    assertNotArchived(request);
    if (relatedId === request.relatedRequestId) return;

    const related = relatedId ? await getRequest(tx, relatedId) : null;
    if (related) {
      if (related.projectId !== request.projectId) throw invalid("Related requests must belong to the same project.");
      // Links always point to an older record, so a chain can never loop.
      if (related.number >= request.number) throw invalid(`Choose a request recorded before ${id}.`);
    }
    const previous = request.relatedRequestId ? await getRequest(tx, request.relatedRequestId) : null;

    const group = await tx.get(db().collection("changeRequests").where("changeGroupId", "==", request.changeGroupId));
    const moving = new Set([id]);
    const members = group.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() as Omit<ChangeRequest, "id">) }))
      .sort((a, b) => a.number - b.number);
    for (const member of members) if (member.relatedRequestId && moving.has(member.relatedRequestId)) moving.add(member.id);

    const changeGroupId = related?.changeGroupId ?? id;
    const now = Timestamp.now();
    for (const memberId of moving)
      tx.update(requestRef(memberId), {
        changeGroupId,
        updatedAt: now,
        ...(memberId === id && { relatedRequestId: relatedId }),
      });

    if (related) {
      addHistory(tx, request, actor, now, [
        {
          action: "RELATED_LINKED",
          previousValue: request.relatedRequestId,
          newValue: related.id,
          description: `Linked to ${related.id}`,
        },
      ]);
      addHistory(tx, related, actor, now, [{ action: "RELATED_LINKED", newValue: id, description: `${id} linked as a later change` }]);
    } else {
      addHistory(tx, request, actor, now, [
        { action: "RELATED_UNLINKED", previousValue: request.relatedRequestId, description: `Unlinked from ${request.relatedRequestId}` },
      ]);
    }
    if (previous)
      addHistory(tx, previous, actor, now, [{ action: "RELATED_UNLINKED", previousValue: id, description: `${id} no longer linked here` }]);
  });
}

/** Archiving hides a request from daily views. Nothing is ever deleted. */
export async function setRequestArchived(actor: ServerActor, id: string, archived: boolean): Promise<void> {
  await transact(async (tx) => {
    const request = await getRequest(tx, id);
    const project = await getProject(tx, request.projectId);
    if (!canManageRequest(actor, project)) throw forbidden();
    if (request.archived === archived) return;
    const now = Timestamp.now();
    tx.update(requestRef(id), { archived, updatedAt: now });
    addHistory(tx, request, actor, now, [{ action: archived ? "REQUEST_ARCHIVED" : "REQUEST_RESTORED" }]);
  });
}

export async function addComment(actor: ServerActor, id: string, body: string): Promise<{ id: string }> {
  return transact(async (tx) => {
    const request = await getRequest(tx, id);
    if (!canContribute(actor, request)) throw forbidden();
    assertNotArchived(request);
    const now = Timestamp.now();
    const ref = db().collection("comments").doc();
    tx.create(ref, { changeRequestId: id, body, author: personOf(actor), createdAt: now, viewerIds: request.viewerIds });
    tx.update(requestRef(id), { commentCount: FieldValue.increment(1), updatedAt: now });
    addHistory(tx, request, actor, now, [{ action: "COMMENT_ADDED", newValue: body.slice(0, 200) }]);
    notify(tx, [request.createdBy.id, request.submitterId, request.requesterUserId, ...request.assigneeIds], actor, now, {
      type: "COMMENT",
      title: `${actor.name} commented on ${id}`,
      body: body.slice(0, 140),
      link: linkTo(id),
    });
    return { id: ref.id };
  });
}
