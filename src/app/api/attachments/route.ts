import { attachmentSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { registerAttachment } from "@/lib/server/services/attachments";

export const POST = endpoint(async ({ actor, request }) => registerAttachment(actor, await parseBody(request, attachmentSchema)));
