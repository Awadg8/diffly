import { relatedSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { setRelatedRequest } from "@/lib/server/services/change-requests";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) => {
  const body = await parseBody(request, relatedSchema);
  return setRelatedRequest(actor, params.id, body.relatedRequestId);
});
