import { describe, expect, it } from "vitest";
import {
  countBy,
  developerWorkload,
  filterReport,
  likelyPredecessors,
  monthlyTrend,
  pageStats,
  repeatedGroups,
  repeatHours,
} from "@/lib/domain/analytics";
import { toCsv } from "@/lib/domain/csv";
import { pageKey, roundHours } from "@/lib/domain/format";
import { projectSchema, workLogSchema } from "@/lib/domain/schemas";
import type { ChangeRequest, Timestamp, WorkLog } from "@/lib/domain/types";
import { nextStatuses } from "@/lib/domain/workflow";
import { htmlToText, parseMessage } from "@/lib/server/gmail/parse";

const at = (iso: string): Timestamp => {
  const date = new Date(iso);
  return { seconds: date.getTime() / 1000, nanoseconds: 0, toDate: () => date, toMillis: () => date.getTime() };
};
const request = (number: number, overrides: Partial<ChangeRequest> = {}) =>
  ({
    id: `CR-000${number}`,
    number,
    projectId: "PRJ-001",
    projectName: "Corporate Website",
    affectedPage: "Home",
    affectedPageKey: "home",
    relatedRequestId: null,
    changeGroupId: `CR-000${number}`,
    actualHours: 0,
    status: "NEW",
    assignees: [],
    requestDate: at("2026-03-02T00:00:00Z"),
    completedAt: null,
    ...overrides,
  }) as ChangeRequest;

const first = request(1, { actualHours: 3, status: "COMPLETED", completedAt: at("2026-03-10T10:00:00Z") });
const second = request(2, { actualHours: 2, relatedRequestId: "CR-0001", changeGroupId: "CR-0001", status: "IN_PROGRESS" });
const other = request(3, { affectedPage: "Contact", affectedPageKey: "contact", requestDate: at("2026-04-01T00:00:00Z") });
const all = [other, second, first];

describe("report filters", () => {
  const none = { from: "", to: "", project: "", developer: "", department: "" };
  const lena = { id: "lena", name: "Lena" };
  const requests = [
    request(1, { assigneeIds: ["lena"], requesterDepartment: "Sales", status: "COMPLETED", completedAt: at("2026-04-02T09:00:00Z") }),
    request(2, { assigneeIds: [], requesterDepartment: "HR", requestDate: at("2026-04-10T00:00:00Z") }),
  ];
  const logs = [
    { changeRequestId: "CR-0001", developer: lena, hours: 3, workDate: at("2026-03-31T00:00:00Z") },
    { changeRequestId: "CR-0001", developer: lena, hours: 2, workDate: at("2026-04-01T00:00:00Z") },
  ] as WorkLog[];
  const summary = (filters: Partial<typeof none>) => {
    const report = filterReport(requests, logs, { ...none, ...filters });
    return [report.requests.map((r) => r.number), report.completed.map((r) => r.number), report.logs.map((l) => l.hours)];
  };

  it("dates requests, completions and hours separately", () => {
    expect(summary({})).toEqual([[1, 2], [1], [3, 2]]);
    expect(summary({ from: "2026-04-01", to: "2026-04-30" })).toEqual([[2], [1], [2]]);
    expect(summary({ to: "2026-03-31" })).toEqual([[1], [], [3]]);
  });

  it("filters by developer, department and project", () => {
    expect(summary({ developer: "lena" })).toEqual([[1], [1], [3, 2]]);
    expect(summary({ department: "HR" })).toEqual([[2], [], []]);
    expect(summary({ project: "PRJ-009" })).toEqual([[], [], []]);
  });
});

describe("repeat tracking", () => {
  it("groups a chain, oldest first, and separates the cost of repeating", () => {
    const groups = repeatedGroups(all);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: "CR-0001", repeatCount: 1, totalHours: 5, repeatHours: 2 });
    expect(groups[0]!.requests.map((r) => r.id)).toEqual(["CR-0001", "CR-0002"]);
  });

  it("counts changes per page within a project", () => {
    const elsewhere = request(4, { projectId: "PRJ-002" });
    expect(pageStats([...all, elsewhere]).map((p) => [p.projectId, p.page, p.count, p.repeats, p.hours])).toEqual([
      ["PRJ-001", "Home", 2, 1, 5],
      ["PRJ-001", "Contact", 1, 0, 0],
      ["PRJ-002", "Home", 1, 0, 0],
    ]);
  });

  it("suggests earlier requests for the same page, newest first", () => {
    expect(likelyPredecessors(all, "PRJ-001", "home").map((r) => r.id)).toEqual(["CR-0002", "CR-0001"]);
    expect(likelyPredecessors(all, "PRJ-001", "home", 2).map((r) => r.id)).toEqual(["CR-0001"]);
    expect(likelyPredecessors(all, "PRJ-001", "")).toEqual([]);
  });

  it("attributes logged hours to developers and to repeats", () => {
    const dev = { id: "d1", name: "Asha" };
    const logs = [
      { changeRequestId: "CR-0001", developer: dev, hours: 3 },
      { changeRequestId: "CR-0002", developer: dev, hours: 2 },
    ] as WorkLog[];
    expect(repeatHours(all, logs)).toBe(2);
    expect(developerWorkload([{ ...second, assignees: [dev] }, { ...first, assignees: [dev] }], logs)).toEqual([
      { ...dev, open: 1, total: 2, hours: 5, repeatHours: 2 },
    ]);
  });
});

