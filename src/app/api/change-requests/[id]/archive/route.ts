import { archiveSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { setRequestArchived } from "@/lib/server/services/change-requests";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) => {
  const body = await parseBody(request, archiveSchema);
  return setRequestArchived(actor, params.id, body.archived);
});
