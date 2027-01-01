import "server-only";
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { SOURCE_LABELS } from "@/lib/domain/constants";
import { canEditIncoming, canReviewIncoming, canSubmitIncoming } from "@/lib/domain/permissions";
import type { ConvertInput, IncomingInput } from "@/lib/domain/schemas";
import type { Attachment, IncomingItem, IncomingRequest } from "@/lib/domain/types";
import { conflict, forbidden, notFound } from "../errors";
import { db, transact } from "../firebase-admin";
import { addHistory, dateOnly, getProject, notify, personOf, type ServerActor } from "../store";
import { prepareCreate } from "./change-requests";

const incomingRef = (id: string) => db().doc(`incomingRequests/${id}`);

async function getIncoming(tx: Transaction, id: string): Promise<IncomingRequest> {
  const snapshot = await tx.get(incomingRef(id));
  if (!snapshot.exists) throw notFound("That incoming request");
  return { ...(snapshot.data() as IncomingRequest), id };
}

export async function adminIds(tx: Transaction): Promise<string[]> {
  const admins = await tx.get(db().collection("users").where("role", "==", "ADMIN").where("active", "==", true).select());
  return admins.docs.map((doc) => doc.id);
}

async function contentFields(tx: Transaction, input: IncomingInput) {
  const project = input.projectId ? await getProject(tx, input.projectId) : null;
  const fields = {
    source: input.source,
    projectId: project?.id ?? null,
    projectName: project?.name ?? "",
    requesterName: input.requesterName,
    requesterEmail: input.requesterEmail.toLowerCase(),
    requesterDepartment: input.requesterDepartment,
    requestDate: dateOnly(input.requestDate),
    receivedBy: input.receivedBy,
    notes: input.notes,
    figmaUrl: input.figmaUrl,
    figmaFrame: input.figmaFrame,
    designVersionNotes: input.designVersionNotes,
    meeting:
      input.source === "MEETING"
        ? { name: input.meetingName, date: dateOnly(input.requestDate), participants: input.participants }
        : null,
  };
  return { project, fields };
}

export const createIncoming = (actor: ServerActor, input: IncomingInput): Promise<{ id: string }> =>
  transact(async (tx) => {
    if (!canSubmitIncoming(actor)) throw forbidden();
    const { project, fields } = await contentFields(tx, input);
    const reviewers = project ? [project.owner.id] : await adminIds(tx);
    const now = Timestamp.now();
    const ref = db().collection("incomingRequests").doc();
    const record: Omit<IncomingRequest, "id"> = {
      ...fields,
      status: "PENDING",
      items: input.items.map((item) => ({ ...item, convertedRequestId: null })),
      email: null,
      extraction: null,
      attachmentCount: 0,
      dismissReason: "",
      submittedBy: personOf(actor),
      viewerIds: [actor.id],
      createdAt: now,
      updatedAt: now,
    };
    tx.create(ref, record);
    notify(tx, reviewers, actor, now, {
      type: "INCOMING",
      title: `New ${SOURCE_LABELS[input.source].toLowerCase()} request`,
      body: input.items[0]!.title,
      link: `/incoming/${ref.id}`,
    });
    return { id: ref.id };
  });

export async function updateIncoming(actor: ServerActor, id: string, input: IncomingInput): Promise<void> {
  await transact(async (tx) => {
    const incoming = await getIncoming(tx, id);
    if (incoming.status !== "PENDING") throw conflict("This request has already been reviewed.");
    if (!canEditIncoming(actor, incoming)) throw forbidden();
    const { fields } = await contentFields(tx, input);
    // Converted items are linked to a change request, so they stay as they were.
    const items: IncomingItem[] = incoming.items.map((item, index) =>
      item.convertedRequestId || !input.items[index] ? item : { ...input.items[index], convertedRequestId: null },
    );
    const extra = input.items.slice(incoming.items.length).map((item) => ({ ...item, convertedRequestId: null }));
    const kept = items.filter((item, index) => item.convertedRequestId || index < input.items.length);
    // An imported email stays an email, and its original text is never touched.
    const source = incoming.email ? "EMAIL" : fields.source;
    tx.update(incomingRef(id), { ...fields, source, items: [...kept, ...extra], updatedAt: Timestamp.now() });
  });
}

/** Closes what is left. If some items were already converted, the record stays "Converted". */
export async function dismissIncoming(actor: ServerActor, id: string, reason: string): Promise<void> {
  await transact(async (tx) => {
    const incoming = await getIncoming(tx, id);
    if (!canReviewIncoming(actor)) throw forbidden();
    if (incoming.status !== "PENDING") throw conflict("This request has already been reviewed.");
    const now = Timestamp.now();
    const status = incoming.items.some((item) => item.convertedRequestId) ? "CONVERTED" : "DISMISSED";
    tx.update(incomingRef(id), { status, dismissReason: reason, updatedAt: now });
    notify(tx, [incoming.submittedBy.id], actor, now, {
      type: "INCOMING",
      title: "Your request was dismissed",
      body: reason,
      link: `/incoming/${id}`,
    });
  });
}

/** Turns one reviewed item into a change request, carrying its files across. */
export const convertIncoming = (actor: ServerActor, id: string, input: ConvertInput): Promise<{ id: string }> =>
  transact(async (tx) => {
    if (!canReviewIncoming(actor)) throw forbidden();
    const incoming = await getIncoming(tx, id);
    const item = incoming.items[input.itemIndex];
    if (!item) throw notFound("That item");
    if (item.convertedRequestId) throw conflict(`This item is already ${item.convertedRequestId}.`);
    if (incoming.status !== "PENDING") throw conflict("This request has already been reviewed.");

    const files = await tx.get(db().collection("attachments").where("parentId", "==", id));
    const submitterId = incoming.email ? null : incoming.submittedBy.id;
    const { record, commit } = await prepareCreate(tx, actor, input.request, { incomingRequestId: id, submitterId });

    commit(files.size);
    const now = Timestamp.now();
    for (const file of files.docs) {
      const attachment = file.data() as Omit<Attachment, "id">;
      tx.create(db().collection("attachments").doc(), {
        ...attachment,
        parentType: "changeRequest",
        parentId: record.id,
        viewerIds: record.viewerIds,
      });
    }
    if (files.size)
      addHistory(
        tx,
        record,
        actor,
        now,
        files.docs.map((file) => ({
          action: "ATTACHMENT_UPLOADED" as const,
          newValue: file.get("fileName") as string,
          description: `${file.get("fileName")} carried over from the incoming request`,
        })),
      );

    const items = incoming.items.map((current, index) =>
      index === input.itemIndex ? { ...current, convertedRequestId: record.id } : current,
    );
    tx.update(incomingRef(id), {
      items,
      status: items.every((current) => current.convertedRequestId) ? "CONVERTED" : "PENDING",
      updatedAt: now,
    });
    return { id: record.id };
  });
