import "server-only";
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { formatProjectId } from "@/lib/domain/format";
import { canCreateProject, canManageProject } from "@/lib/domain/permissions";
import type { ProjectInput } from "@/lib/domain/schemas";
import type { Project } from "@/lib/domain/types";
import { forbidden, invalid } from "../errors";
import { db, transact } from "../firebase-admin";
import {
  getProject,
  getRequest,
  nextNumber,
  optionalDateOnly,
  personOf,
  readChildRefs,
  resolvePeople,
  sameIds,
  unique,
  viewersOf,
  type ServerActor,
} from "../store";

async function projectFields(tx: Transaction, input: ProjectInput, current?: Project) {
  const [owner] = await resolvePeople(tx, [input.ownerId], {
    field: "ownerId",
    roles: ["ADMIN", "PROJECT_MANAGER"],
    keep: current && [current.owner],
  });
  const developers = await resolvePeople(tx, input.developerIds, { field: "developerIds", keep: current?.developers });
  const pages = new Map(input.pages.map((page) => [page.toLowerCase(), page]));
  return {
    name: input.name,
    description: input.description,
    websiteUrl: input.websiteUrl,
    figmaUrl: input.figmaUrl,
    client: input.client,
    owner: owner!,
    developers,
    memberIds: unique([owner!.id, ...input.developerIds]),
    pages: [...pages.values()],
    startDate: optionalDateOnly(input.startDate),
    targetDate: optionalDateOnly(input.targetDate),
    status: input.status,
  };
}

export async function createProject(actor: ServerActor, input: ProjectInput): Promise<{ id: string }> {
  if (!canCreateProject(actor)) throw forbidden();
  return transact(async (tx) => {
    const fields = await projectFields(tx, input);
    if (!canManageProject(actor, fields))
      throw invalid("Add yourself as the owner or a team member, or you won't be able to manage this project.");
    const number = await nextNumber(tx, "projects");
    const id = formatProjectId(number.value);
    const now = Timestamp.now();
    number.commit();
    tx.create(db().doc(`projects/${id}`), {
      ...fields,
      number: number.value,
      archived: false,
      createdBy: personOf(actor),
      createdAt: now,
      updatedAt: now,
    });
    return { id };
  });
}

export async function updateProject(actor: ServerActor, id: string, input: ProjectInput): Promise<void> {
  const needsSync = await transact(async (tx) => {
    const project = await getProject(tx, id);
    if (!canManageProject(actor, project)) throw forbidden();
    const fields = await projectFields(tx, input, project);
    tx.update(db().doc(`projects/${id}`), { ...fields, updatedAt: Timestamp.now() });
    return project.name !== fields.name || !sameIds(project.memberIds, fields.memberIds);
  });
  if (needsSync) await syncProjectRequests(id);
}

export async function setProjectArchived(actor: ServerActor, id: string, archived: boolean): Promise<void> {
  await transact(async (tx) => {
    const project = await getProject(tx, id);
    if (!canManageProject(actor, project)) throw forbidden();
    tx.update(db().doc(`projects/${id}`), { archived, updatedAt: Timestamp.now() });
  });
}

/** Carries a new project name and team to its requests. Safe to run again. */
async function syncProjectRequests(projectId: string): Promise<void> {
  const requests = await db().collection("changeRequests").where("projectId", "==", projectId).select().get();
  const ids = requests.docs.map((doc) => doc.id);
  for (let i = 0; i < ids.length; i += 10) {
    await Promise.all(ids.slice(i, i + 10).map((requestId) => syncRequest(requestId)));
  }
}

const syncRequest = (requestId: string) =>
  transact(async (tx) => {
    const request = await getRequest(tx, requestId);
    const project = await getProject(tx, request.projectId);
    const children = await readChildRefs(tx, requestId);
    const access = { viewerIds: viewersOf(request, project) };
    tx.update(db().doc(`changeRequests/${requestId}`), { ...access, projectName: project.name });
    for (const ref of children)
      tx.update(ref, ref.parent.id === "workLogs" ? { ...access, projectName: project.name } : access);
  });
