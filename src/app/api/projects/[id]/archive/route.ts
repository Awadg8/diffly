import { archiveSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { setProjectArchived } from "@/lib/server/services/projects";

export const POST = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  setProjectArchived(actor, params.id, (await parseBody(request, archiveSchema)).archived),
);
