import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { z } from "zod";
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "@/lib/domain/constants";
import { uploadsEnabled } from "@/lib/domain/features";
import { canContribute, canEditIncoming, canReadEverything, canReviewIncoming } from "@/lib/domain/permissions";
import type { attachmentSchema } from "@/lib/domain/schemas";
import type { Attachment, IncomingRequest } from "@/lib/domain/types";
import { conflict, forbidden, invalid, notFound } from "../errors";
import { bucket, db, transact } from "../firebase-admin";
import { addHistory, getRequest, personOf, type ServerActor } from "../store";

/**
 * Uploads arrive in two steps. The browser puts the file in uploads/{uid}/…, where
 * storage.rules checks size and type. This then re-checks what was really stored,
 * moves it to a path no client can reach, and records it.
 */
export async function registerAttachment(actor: ServerActor, input: z.infer<typeof attachmentSchema>): Promise<{ id: string }> {
  if (!uploadsEnabled()) throw conflict("File uploads are turned off.");
  const { parentType, parentId, uploadPath, fileName } = input;
  if (!uploadPath.startsWith(`uploads/${actor.id}/`) || uploadPath.includes("..")) throw forbidden();

  // Check access before touching the file, then again inside the transaction.
  await transact((tx) => loadParent(tx, actor, parentType, parentId));

  const staged = bucket().file(uploadPath);
  const [exists] = await staged.exists();
  if (!exists) throw notFound("The uploaded file");
  const [metadata] = await staged.getMetadata();
  const contentType = metadata.contentType ?? "";
  const size = Number(metadata.size);
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  const problem = !ALLOWED_UPLOAD_TYPES[contentType]?.includes(extension)
    ? "This file type isn't supported."
    : !(size > 0 && size <= MAX_UPLOAD_BYTES)
      ? "Files must be smaller than 15 MB."
      : null;
  if (problem) {
    await staged.delete({ ignoreNotFound: true });
    throw invalid(problem);
  }

  const ref = db().collection("attachments").doc();
  const storagePath = `attachments/${parentId}/${ref.id}`;
  await staged.copy(bucket().file(storagePath));
  try {
    await transact(async (tx) => {
      const parent = await loadParent(tx, actor, parentType, parentId);
      const now = Timestamp.now();
      const attachment: Omit<Attachment, "id"> = {
        parentType,
        parentId,
        fileName,
        contentType,
        size,
        storagePath,
        uploadedBy: personOf(actor),
        viewerIds: parent.record.viewerIds,
        createdAt: now,
      };
      tx.create(ref, attachment);
      tx.update(db().doc(`${parent.collection}/${parentId}`), { attachmentCount: FieldValue.increment(1), updatedAt: now });
      if (parent.collection === "changeRequests")
        addHistory(tx, parent.record, actor, now, [
          { action: "ATTACHMENT_UPLOADED", newValue: fileName, description: `${fileName} uploaded` },
        ]);
    });
  } catch (error) {
    await bucket().file(storagePath).delete({ ignoreNotFound: true });
    throw error;
  }
  await staged.delete({ ignoreNotFound: true });
  return { id: ref.id };
}

async function loadParent(
  tx: FirebaseFirestore.Transaction,
  actor: ServerActor,
  parentType: Attachment["parentType"],
  parentId: string,
) {
  if (parentType === "changeRequest") {
    const record = await getRequest(tx, parentId);
    if (!canContribute(actor, record)) throw forbidden();
    if (record.archived) throw conflict(`${parentId} is archived. Restore it before adding files.`);
    return { collection: "changeRequests" as const, record };
  }
  const snapshot = await tx.get(db().doc(`incomingRequests/${parentId}`));
  if (!snapshot.exists) throw notFound("That incoming request");
  const record = snapshot.data() as IncomingRequest;
  if (!canEditIncoming(actor, record)) throw forbidden();
  return { collection: "incomingRequests" as const, record };
}

/** Returns the file for a caller who may read its parent record. */
export async function openAttachment(actor: ServerActor, id: string) {
  const snapshot = await db().doc(`attachments/${id}`).get();
  if (!snapshot.exists) throw notFound("That attachment");
  const attachment = snapshot.data() as Attachment;
  const allowed =
    canReadEverything(actor) ||
    attachment.viewerIds.includes(actor.id) ||
    (attachment.parentType === "incomingRequest" && canReviewIncoming(actor));
  if (!allowed) throw forbidden();
  return { attachment, stream: bucket().file(attachment.storagePath).createReadStream() };
}
