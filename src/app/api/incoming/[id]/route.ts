import { incomingSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateIncoming } from "@/lib/server/services/incoming";

export const PATCH = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  updateIncoming(actor, params.id, await parseBody(request, incomingSchema)),
);
