import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Role } from "@/lib/domain/constants";

let env: RulesTestEnvironment;
const tag = `r${Date.now()}`;
const user = (role: string) => `${tag}-${role}`;
const as = (role: string, claims = {}) => env.authenticatedContext(user(role), claims).firestore();
const requestId = `${tag}-CR`;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-diffly",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
    storage: { rules: readFileSync("storage.rules", "utf8"), host: "127.0.0.1", port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const roles: Role[] = ["ADMIN", "PROJECT_MANAGER", "DEVELOPER", "REQUESTER", "MANAGEMENT"];
    for (const role of roles) await setDoc(doc(db, "users", user(role)), { role, active: true });
    await setDoc(doc(db, "users", user("OUTSIDER")), { role: "DEVELOPER", active: true });
    await setDoc(doc(db, "users", user("LEAVER")), { role: "ADMIN", active: false });
    const viewerIds = [user("PROJECT_MANAGER"), user("DEVELOPER"), user("REQUESTER")];
    await setDoc(doc(db, "changeRequests", requestId), { viewerIds, number: 1, status: "NEW" });
    for (const name of ["changeHistory", "comments", "workLogs"])
      await setDoc(doc(db, name, tag), { viewerIds, changeRequestId: requestId, createdAt: 1, workDate: 1 });
    await setDoc(doc(db, "attachments", tag), { viewerIds: [], parentId: "in1", parentType: "incomingRequest" });
    await setDoc(doc(db, "incomingRequests", tag), { viewerIds: [user("REQUESTER")] });
    await setDoc(doc(db, "notifications", tag), { userId: user("DEVELOPER"), read: false, title: "Hi" });
    await setDoc(doc(db, "integrations", "gmail-test"), { encryptedRefreshToken: "x" });
    await setDoc(doc(db, "counters", tag), { current: 1 });
  });
});
afterAll(() => env.cleanup());

describe("reads", () => {
  it("shows a request only to admins, management and its viewers", async () => {
    for (const role of ["ADMIN", "MANAGEMENT", "PROJECT_MANAGER", "DEVELOPER", "REQUESTER"])
      await assertSucceeds(getDoc(doc(as(role), "changeRequests", requestId)));
    for (const role of ["OUTSIDER", "LEAVER", "NOBODY"]) await assertFails(getDoc(doc(as(role), "changeRequests", requestId)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "changeRequests", requestId)));
  });

  it("allows scoped lists and refuses unscoped ones", async () => {
    const scoped = (role: string) =>
      query(collection(as(role), "changeRequests"), where("viewerIds", "array-contains", user(role)), orderBy("number", "desc"));
    await assertSucceeds(getDocs(scoped("DEVELOPER")));
    expect((await getDocs(scoped("OUTSIDER"))).size).toBe(0);
    await assertFails(getDocs(collection(as("DEVELOPER"), "changeRequests")));
    await assertSucceeds(getDocs(query(collection(as("ADMIN"), "changeRequests"), where("number", "==", 1))));
  });

  it("hides work logs from requesters and secrets from everyone", async () => {
    await assertSucceeds(getDoc(doc(as("DEVELOPER"), "workLogs", tag)));
    await assertFails(getDoc(doc(as("REQUESTER"), "workLogs", tag)));
    await assertFails(getDoc(doc(as("ADMIN"), "integrations", "gmail-test")));
    await assertFails(getDoc(doc(as("ADMIN"), "counters", tag)));
  });

  it("lets managers open files on incoming requests", async () => {
    const files = (role: string) =>
      query(collection(as(role), "attachments"), where("parentId", "==", "in1"), where("parentType", "==", "incomingRequest"));
    await assertSucceeds(getDocs(files("PROJECT_MANAGER")));
    await assertFails(getDocs(files("DEVELOPER")));
  });
});

describe("writes", () => {
  it("refuses every direct write, including from admins", async () => {
    for (const role of ["ADMIN", "PROJECT_MANAGER", "DEVELOPER", "REQUESTER"]) {
      const db = as(role);
      await assertFails(updateDoc(doc(db, "changeRequests", requestId), { status: "COMPLETED" }));
      await assertFails(setDoc(doc(db, "changeRequests", `${tag}-new-${role}`), { viewerIds: [user(role)] }));
      await assertFails(updateDoc(doc(db, "users", user(role)), { role: "ADMIN" }));
    }
  });

  it("keeps the audit history append-only and server-written", async () => {
    const db = as("ADMIN");
    await assertFails(updateDoc(doc(db, "changeHistory", tag), { description: "Edited" }));
    await assertFails(deleteDoc(doc(db, "changeHistory", tag)));
    await assertFails(addDoc(collection(db, "changeHistory"), { changeRequestId: requestId }));
  });

  it("only lets people mark their own notifications as read", async () => {
    await assertSucceeds(updateDoc(doc(as("DEVELOPER"), "notifications", tag), { read: true }));
    await assertFails(updateDoc(doc(as("DEVELOPER"), "notifications", tag), { title: "Changed" }));
    await assertFails(updateDoc(doc(as("ADMIN"), "notifications", tag), { read: false }));
  });
});

describe("storage", () => {
  const storage = (role: string, claim: Role | null = "DEVELOPER") =>
    env.authenticatedContext(user(role), claim ? { role: claim } : {}).storage("gs://demo-diffly.appspot.com");
  const png = { contentType: "image/png" };
  const bytes = new Uint8Array([1, 2, 3]);

  it("accepts allowed files in your own staging folder only", async () => {
    const own = `uploads/${user("DEVELOPER")}/1/a.png`;
    await assertSucceeds(uploadBytes(ref(storage("DEVELOPER"), own), bytes, png));
    await assertFails(getBytes(ref(storage("DEVELOPER"), own)));
    await assertFails(uploadBytes(ref(storage("OUTSIDER"), `uploads/${user("DEVELOPER")}/2/a.png`), bytes, png));
    await assertFails(uploadBytes(ref(storage("DEVELOPER"), "attachments/CR-0001/a.png"), bytes, png));
  });

  it("refuses unsupported types, oversized files, read-only roles and strangers", async () => {
    const path = `uploads/${user("DEVELOPER")}`;
    await assertFails(uploadBytes(ref(storage("DEVELOPER"), `${path}/3/a.html`), bytes, { contentType: "text/html" }));
    await assertFails(uploadBytes(ref(storage("DEVELOPER"), `${path}/4/a.png`), new Uint8Array(15 * 1024 * 1024 + 1), png));
    await assertFails(uploadBytes(ref(storage("DEVELOPER", "MANAGEMENT"), `${path}/5/a.png`), bytes, png));
    await assertFails(uploadBytes(ref(storage("DEVELOPER", null), `${path}/6/a.png`), bytes, png));
  });
});
