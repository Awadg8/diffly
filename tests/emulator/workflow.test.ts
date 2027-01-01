import { beforeAll, describe, expect, it } from "vitest";
import * as projectRoute from "@/app/api/projects/route";
import * as projectItem from "@/app/api/projects/[id]/route";
import * as requestsRoute from "@/app/api/change-requests/route";
import * as requestItem from "@/app/api/change-requests/[id]/route";
import * as statusRoute from "@/app/api/change-requests/[id]/status/route";
import * as assigneesRoute from "@/app/api/change-requests/[id]/assignees/route";
import * as relatedRoute from "@/app/api/change-requests/[id]/related/route";
import * as archiveRoute from "@/app/api/change-requests/[id]/archive/route";
import * as commentsRoute from "@/app/api/change-requests/[id]/comments/route";
import * as workLogsRoute from "@/app/api/work-logs/route";
import * as workLogItem from "@/app/api/work-logs/[id]/route";
import { requestsInGroup, summariseGroup } from "@/lib/domain/analytics";
import type { ChangeRequest } from "@/lib/domain/types";
import { db } from "@/lib/server/firebase-admin";
import { call, makeUser, projectInput, readHistory, readRequest, requestInput, type TestUser } from "./helpers";

let admin: TestUser, manager: TestUser, otherManager: TestUser, dev: TestUser, otherDev: TestUser, requester: TestUser, management: TestUser;
let projectId: string;

const create = async (user: TestUser, overrides = {}) => {
  const result = await call(requestsRoute.POST, user, { body: requestInput(projectId, overrides) });
  expect(result.json.error).toBeUndefined();
  return result.json.id!;
};
const setStatus = (user: TestUser, id: string, status: string, note = "") =>
  call(statusRoute.POST, user, { params: { id }, body: { status, note } });
const logWork = (user: TestUser, changeRequestId: string, hours: number) =>
  call(workLogsRoute.POST, user, {
    body: { changeRequestId, hours, workDate: "2026-03-03", description: "Banner work", category: "DEVELOPMENT" },
  });

beforeAll(async () => {
  [admin, manager, otherManager, dev, otherDev, requester, management] = await Promise.all([
    makeUser("ADMIN"),
    makeUser("PROJECT_MANAGER"),
    makeUser("PROJECT_MANAGER"),
    makeUser("DEVELOPER"),
    makeUser("DEVELOPER"),
    makeUser("REQUESTER"),
    makeUser("MANAGEMENT"),
  ]);
  const project = await call(projectRoute.POST, manager, { body: projectInput(manager.id, [dev.id]) });
  expect(project.status).toBe(200);
  projectId = project.json.id!;
});

describe("projects", () => {
  it("creates a project with a readable ID and its team", async () => {
    expect(projectId).toMatch(/^PRJ-\d{3,}$/);
    const project = (await db().doc(`projects/${projectId}`).get()).data()!;
    expect(project.memberIds.sort()).toEqual([manager.id, dev.id].sort());
    expect(project.startDate.toDate().toISOString()).toBe("2026-01-05T00:00:00.000Z");
  });

  it("rejects bad links and reversed dates", async () => {
    const badUrl = await call(projectRoute.POST, manager, { body: projectInput(manager.id, [], { websiteUrl: "javascript:alert(1)" }) });
    expect(badUrl.status).toBe(400);
    expect(badUrl.json.fields).toHaveProperty("websiteUrl");
    const dates = await call(projectRoute.POST, manager, { body: projectInput(manager.id, [], { startDate: "2026-05-01", targetDate: "2026-04-01" }) });
    expect(dates.json.fields).toHaveProperty("targetDate");
  });

  it("only lets managers create projects and manage their own", async () => {
    expect((await call(projectRoute.POST, dev, { body: projectInput(manager.id) })).status).toBe(403);
    expect((await call(projectItem.PATCH, otherManager, { params: { id: projectId }, body: projectInput(otherManager.id) })).status).toBe(403);
  });

  it("carries a renamed project and new team to its requests and their history", async () => {
    const own = (await call(projectRoute.POST, manager, { body: projectInput(manager.id) })).json.id!;
    const id = (await call(requestsRoute.POST, manager, { body: requestInput(own) })).json.id!;
    expect((await readRequest(id)).viewerIds).not.toContain(otherDev.id);
    await call(projectItem.PATCH, manager, { params: { id: own }, body: projectInput(manager.id, [otherDev.id], { name: "Renamed" }) });
    expect(await readRequest(id)).toMatchObject({ projectName: "Renamed", viewerIds: expect.arrayContaining([otherDev.id]) });
    expect((await readHistory(id))[0]!.viewerIds).toContain(otherDev.id);
  });
});

