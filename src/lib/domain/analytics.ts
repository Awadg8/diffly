import type { RequestStatus } from "./constants";
import { roundHours } from "./format";
import type { ChangeRequest, WorkLog } from "./types";
import { isClosed } from "./workflow";

/** Pure calculations over Firestore documents. Dashboards, reports and tests share them. */

export interface Bucket {
  key: string;
  label: string;
  count: number;
}

type RequestLike = Pick<
  ChangeRequest,
  "id" | "number" | "projectId" | "projectName" | "affectedPage" | "affectedPageKey" | "relatedRequestId" | "changeGroupId" | "actualHours" | "status"
>;

/** Counts by key, largest first. Ties sort by label so the order is stable. */
export function countBy<T>(items: readonly T[], key: (item: T) => string, label: (item: T) => string = key): Bucket[] {
  const buckets = new Map<string, Bucket>();
  for (const item of items) {
    const k = key(item);
    const bucket = buckets.get(k);
    if (bucket) bucket.count += 1;
    else buckets.set(k, { key: k, label: label(item), count: 1 });
  }
  return [...buckets.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export const countStatus = (requests: readonly Pick<ChangeRequest, "status">[], ...statuses: RequestStatus[]) =>
  requests.filter((r) => statuses.includes(r.status)).length;

export const sumHours = (items: readonly { hours: number }[]) => roundHours(items.reduce((sum, i) => sum + i.hours, 0));

/** A repeat is a request linked to an earlier one. */
export const isRepeat = (request: Pick<ChangeRequest, "relatedRequestId">) => request.relatedRequestId !== null;

/** Every request in the same chain, oldest first. */
export const requestsInGroup = <T extends RequestLike>(requests: readonly T[], groupId: string): T[] =>
  requests.filter((r) => r.changeGroupId === groupId).sort((a, b) => a.number - b.number);

export interface ChangeGroup<T extends RequestLike = RequestLike> {
  id: string;
  requests: T[];
  first: T;
  latest: T;
  /** Changes after the first one. */
  repeatCount: number;
  totalHours: number;
  /** Hours spent after the first change. This is the added cost of repeating it. */
  repeatHours: number;
}

/** Chains with at least one repeat, most repeated first. */
export function repeatedGroups<T extends RequestLike>(requests: readonly T[]): ChangeGroup<T>[] {
  const byGroup = new Map<string, T[]>();
  for (const request of requests) {
    const list = byGroup.get(request.changeGroupId);
    if (list) list.push(request);
    else byGroup.set(request.changeGroupId, [request]);
  }
  return [...byGroup.entries()]
    .map(([id, list]) => summariseGroup(id, list))
    .filter((group) => group.repeatCount > 0)
    .sort((a, b) => b.repeatCount - a.repeatCount || b.totalHours - a.totalHours);
}

export function summariseGroup<T extends RequestLike>(id: string, list: readonly T[]): ChangeGroup<T> {
  const requests = [...list].sort((a, b) => a.number - b.number);
  return {
    id,
    requests,
    first: requests[0]!,
    latest: requests[requests.length - 1]!,
    repeatCount: requests.filter(isRepeat).length,
    totalHours: roundHours(requests.reduce((sum, r) => sum + r.actualHours, 0)),
    repeatHours: roundHours(requests.filter(isRepeat).reduce((sum, r) => sum + r.actualHours, 0)),
  };
}

export interface PageStat {
  key: string;
  page: string;
  projectId: string;
  projectName: string;
  count: number;
  repeats: number;
  hours: number;
}

/** Change counts per website page, scoped to its project. */
export function pageStats(requests: readonly RequestLike[]): PageStat[] {
  const stats = new Map<string, PageStat>();
  for (const r of requests) {
    const key = `${r.projectId}::${r.affectedPageKey}`;
    const stat = stats.get(key) ?? {
      key,
      page: r.affectedPage,
      projectId: r.projectId,
      projectName: r.projectName,
      count: 0,
      repeats: 0,
      hours: 0,
    };
    stat.count += 1;
    stat.hours = roundHours(stat.hours + r.actualHours);
    if (isRepeat(r)) stat.repeats += 1;
    stats.set(key, stat);
  }
  return [...stats.values()].sort((a, b) => b.count - a.count || b.hours - a.hours || a.page.localeCompare(b.page));
}

export interface MonthPoint {
  /** YYYY-MM */
  month: string;
  label: string;
  created: number;
  completed: number;
}

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/** Consecutive months with no gaps, ending at `end`. */
export function monthlyTrend(
  requests: readonly Pick<ChangeRequest, "requestDate" | "completedAt">[],
  months: number,
  end = new Date(),
): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let offset = months - 1; offset >= 0; offset--) {
    const date = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - offset, 1));
    points.push({ month: monthOf(date), label: monthLabel.format(date), created: 0, completed: 0 });
  }
  const byMonth = new Map(points.map((p) => [p.month, p]));
  for (const r of requests) {
    const created = byMonth.get(monthOf(r.requestDate.toDate()));
    if (created) created.created += 1;
    const completed = r.completedAt && byMonth.get(monthOf(r.completedAt.toDate()));
    if (completed) completed.completed += 1;
  }
  return points;
}

