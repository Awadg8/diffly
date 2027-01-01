import { beforeAll, describe, expect, it, vi } from "vitest";
import * as attachmentItem from "@/app/api/attachments/[id]/route";
import * as attachmentsRoute from "@/app/api/attachments/route";
import * as requestsRoute from "@/app/api/change-requests/route";
import * as cronRoute from "@/app/api/cron/gmail-sync/route";
import * as convertRoute from "@/app/api/incoming/[id]/convert/route";
import * as dismissRoute from "@/app/api/incoming/[id]/dismiss/route";
import * as incomingItem from "@/app/api/incoming/[id]/route";
import * as incomingRoute from "@/app/api/incoming/route";
import * as gmailRoute from "@/app/api/integrations/gmail/route";
import * as projectRoute from "@/app/api/projects/route";
import * as usersRoute from "@/app/api/users/route";
import * as userItem from "@/app/api/users/[id]/route";
import type { IncomingRequest } from "@/lib/domain/types";
import { decrypt, encrypt, sign, verify } from "@/lib/server/crypto";
import { adminAuth, bucket, db } from "@/lib/server/firebase-admin";
import type { GmailMessage, Mailbox } from "@/lib/server/gmail/client";
import { extractWithClaude, type Extractor } from "@/lib/server/gmail/extract";
import { emailDocId, importMessages } from "@/lib/server/gmail/sync";
import { call, incomingInput, makeUser, projectInput, readHistory, readRequest, requestInput, signIn, uid, type TestUser } from "./helpers";

let admin: TestUser, manager: TestUser, dev: TestUser, requester: TestUser, stranger: TestUser;
let projectId: string;
const readIncoming = async (id: string) => (await db().doc(`incomingRequests/${id}`).get()).data() as IncomingRequest;

beforeAll(async () => {
  [admin, manager, dev, requester, stranger] = await Promise.all([
    makeUser("ADMIN"),
    makeUser("PROJECT_MANAGER"),
    makeUser("DEVELOPER"),
    makeUser("REQUESTER"),
    makeUser("REQUESTER"),
  ]);
  projectId = (await call(projectRoute.POST, manager, { body: projectInput(manager.id, [dev.id]) })).json.id!;
});

const upload = async (user: TestUser, name: string, contentType: string, data: Buffer | string = "file body") => {
  const path = `uploads/${user.id}/${uid()}/${name}`;
  await bucket().file(path).save(data, { contentType, resumable: false });
  return path;
};
const register = (user: TestUser, uploadPath: string, fileName: string, parentId: string, parentType = "changeRequest") =>
  call(attachmentsRoute.POST, user, { body: { parentType, parentId, uploadPath, fileName } });

