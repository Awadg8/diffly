import { editChangeRequestSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { editChangeRequest } from "@/lib/server/services/change-requests";

export const PATCH = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  editChangeRequest(actor, params.id, await parseBody(request, editChangeRequestSchema)),
);
