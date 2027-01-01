import { incomingSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { createIncoming } from "@/lib/server/services/incoming";

export const POST = endpoint(async ({ actor, request }) => createIncoming(actor, await parseBody(request, incomingSchema)));
