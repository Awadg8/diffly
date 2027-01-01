import { convertSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { convertIncoming } from "@/lib/server/services/incoming";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  convertIncoming(actor, params.id, await parseBody(request, convertSchema)),
);