export interface DeveloperStat {
  id: string;
  name: string;
  open: number;
  total: number;
  hours: number;
  repeatHours: number;
}

export function developerWorkload(
  requests: readonly Pick<ChangeRequest, "id" | "assignees" | "status" | "relatedRequestId">[],
  logs: readonly Pick<WorkLog, "changeRequestId" | "developer" | "hours">[],
): DeveloperStat[] {
  const stats = new Map<string, DeveloperStat>();
  const statFor = (person: { id: string; name: string }) => {
    let stat = stats.get(person.id);
    if (!stat) {
      stat = { ...person, open: 0, total: 0, hours: 0, repeatHours: 0 };
      stats.set(person.id, stat);
    }
    return stat;
  };
  const repeats = new Set(requests.filter(isRepeat).map((r) => r.id));
  for (const request of requests) {
    for (const assignee of request.assignees) {
      const stat = statFor(assignee);
      stat.total += 1;
      if (!isClosed(request.status)) stat.open += 1;
    }
  }
  for (const log of logs) {
    const stat = statFor(log.developer);
    stat.hours = roundHours(stat.hours + log.hours);
    if (repeats.has(log.changeRequestId)) stat.repeatHours = roundHours(stat.repeatHours + log.hours);
  }
  return [...stats.values()].sort((a, b) => b.open - a.open || b.hours - a.hours || a.name.localeCompare(b.name));
}

/** Hours logged on requests that repeat an earlier change. */
export function repeatHours(
  requests: readonly Pick<ChangeRequest, "id" | "relatedRequestId">[],
  logs: readonly Pick<WorkLog, "changeRequestId" | "hours">[],
): number {
  const repeats = new Set(requests.filter(isRepeat).map((r) => r.id));
  return sumHours(logs.filter((log) => repeats.has(log.changeRequestId)));
}

/** Earlier requests on the same page: what a new request might be repeating. */
export function likelyPredecessors<T extends RequestLike>(
  requests: readonly T[],
  projectId: string,
  affectedPageKey: string,
  before = Number.POSITIVE_INFINITY,
): T[] {
  if (!projectId || !affectedPageKey) return [];
  return requests
    .filter((r) => r.projectId === projectId && r.affectedPageKey === affectedPageKey && r.number < before)
    .sort((a, b) => b.number - a.number);
}

export interface ReportFilters {
  /** Inclusive calendar dates as YYYY-MM-DD, or "" for no limit. */
  from: string;
  to: string;
  project: string;
  developer: string;
  department: string;
}

const inRange = (date: Date, { from, to }: ReportFilters) => {
  const day = date.toISOString().slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
};

/**
 * Requests are placed in time by request date, completions by completion date and
 * hours by work date. An old request finished in the period still counts as completed
 * in it, and contributes the hours spent on it then.
 */
export function filterReport<R extends ChangeRequest, L extends WorkLog>(requests: readonly R[], logs: readonly L[], filters: ReportFilters) {
  const matching = requests.filter(
    (r) => (!filters.project || r.projectId === filters.project) && (!filters.department || r.requesterDepartment === filters.department),
  );
  const eligible = new Set(matching.map((r) => r.id));
  const assigned = matching.filter((r) => !filters.developer || r.assigneeIds.includes(filters.developer));
  return {
    requests: assigned.filter((r) => inRange(r.requestDate.toDate(), filters)),
    completed: assigned.filter((r) => r.status === "COMPLETED" && r.completedAt && inRange(r.completedAt.toDate(), filters)),
    logs: logs.filter(
      (l) =>
        eligible.has(l.changeRequestId) && inRange(l.workDate.toDate(), filters) && (!filters.developer || l.developer.id === filters.developer),
    ),
  };
}
