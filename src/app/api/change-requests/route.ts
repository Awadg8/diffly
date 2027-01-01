import { createChangeRequestSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { createChangeRequest } from "@/lib/server/services/change-requests";

export const POST = endpoint(async ({ actor, request }) =>
  createChangeRequest(actor, await parseBody(request, createChangeRequestSchema)),
);
