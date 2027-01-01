import { workLogSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { createWorkLog } from "@/lib/server/services/work-logs";

export const POST = endpoint(async ({ actor, request }) => createWorkLog(actor, await parseBody(request, workLogSchema)));
