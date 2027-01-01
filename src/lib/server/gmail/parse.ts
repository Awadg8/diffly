import type { GmailMessage, GmailPart } from "./client";

export interface ParsedEmail {
  messageId: string;
  threadId: string;
  from: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: Date;
  attachments: { fileName: string; contentType: string; size: number }[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** Plain text from HTML mail. The result is only ever rendered as text, never as markup. */
export const htmlToText = (html: string) =>
  html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

function* walk(part: GmailPart | undefined): Generator<GmailPart> {
  if (!part) return;
  yield part;
  for (const child of part.parts ?? []) yield* walk(child);
}

const decode = (part: GmailPart | undefined) =>
  part?.body?.data ? Buffer.from(part.body.data, "base64url").toString("utf8") : "";

export function parseMessage(message: GmailMessage): ParsedEmail {
  const header = (name: string) =>
    message.payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value.trim() ?? "";
  const parts = [...walk(message.payload)];
  const plain = decode(parts.find((p) => p.mimeType === "text/plain" && !p.filename));
  const html = decode(parts.find((p) => p.mimeType === "text/html" && !p.filename));
  const from = header("from");
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const fromEmail = (match?.[2] ?? from).trim().toLowerCase();
  return {
    messageId: message.id,
    threadId: message.threadId,
    from,
    fromName: match?.[1]?.trim() || fromEmail,
    fromEmail,
    subject: header("subject") || "(no subject)",
    body: (plain.trim() || htmlToText(html) || message.snippet || "").slice(0, 20_000),
    receivedAt: new Date(Number(message.internalDate)),
    attachments: parts
      .filter((p) => p.filename && p.body?.attachmentId)
      .map((p) => ({ fileName: p.filename!, contentType: p.mimeType ?? "", size: p.body?.size ?? 0 })),
  };
}
