import { z } from "zod";
import { endpoint, parseBody } from "@/lib/server/api";
import { disconnectGmail, gmailStatus, setGmailQuery } from "@/lib/server/gmail/sync";

const querySchema = z.object({ query: z.string().trim().min(1, "Enter a Gmail search").max(500) });

export const GET = endpoint(({ actor }) => gmailStatus(actor));
export const PATCH = endpoint(async ({ actor, request }) => setGmailQuery(actor, (await parseBody(request, querySchema)).query));
export const DELETE = endpoint(({ actor }) => disconnectGmail(actor));
