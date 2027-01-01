import { assignSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { assignDevelopers } from "@/lib/server/services/change-requests";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) => {
  const body = await parseBody(request, assignSchema);
  return assignDevelopers(actor, params.id, body.assigneeIds);
});