describe("trends and counts", () => {
  it("fills empty months and counts requests by date", () => {
    const points = monthlyTrend(all, 3, new Date("2026-04-15T00:00:00Z"));
    expect(points.map((p) => [p.month, p.created, p.completed])).toEqual([
      ["2026-02", 0, 0],
      ["2026-03", 2, 1],
      ["2026-04", 1, 0],
    ]);
  });
  it("spans a year boundary", () => {
    expect(monthlyTrend([], 3, new Date("2026-01-31T00:00:00Z")).map((p) => p.month)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });
  it("orders buckets by size, then name", () => {
    expect(countBy(["b", "a", "c", "c"], (x) => x).map((b) => b.key)).toEqual(["c", "a", "b"]);
  });
});

describe("workflow", () => {
  it("only reopens finished requests", () => {
    expect(nextStatuses("COMPLETED", { developerOnly: false, hasAssignees: true })).toEqual(["REOPENED"]);
    expect(nextStatuses("REJECTED", { developerOnly: true, hasAssignees: true })).toEqual([]);
  });
  it("limits developers, and needs someone assigned before Assigned", () => {
    expect(nextStatuses("ASSIGNED", { developerOnly: true, hasAssignees: true })).toEqual(["IN_PROGRESS", "ON_HOLD", "COMPLETED"]);
    expect(nextStatuses("NEW", { developerOnly: false, hasAssignees: false })).not.toContain("ASSIGNED");
  });
});

describe("text and validation", () => {
  it("treats page name variants as one page", () => {
    expect(new Set(["Home Page", " home page ", "/home-page/"].map(pageKey)).size).toBe(1);
  });
  it("neutralises spreadsheet formulas in exports", () => {
    expect(toCsv(["A", "B"], [["=SUM(A1)", 'say "hi", ok'], ["-1+2", -1]])).toBe('A,B\r\n\'=SUM(A1),"say ""hi"", ok"\r\n\'-1+2,-1');
  });
  it("rounds away float residue", () => expect(roundHours(0.1 + 0.2)).toBe(0.3));
  it("accepts quarter hours up to a full day", () => {
    const log = { changeRequestId: "CR-0001", workDate: "2026-03-02", description: "x", category: "TESTING" };
    const ok = (hours: number) => workLogSchema.safeParse({ ...log, hours }).success;
    expect([0.25, 7.75, 24].every(ok)).toBe(true);
    expect([0, 0.3, 24.25, -1, Number.NaN].some(ok)).toBe(false);
  });
  it("rejects impossible dates and look-alike Figma hosts", () => {
    const base = { name: "A", description: "", websiteUrl: "", figmaUrl: "", client: "B", ownerId: "u", developerIds: [], pages: [], startDate: "", targetDate: "", status: "LIVE" };
    expect(projectSchema.safeParse(base).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, startDate: "2026-02-30" }).success).toBe(false);
    expect(projectSchema.safeParse({ ...base, figmaUrl: "https://figma.com.evil.test/x" }).success).toBe(false);
  });
});

describe("email parsing", () => {
  it("reads HTML-only mail as plain text", () => {
    const html = "<head><style>p{}</style></head><p>Change the <b>banner</b></p><script>alert(1)</script><p>Terms &amp; dates</p>";
    expect(htmlToText(html)).toBe("Change the banner\nTerms & dates");
    const parsed = parseMessage({
      id: "1",
      threadId: "1",
      internalDate: "0",
      payload: { mimeType: "text/html", headers: [{ name: "From", value: "a@b.co" }], body: { data: Buffer.from(html).toString("base64url") } },
    });
    expect(parsed).toMatchObject({ fromEmail: "a@b.co", fromName: "a@b.co", subject: "(no subject)", body: "Change the banner\nTerms & dates" });
  });
});