describe("change request numbers", () => {
  it("never repeats a number when many are created at once", async () => {
    const ids = await Promise.all(Array.from({ length: 12 }, (_, i) => create(manager, { title: `Parallel ${i}` })));
    expect(new Set(ids).size).toBe(12);
    for (const id of ids) expect(id).toMatch(/^CR-\d{4,}$/);
    const titles = await Promise.all(ids.map(async (id) => (await readRequest(id)).title));
    expect(titles).toEqual(ids.map((_, i) => `Parallel ${i}`));
  });
});

describe("request lifecycle", () => {
  it("assigns, progresses, logs hours and completes, with a full audit trail", async () => {
    const id = await create(manager);
    expect((await readRequest(id)).status).toBe("NEW");

    expect((await call(assigneesRoute.POST, manager, { params: { id }, body: { assigneeIds: [dev.id] } })).status).toBe(200);
    expect(await readRequest(id)).toMatchObject({ status: "ASSIGNED", assigneeIds: [dev.id] });

    expect((await setStatus(dev, id, "IN_PROGRESS")).status).toBe(200);
    expect((await logWork(dev, id, 1.25)).status).toBe(200);
    const second = await logWork(dev, id, 1.75);
    expect((await readRequest(id)).actualHours).toBe(3);

    await call(workLogItem.PATCH, dev, {
      params: { id: second.json.id! },
      body: { hours: 2, workDate: "2026-03-04", description: "Corrected", category: "TESTING" },
    });
    expect((await readRequest(id)).actualHours).toBe(3.25);
    await call(workLogItem.DELETE, dev, { params: { id: second.json.id! } });
    expect((await readRequest(id)).actualHours).toBe(1.25);

    expect((await setStatus(dev, id, "COMPLETED", "Live since noon")).status).toBe(200);
    const done = await readRequest(id);
    expect(done).toMatchObject({ status: "COMPLETED", completionNotes: "Live since noon" });
    expect(done.completedAt).not.toBeNull();

    const history = await readHistory(id);
    expect(history.map((entry) => entry.action)).toEqual([
      "REQUEST_CREATED",
      "DEVELOPER_ASSIGNED",
      "STATUS_CHANGED",
      "STATUS_CHANGED",
      "WORK_LOGGED",
      "WORK_LOGGED",
      "WORK_LOG_EDITED",
      "WORK_LOG_DELETED",
      "REQUEST_COMPLETED",
    ]);
    expect(history.at(-1)).toMatchObject({ previousValue: "IN_PROGRESS", newValue: "COMPLETED", performedBy: { id: dev.id } });
  });

  it("keeps hours correct when logs arrive at the same time", async () => {
    const id = await create(manager, { assigneeIds: [dev.id] });
    const results = await Promise.all(Array.from({ length: 4 }, () => logWork(dev, id, 0.75)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect((await readRequest(id)).actualHours).toBe(3);
  });

  it("records previous and new values for edits", async () => {
    const id = await create(manager);
    const { projectId: _p, assigneeIds: _a, relatedRequestId: _r, ...fields } = requestInput(projectId, {
      title: "New title",
      description: "New description",
      priority: "URGENT",
    });
    expect((await call(requestItem.PATCH, manager, { params: { id }, body: fields })).status).toBe(200);
    const history = await readHistory(id);
    expect(history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "REQUEST_EDITED", previousValue: "Replace homepage banner", newValue: "New title" }),
        expect.objectContaining({ action: "DESCRIPTION_MODIFIED", previousValue: "Use the new campaign image.", newValue: "New description" }),
        expect.objectContaining({ action: "PRIORITY_CHANGED", previousValue: "MEDIUM", newValue: "URGENT" }),
      ]),
    );
  });

  it("does not let a completed request be rewritten, and reopens it with history intact", async () => {
    const id = await create(manager);
    await setStatus(manager, id, "COMPLETED", "Done");
    const { projectId: _p, assigneeIds: _a, relatedRequestId: _r, ...fields } = requestInput(projectId, { title: "Overwrite" });
    expect((await call(requestItem.PATCH, manager, { params: { id }, body: fields })).status).toBe(409);
    expect((await setStatus(manager, id, "IN_PROGRESS")).status).toBe(409);
    expect((await setStatus(manager, id, "REOPENED", "Banner is cropped")).status).toBe(200);
    expect(await readRequest(id)).toMatchObject({ status: "REOPENED", completedAt: null, reopenCount: 1 });
    expect((await readHistory(id)).map((h) => h.action)).toEqual(["REQUEST_CREATED", "REQUEST_COMPLETED", "REQUEST_REOPENED"]);
  });

  it("archives instead of deleting, and blocks changes while archived", async () => {
    const id = await create(manager);
    expect((await call(archiveRoute.POST, dev, { params: { id }, body: { archived: true } })).status).toBe(403);
    expect((await call(archiveRoute.POST, manager, { params: { id }, body: { archived: true } })).status).toBe(200);
    expect((await setStatus(manager, id, "COMPLETED")).status).toBe(409);
    expect(await readRequest(id)).toMatchObject({ archived: true, title: "Replace homepage banner" });
  });
});