describe("attachments", () => {
  let requestId: string;
  beforeAll(async () => {
    requestId = (await call(requestsRoute.POST, manager, { body: requestInput(projectId, { assigneeIds: [dev.id] }) })).json.id!;
  });

  it("refuses files when uploads are turned off", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_FILE_UPLOADS", "false");
    try {
      const result = await register(dev, `uploads/${dev.id}/x/proof.png`, "proof.png", requestId);
      expect(result).toMatchObject({ status: 409, json: { error: "File uploads are turned off." } });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("registers an upload, records it and serves it only to people with access", async () => {
    const path = await upload(dev, "proof.png", "image/png", "png bytes");
    const result = await register(dev, path, "proof.png", requestId);
    expect(result.status).toBe(200);
    expect((await readRequest(requestId)).attachmentCount).toBe(1);
    expect((await readHistory(requestId)).at(-1)).toMatchObject({ action: "ATTACHMENT_UPLOADED", newValue: "proof.png" });
    expect((await bucket().file(path).exists())[0]).toBe(false);

    const open = (user: TestUser) =>
      attachmentItem.GET(new Request("http://localhost", { headers: { Authorization: `Bearer ${user.token}` } }), {
        params: Promise.resolve({ id: result.json.id! }),
      });
    const allowed = await open(manager);
    expect(await allowed.text()).toBe("png bytes");
    expect(allowed.headers.get("content-disposition")).toContain("attachment");
    expect((await open(stranger)).status).toBe(403);
  });

  it("rejects disguised types, other people's uploads and people without access", async () => {
    expect((await register(dev, await upload(dev, "page.html", "text/html"), "page.html", requestId)).status).toBe(400);
    expect((await register(dev, await upload(dev, "run.exe", "image/png"), "run.exe", requestId)).status).toBe(400);
    expect((await register(manager, await upload(dev, "a.png", "image/png"), "a.png", requestId)).status).toBe(403);
    expect((await register(stranger, await upload(stranger, "a.png", "image/png"), "a.png", requestId)).status).toBe(403);
  });
});

describe("incoming requests", () => {
  it("turns one meeting into several change requests, each only once", async () => {
    const created = await call(incomingRoute.POST, manager, {
      body: incomingInput({
        source: "MEETING",
        projectId,
        meetingName: "Website review",
        participants: ["Priya", "Sam"],
        items: [
          { title: "Swap hero image", description: "Use summer photo", affectedPage: "Home" },
          { title: "Shorten menu", description: "Five items", affectedPage: "Navigation" },
        ],
      }),
    });
    const id = created.json.id!;
    const convert = (itemIndex: number, title: string) =>
      call(convertRoute.POST, manager, { params: { id }, body: { itemIndex, request: requestInput(projectId, { title, source: "MEETING" }) } });

    const first = await convert(0, "Swap hero image");
    expect(first.status).toBe(200);
    expect((await readIncoming(id)).status).toBe("PENDING");
    expect((await convert(0, "Swap hero image")).status).toBe(409);
    const second = await convert(1, "Shorten menu");
    const done = await readIncoming(id);
    expect(done.status).toBe("CONVERTED");
    expect(done.items.map((item) => item.convertedRequestId)).toEqual([first.json.id, second.json.id]);
    expect((await readRequest(first.json.id!)).incomingRequestId).toBe(id);
  });

  it("carries files and the submitter's access into the change request", async () => {
    const id = (await call(incomingRoute.POST, requester, { body: incomingInput({ projectId }) })).json.id!;
    const path = await upload(requester, "voice.mp3", "audio/mpeg");
    expect((await register(requester, path, "voice.mp3", id, "incomingRequest")).status).toBe(200);
    expect((await call(convertRoute.POST, requester, { params: { id }, body: { itemIndex: 0, request: requestInput(projectId) } })).status).toBe(403);

    const converted = await call(convertRoute.POST, manager, { params: { id }, body: { itemIndex: 0, request: requestInput(projectId) } });
    const request = await readRequest(converted.json.id!);
    expect(request.attachmentCount).toBe(1);
    expect(request.viewerIds).toContain(requester.id);
    // Reviewed submissions can no longer be edited.
    expect((await call(incomingItem.PATCH, requester, { params: { id }, body: incomingInput() })).status).toBe(409);
  });

  it("requires a meeting name, a Figma link and a reason to dismiss", async () => {
    expect((await call(incomingRoute.POST, dev, { body: incomingInput({ source: "MEETING" }) })).json.fields).toHaveProperty("meetingName");
    expect((await call(incomingRoute.POST, dev, { body: incomingInput({ source: "FIGMA" }) })).json.fields).toHaveProperty("figmaUrl");
    const id = (await call(incomingRoute.POST, dev, { body: incomingInput() })).json.id!;
    expect((await call(dismissRoute.POST, manager, { params: { id }, body: { reason: "" } })).status).toBe(400);
    expect((await call(dismissRoute.POST, dev, { params: { id }, body: { reason: "No" } })).status).toBe(403);
    expect((await call(dismissRoute.POST, manager, { params: { id }, body: { reason: "Duplicate" } })).status).toBe(200);
    expect((await readIncoming(id)).status).toBe("DISMISSED");
  });
});

describe("email import", () => {
  const message = (id: string, subject = "Please change the banner"): GmailMessage => ({
    id,
    threadId: `t-${id}`,
    internalDate: String(Date.UTC(2026, 2, 2, 9)),
    payload: {
      mimeType: "multipart/mixed",
      headers: [
        { name: "From", value: '"Priya Shah" <Priya@Example.com>' },
        { name: "Subject", value: subject },
      ],
      parts: [
        { mimeType: "text/plain", body: { data: Buffer.from("Use the new campaign image on Home.").toString("base64url") } },
        { mimeType: "image/png", filename: "banner.png", body: { attachmentId: "a1", size: 1200 } },
      ],
    },
  });
  const mailbox = (messages: GmailMessage[]): Mailbox => ({
    listMessageIds: async () => messages.map((m) => m.id),
    getMessage: async (id) => messages.find((m) => m.id === id)!,
  });
  const suggest: Extractor = async () => ({
    meta: { status: "SUGGESTED", model: "test", isChangeRequest: true, note: "" },
    projectId,
    department: "Marketing",
    changes: [{ title: "Change banner", description: "New image", affectedPage: "Home" }],
  });

  it("imports each message once, even when two syncs overlap", async () => {
    const id = uid();
    const box = mailbox([message(id)]);
    const runs = await Promise.all([importMessages(box, "q", suggest), importMessages(box, "q", suggest)]);
    expect(runs[0].imported + runs[1].imported).toBe(1);
    expect(await importMessages(box, "q", suggest)).toEqual({ imported: 0, skipped: 1 });
    const matches = await db().collection("incomingRequests").where("email.messageId", "==", id).get();
    expect(matches.size).toBe(1);

    const record = await readIncoming(emailDocId(id));
    // A suggestion never becomes a change request by itself.
    expect(record).toMatchObject({ status: "PENDING", requesterEmail: "priya@example.com", requesterName: "Priya Shah", projectId });
    expect(record.items[0]!.convertedRequestId).toBeNull();
    expect(record.email).toMatchObject({ body: "Use the new campaign image on Home.", attachments: [{ fileName: "banner.png" }] });
  });

  it("does not bring back an email that was already dismissed", async () => {
    const id = uid();
    await importMessages(mailbox([message(id)]), "q", suggest);
    await call(dismissRoute.POST, admin, { params: { id: emailDocId(id) }, body: { reason: "Not a request" } });
    await importMessages(mailbox([message(id)]), "q", suggest);
    expect((await readIncoming(emailDocId(id))).status).toBe("DISMISSED");
  });

  it("imports without AI when no key is set, and says so", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const id = uid();
    await importMessages(mailbox([message(id, "Footer text")]), "q", extractWithClaude);
    expect(await readIncoming(emailDocId(id))).toMatchObject({
      projectId: null,
      extraction: { status: "NOT_CONFIGURED", isChangeRequest: null },
      items: [{ title: "Footer text" }],
    });
  });

  it("reports what is missing instead of claiming to be connected", async () => {
    const status = await call(gmailRoute.GET, admin, { method: "GET" });
    expect(status.json).toMatchObject({ state: "NOT_CONFIGURED", missing: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"] });
    expect((await call(gmailRoute.GET, manager, { method: "GET" })).status).toBe(403);
    expect((await cronRoute.GET(new Request("http://localhost"))).status).toBe(401);
  });

  it("encrypts tokens and detects tampering", () => {
    const secret = encrypt("refresh-token");
    expect(secret).not.toContain("refresh-token");
    expect(decrypt(secret)).toBe("refresh-token");
    const state = sign({ uid: "u1" });
    expect(verify(state)).toEqual({ uid: "u1" });
    expect(verify(`${state.slice(0, -2)}xx`)).toBeNull();
  });
});

describe("user management", () => {
  const person = (email: string) => ({ email, displayName: "New Person", role: "DEVELOPER", department: "", jobTitle: "" });

  it("is limited to admins, who cannot lock themselves out", async () => {
    expect((await call(usersRoute.POST, manager, { body: person(`${uid()}@example.com`) })).status).toBe(403);
    const self = await call(userItem.PATCH, admin, {
      params: { id: admin.id },
      body: { displayName: admin.name, role: "DEVELOPER", department: "", jobTitle: "", active: true },
    });
    expect(self.status).toBe(409);
  });

  it("cuts off a deactivated person", async () => {
    const leaver = await makeUser("DEVELOPER");
    await call(userItem.PATCH, admin, {
      params: { id: leaver.id },
      body: { displayName: leaver.name, role: "DEVELOPER", department: "", jobTitle: "", active: false },
    });
    await expect(signIn(leaver.email, leaver.password)).rejects.toThrow("USER_DISABLED");
    expect((await call(incomingRoute.POST, leaver, { body: incomingInput() })).status).toBeGreaterThanOrEqual(401);
  });

  it("discards a password someone set before the invitation", async () => {
    const email = `${uid()}@example.com`;
    await adminAuth().createUser({ email, password: "set-by-someone-else" });
    expect((await call(usersRoute.POST, admin, { body: person(email) })).status).toBe(200);
    await expect(signIn(email, "set-by-someone-else")).rejects.toThrow();
    expect((await call(usersRoute.POST, admin, { body: person(email) })).status).toBe(409);
  });
});
