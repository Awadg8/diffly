import type { RequestStatus } from "./constants";

/** Finished requests are a permanent record: they can be reopened, not rewritten. */
export const CLOSED_STATUSES: readonly RequestStatus[] = ["COMPLETED", "REJECTED", "CANCELLED"];
export const isClosed = (status: RequestStatus) => CLOSED_STATUSES.includes(status);

/** Statuses that still need someone to act. */
export const OPEN_STATUSES: readonly RequestStatus[] = [
  "NEW",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "REOPENED",
];

const ACTIVE_TARGETS: readonly RequestStatus[] = [
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
];

/** What a developer may set on a request assigned to them. */
const DEVELOPER_TARGETS: readonly RequestStatus[] = ["IN_PROGRESS", "ON_HOLD", "COMPLETED"];

export function nextStatuses(
  current: RequestStatus,
  options: { developerOnly: boolean; hasAssignees: boolean },
): RequestStatus[] {
  if (isClosed(current)) {
    // Reopening means the finished work was wrong or incomplete. New asks are follow-ups.
    if (options.developerOnly && current !== "COMPLETED") return [];
    return ["REOPENED"];
  }
  return (options.developerOnly ? DEVELOPER_TARGETS : ACTIVE_TARGETS).filter(
    (status) => status !== current && (status !== "ASSIGNED" || options.hasAssignees),
  );
}