describe("repeated changes", () => {
  it("creates a separate linked record and totals hours across the chain", async () => {
    const first = await create(manager, { assigneeIds: [dev.id] });
    await logWork(dev, first, 3);
    await setStatus(dev, first, "COMPLETED", "Shipped");
    const before = await readRequest(first);

    const second = await create(manager, { title: "Replace banner again", relatedRequestId: first, assigneeIds: [dev.id] });
    await logWork(dev, second, 2);
    const third = await create(manager, { title: "Banner, third time", relatedRequestId: second });

    expect(await readRequest(first)).toMatchObject({ title: before.title, status: "COMPLETED", actualHours: 3, description: before.description });
    expect(await readRequest(second)).toMatchObject({ relatedRequestId: first, changeGroupId: first });
    expect(await readRequest(third)).toMatchObject({ relatedRequestId: second, changeGroupId: first });

    const all = (await db().collection("changeRequests").where("changeGroupId", "==", first).get()).docs.map(
      (doc) => ({ ...doc.data(), id: doc.id }) as ChangeRequest,
    );
    const chain = requestsInGroup(all, first);
    expect(chain.map((r) => r.id)).toEqual([first, second, third]);
    expect(summariseGroup(first, chain)).toMatchObject({ repeatCount: 2, totalHours: 5, repeatHours: 2 });
    expect((await readHistory(first)).at(-1)).toMatchObject({ action: "FOLLOW_UP_CREATED", newValue: second });
  });

  it("links and unlinks existing requests, moving later ones with them", async () => {
    const [a, b, c] = [await create(manager), await create(manager), await create(manager)];
    const link = (id: string, relatedRequestId: string | null) =>
      call(relatedRoute.POST, manager, { params: { id }, body: { relatedRequestId } });
    expect((await link(c, b)).status).toBe(200);
    expect((await link(b, a)).status).toBe(200);
    expect((await readRequest(c)).changeGroupId).toBe(a);
    expect((await link(b, null)).status).toBe(200);
    expect(await readRequest(b)).toMatchObject({ changeGroupId: b, relatedRequestId: null });
    expect((await readRequest(c)).changeGroupId).toBe(b);
    // Older cannot follow newer, and nothing can follow itself.
    expect((await link(a, c)).status).toBe(400);
    expect((await link(a, a)).status).toBe(400);
  });

  it("refuses to link requests from different projects", async () => {
    const other = (await call(projectRoute.POST, manager, { body: projectInput(manager.id) })).json.id!;
    const elsewhere = (await call(requestsRoute.POST, manager, { body: requestInput(other) })).json.id!;
    const result = await call(requestsRoute.POST, manager, { body: requestInput(projectId, { relatedRequestId: elsewhere }) });
    expect(result.status).toBe(400);
  });
});

