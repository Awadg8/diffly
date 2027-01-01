import { projectSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateProject } from "@/lib/server/services/projects";

export const PATCH = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  updateProject(actor, params.id, await parseBody(request, projectSchema)),
);
