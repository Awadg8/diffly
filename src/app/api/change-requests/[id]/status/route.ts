import { statusSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateStatus } from "@/lib/server/services/change-requests";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) => {
  const body = await parseBody(request, statusSchema);
  return updateStatus(actor, params.id, body.status, body.note);
});
