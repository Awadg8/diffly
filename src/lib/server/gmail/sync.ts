import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { GmailStatus } from "@/lib/domain/integrations";
import { canConfigure } from "@/lib/domain/permissions";
import type { IncomingRequest, Project } from "@/lib/domain/types";
import { decrypt, encrypt, hasEncryptionKey } from "../crypto";
import { conflict, forbidden } from "../errors";
import { db, transact } from "../firebase-admin";
import { adminIds } from "../services/incoming";
import { dateOnly, notify, type ServerActor } from "../store";
import { exchangeCode, getMailboxAddress, GMAIL_SCOPE, gmailCredentials, openMailbox, type Mailbox } from "./client";
import { extractWithClaude, type Extractor } from "./extract";
import { parseMessage } from "./parse";

const integrationRef = () => db().doc("integrations/gmail");
const MAX_PER_SYNC = 25;

interface GmailIntegration {
  mailbox: string;
  encryptedRefreshToken: string;
  query: string;
  connectedAt: Timestamp;
  lastSyncAt: Timestamp | null;
  lastError: string | null;
}

/** Only mail someone deliberately labelled is read. The label is the opt-in. */
const DEFAULT_QUERY = "label:diffly newer_than:30d";

export async function gmailStatus(actor: ServerActor): Promise<GmailStatus> {
  if (!canConfigure(actor)) throw forbidden();
  const integration = (await integrationRef().get()).data() as GmailIntegration | undefined;
  const missing = [
    ...(gmailCredentials() ? [] : ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"]),
    ...(hasEncryptionKey() ? [] : ["INTEGRATION_ENCRYPTION_KEY"]),
  ];
  return {
    state: missing.length ? "NOT_CONFIGURED" : integration ? "CONNECTED" : "DISCONNECTED",
    missing,
    mailbox: integration?.mailbox ?? null,
    query: integration?.query ?? DEFAULT_QUERY,
    lastSyncAt: integration?.lastSyncAt?.toDate().toISOString() ?? null,
    lastError: integration?.lastError ?? null,
    aiConfigured: !!process.env.ANTHROPIC_API_KEY,
    scheduleConfigured: !!process.env.CRON_SECRET,
  };
}

export async function connectGmail(code: string): Promise<void> {
  const token = await exchangeCode(code);
  if (!token.refreshToken || !token.scope.split(" ").includes(GMAIL_SCOPE))
    throw conflict("Google did not grant read access to the mailbox. Connect again and allow it.");
  const integration: GmailIntegration = {
    mailbox: await getMailboxAddress(token.accessToken),
    encryptedRefreshToken: encrypt(token.refreshToken),
    query: DEFAULT_QUERY,
    connectedAt: Timestamp.now(),
    lastSyncAt: null,
    lastError: null,
  };
  await integrationRef().set(integration);
}

export async function disconnectGmail(actor: ServerActor): Promise<void> {
  if (!canConfigure(actor)) throw forbidden();
  await integrationRef().delete();
}

export async function syncGmail(): Promise<{ imported: number; skipped: number }> {
  const integration = (await integrationRef().get()).data() as GmailIntegration | undefined;
  if (!integration) throw conflict("Gmail is not connected.");
  if (!gmailCredentials() || !hasEncryptionKey()) throw conflict("Gmail settings are missing on the server.");
  try {
    const mailbox = await openMailbox(decrypt(integration.encryptedRefreshToken));
    const result = await importMessages(mailbox, integration.query, extractWithClaude);
    await integrationRef().update({ lastSyncAt: Timestamp.now(), lastError: null });
    return result;
  } catch (error) {
    await integrationRef().update({ lastError: error instanceof Error ? error.message : "Unknown error" });
    throw error;
  }
}

/** Gmail's message ID becomes the document ID, so one email can only ever exist once. */
export const emailDocId = (messageId: string) => `gmail_${messageId}`;

export async function importMessages(mailbox: Mailbox, query: string, extract: Extractor) {
  const messageIds = await mailbox.listMessageIds(query, MAX_PER_SYNC);
  const refs = messageIds.map((id) => db().doc(`incomingRequests/${emailDocId(id)}`));
  const existing = refs.length ? await db().getAll(...refs) : [];
  const fresh = messageIds.filter((_, index) => !existing[index]!.exists);
  if (!fresh.length) return { imported: 0, skipped: messageIds.length };

  const projects = (await db().collection("projects").where("archived", "==", false).get()).docs.map((doc) => {
    const project = doc.data() as Project;
    return { id: doc.id, name: project.name, websiteUrl: project.websiteUrl };
  });

  let imported = 0;
  for (const messageId of fresh) {
    const email = parseMessage(await mailbox.getMessage(messageId));
    const extraction = await extract(email, projects);
    const created = await saveEmail(email, extraction, projects);
    if (created) imported += 1;
  }
  return { imported, skipped: messageIds.length - imported };
}

async function saveEmail(
  email: ReturnType<typeof parseMessage>,
  extraction: Awaited<ReturnType<Extractor>>,
  projects: { id: string; name: string }[],
): Promise<boolean> {
  const id = emailDocId(email.messageId);
  const changes = extraction.changes.length
    ? extraction.changes
    : [{ title: email.subject.slice(0, 160), description: email.body.slice(0, 10_000), affectedPage: "" }];
  const now = Timestamp.now();
  const record: Omit<IncomingRequest, "id"> = {
    source: "EMAIL",
    status: "PENDING",
    projectId: extraction.projectId,
    projectName: projects.find((project) => project.id === extraction.projectId)?.name ?? "",
    requesterName: email.fromName.slice(0, 120),
    requesterEmail: email.fromEmail,
    requesterDepartment: extraction.department,
    requestDate: dateOnly(email.receivedAt.toISOString().slice(0, 10)),
    receivedBy: "",
    notes: "",
    figmaUrl: "",
    figmaFrame: "",
    designVersionNotes: "",
    items: changes.map((change) => ({ ...change, convertedRequestId: null })),
    email: {
      provider: "gmail",
      messageId: email.messageId,
      threadId: email.threadId,
      from: email.from,
      subject: email.subject,
      body: email.body,
      receivedAt: Timestamp.fromDate(email.receivedAt),
      attachments: email.attachments,
    },
    meeting: null,
    extraction: extraction.meta,
    attachmentCount: 0,
    dismissReason: "",
    submittedBy: { id: "gmail", name: "Gmail import" },
    viewerIds: [],
    createdAt: now,
    updatedAt: now,
  };
  return transact(async (tx) => {
    const ref = db().doc(`incomingRequests/${id}`);
    // Re-checked here because two syncs may overlap.
    if ((await tx.get(ref)).exists) return false;
    const reviewers = await adminIds(tx);
    tx.create(ref, record);
    notify(tx, reviewers, { id: "gmail" }, now, {
      type: "INCOMING",
      title: "New email request",
      body: email.subject.slice(0, 140),
      link: `/incoming/${id}`,
    });
    return true;
  });
}

export async function setGmailQuery(actor: ServerActor, query: string): Promise<void> {
  if (!canConfigure(actor)) throw forbidden();
  if (!(await integrationRef().get()).exists) throw conflict("Connect Gmail first.");
  await integrationRef().update({ query, lastError: FieldValue.delete() });
}
