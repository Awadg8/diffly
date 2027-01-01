import { dismissSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { dismissIncoming } from "@/lib/server/services/incoming";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  dismissIncoming(actor, params.id, (await parseBody(request, dismissSchema)).reason),
);
