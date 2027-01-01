import { projectSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { createProject } from "@/lib/server/services/projects";

export const POST = endpoint(async ({ actor, request }) => createProject(actor, await parseBody(request, projectSchema)));
