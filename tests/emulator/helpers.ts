import { randomBytes, randomUUID } from "node:crypto";
import type { Role } from "@/lib/domain/constants";
import type { ChangeHistoryEntry, ChangeRequest } from "@/lib/domain/types";
import type { CreateChangeRequestInput, IncomingInput, ProjectInput } from "@/lib/domain/schemas";
import { adminAuth, db } from "@/lib/server/firebase-admin";
import { provisionUser } from "@/lib/server/services/users";
import type { ServerActor } from "@/lib/server/store";

export interface TestUser extends ServerActor {
  password: string;
  token: string;
}

export const uid = () => randomUUID().slice(0, 8);

/** A real account in the Auth emulator, with a real ID token. */
export async function makeUser(role: Role, name = `${role} ${uid()}`): Promise<TestUser> {
  const email = `${uid()}@example.com`;
  const password = randomBytes(12).toString("hex");
  const { id } = await provisionUser({ email, displayName: name, role, department: "Web", jobTitle: "" });
  await adminAuth().updateUser(id, { password });
  return { id, role, name, email, password, token: await signIn(email, password) };
}

export async function signIn(email: string, password: string): Promise<string> {
  const response = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  );
  const body = (await response.json()) as { idToken?: string; error?: { message: string } };
  if (!body.idToken) throw new Error(body.error?.message ?? "Sign-in failed");
  return body.idToken;
}

type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

/** Calls a route handler the way Next.js does. */
export async function call(
  handler: unknown,
  user: Pick<TestUser, "token"> | null,
  options: { body?: unknown; params?: Record<string, string>; method?: string } = {},
) {
  const response = await (handler as Handler)(
    new Request("http://localhost/api/test", {
      method: options.method ?? "POST",
      headers: { "Content-Type": "application/json", ...(user && { Authorization: `Bearer ${user.token}` }) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    { params: Promise.resolve((options.params ?? {}) as never) },
  );
  const text = await response.text();
  return { status: response.status, json: (text ? JSON.parse(text) : {}) as { id?: string; error?: string; fields?: Record<string, string> } };
}

export const projectInput = (ownerId: string, developerIds: string[] = [], overrides: Partial<ProjectInput> = {}): ProjectInput => ({
  name: `Corporate Website ${uid()}`,
  description: "",
  websiteUrl: "https://example.com",
  figmaUrl: "https://www.figma.com/design/abc",
  client: "Marketing",
  ownerId,
  developerIds,
  pages: ["Home"],
  startDate: "2026-01-05",
  targetDate: "2026-06-30",
  status: "IN_DEVELOPMENT",
  ...overrides,
});

export const requestInput = (projectId: string, overrides: Partial<CreateChangeRequestInput> = {}): CreateChangeRequestInput => ({
  projectId,
  title: "Replace homepage banner",
  description: "Use the new campaign image.",
  affectedPage: "Home",
  source: "EMAIL",
  requesterName: "Priya Shah",
  requesterEmail: "",
  requesterDepartment: "Marketing",
  requestDate: "2026-03-02",
  priority: "MEDIUM",
  changeType: "CONTENT",
  estimatedHours: 2,
  figmaUrl: "",
  figmaFrame: "",
  assigneeIds: [],
  relatedRequestId: null,
  ...overrides,
});

export const incomingInput = (overrides: Partial<IncomingInput> = {}): IncomingInput => ({
  source: "VERBAL",
  projectId: null,
  requesterName: "Priya Shah",
  requesterEmail: "",
  requesterDepartment: "Marketing",
  requestDate: "2026-03-02",
  receivedBy: "Sam",
  notes: "",
  figmaUrl: "",
  figmaFrame: "",
  designVersionNotes: "",
  meetingName: "",
  participants: [],
  items: [{ title: "Change the footer", description: "New address", affectedPage: "Contact" }],
  ...overrides,
});

export const readRequest = async (id: string) => ({ ...(await db().doc(`changeRequests/${id}`).get()).data(), id }) as ChangeRequest;

export async function readHistory(id: string): Promise<ChangeHistoryEntry[]> {
  const result = await db().collection("changeHistory").where("changeRequestId", "==", id).get();
  return result.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as ChangeHistoryEntry)
    .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
}