describe("authorization", () => {
  it("rejects missing, forged and deactivated sign-ins", async () => {
    const body = requestInput(projectId);
    expect((await call(requestsRoute.POST, null, { body })).status).toBe(401);
    expect((await call(requestsRoute.POST, { token: "forged.token.value" }, { body })).status).toBe(401);
    const leaver = await makeUser("ADMIN");
    await db().doc(`users/${leaver.id}`).update({ active: false });
    expect((await call(requestsRoute.POST, leaver, { body })).status).toBe(403);
  });

  it("limits each role to its own actions", async () => {
    const body = requestInput(projectId);
    for (const user of [dev, requester, management, otherManager]) expect((await call(requestsRoute.POST, user, { body })).status).toBe(403);

    const id = await create(manager, { assigneeIds: [dev.id] });
    expect((await setStatus(otherDev, id, "IN_PROGRESS")).status).toBe(403);
    expect((await setStatus(management, id, "IN_PROGRESS")).status).toBe(403);
    expect((await setStatus(dev, id, "REJECTED")).status).toBe(409);
    expect((await logWork(otherDev, id, 1)).status).toBe(403);
    expect((await logWork(requester, id, 1)).status).toBe(403);
    expect((await call(assigneesRoute.POST, dev, { params: { id }, body: { assigneeIds: [] } })).status).toBe(403);
    expect((await call(commentsRoute.POST, management, { params: { id }, body: { body: "Hi" } })).status).toBe(403);
    expect((await call(commentsRoute.POST, requester, { params: { id }, body: { body: "Hi" } })).status).toBe(403);
    expect((await call(commentsRoute.POST, dev, { params: { id }, body: { body: "On it" } })).status).toBe(200);
    expect((await call(requestsRoute.POST, admin, { body })).status).toBe(200);
  });

  it("stops one person editing another's work log", async () => {
    const id = await create(manager, { assigneeIds: [dev.id, otherDev.id] });
    const log = await logWork(dev, id, 1);
    expect((await call(workLogItem.DELETE, otherDev, { params: { id: log.json.id! } })).status).toBe(403);
  });

  it("removes access when someone is unassigned", async () => {
    const id = await create(manager, { assigneeIds: [otherDev.id] });
    expect((await readRequest(id)).viewerIds).toContain(otherDev.id);
    await call(assigneesRoute.POST, manager, { params: { id }, body: { assigneeIds: [] } });
    expect((await readRequest(id)).viewerIds).not.toContain(otherDev.id);
    expect((await readHistory(id)).every((entry) => !entry.viewerIds.includes(otherDev.id))).toBe(true);
  });

  it("lets a requester follow requests logged under their email", async () => {
    const id = await create(manager, { requesterEmail: requester.email.toUpperCase() });
    expect((await readRequest(id)).viewerIds).toContain(requester.id);
    expect((await call(commentsRoute.POST, requester, { params: { id }, body: { body: "Extra detail" } })).status).toBe(200);
  });

  it("rejects a requester as an assignee", async () => {
    expect((await call(requestsRoute.POST, manager, { body: requestInput(projectId, { assigneeIds: [requester.id] }) })).status).toBe(400);
  });
});
