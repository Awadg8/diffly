import { Readable } from "node:stream";
import { endpoint } from "@/lib/server/api";
import { openAttachment } from "@/lib/server/services/attachments";

export const GET = endpoint<{ id: string }>(async ({ actor, params }) => {
  const { attachment, stream } = await openAttachment(actor, params.id);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": attachment.contentType,
      "Content-Length": String(attachment.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
});
