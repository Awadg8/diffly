import type { Role } from "./constants";
import type { ChangeRequest, IncomingRequest, Project, WorkLog } from "./types";

/**
 * One permission module for both sides: the UI uses it to decide what to show and
 * the server uses it to decide what to allow. firestore.rules enforces reads.
 */
export interface Actor {
  id: string;
  role: Role;
}

type RequestAccess = Pick<ChangeRequest, "viewerIds" | "assigneeIds">;
type ProjectAccess = Pick<Project, "owner" | "memberIds">;

export const canReadEverything = (a: Actor) => a.role === "ADMIN" || a.role === "MANAGEMENT";
export const canManageUsers = (a: Actor) => a.role === "ADMIN";
export const canConfigure = (a: Actor) => a.role === "ADMIN";
export const canViewReports = (a: Actor) => a.role !== "REQUESTER" && a.role !== "DEVELOPER";
export const canViewTeam = (a: Actor) => a.role !== "REQUESTER";
export const canViewWorkLogs = (a: Actor) => a.role !== "REQUESTER";

export const canCreateProject = (a: Actor) => a.role === "ADMIN" || a.role === "PROJECT_MANAGER";
export const canManageProject = (a: Actor, project: ProjectAccess) =>
  a.role === "ADMIN" || (a.role === "PROJECT_MANAGER" && project.memberIds.includes(a.id));

export const canCreateRequests = (a: Actor) => a.role === "ADMIN" || a.role === "PROJECT_MANAGER";
export const canViewRequest = (a: Actor, request: RequestAccess) =>
  canReadEverything(a) || request.viewerIds.includes(a.id);

/** Content edits, assignment, linking and archiving. Needs the parent project. */
export const canManageRequest = (a: Actor, project: ProjectAccess | null | undefined) =>
  a.role === "ADMIN" || (!!project && canManageProject(a, project));

export const isAssignedDeveloper = (a: Actor, request: RequestAccess) =>
  a.role === "DEVELOPER" && request.assigneeIds.includes(a.id);

export const canUpdateStatus = (a: Actor, request: RequestAccess, project: ProjectAccess | null | undefined) =>
  canManageRequest(a, project) || isAssignedDeveloper(a, request);

/** Comments and files: anyone who can see the request, except read-only management. */
export const canContribute = (a: Actor, request: RequestAccess) =>
  a.role !== "MANAGEMENT" && canViewRequest(a, request);

export const canLogWork = (a: Actor, request: RequestAccess, project: ProjectAccess | null | undefined) =>
  canManageRequest(a, project) || isAssignedDeveloper(a, request);

export const canEditWorkLog = (a: Actor, log: Pick<WorkLog, "developer">) =>
  a.role === "ADMIN" || ((a.role === "DEVELOPER" || a.role === "PROJECT_MANAGER") && log.developer.id === a.id);

export const canSubmitIncoming = (a: Actor) => a.role !== "MANAGEMENT";
export const canReviewIncoming = (a: Actor) => a.role === "ADMIN" || a.role === "PROJECT_MANAGER";
export const canViewIncoming = (a: Actor, incoming: Pick<IncomingRequest, "viewerIds">) =>
  canReviewIncoming(a) || a.role === "MANAGEMENT" || incoming.viewerIds.includes(a.id);
/** Submitters may add information until the request has been reviewed. */
export const canEditIncoming = (a: Actor, incoming: Pick<IncomingRequest, "submittedBy" | "status">) =>
  incoming.status === "PENDING" && (canReviewIncoming(a) || incoming.submittedBy.id === a.id);
