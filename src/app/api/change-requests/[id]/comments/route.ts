import { commentSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { addComment } from "@/lib/server/services/change-requests";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) => {
  const body = await parseBody(request, commentSchema);
  return addComment(actor, params.id, body.body);
});
