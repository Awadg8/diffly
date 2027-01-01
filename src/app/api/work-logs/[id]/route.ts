import { editWorkLogSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { deleteWorkLog, updateWorkLog } from "@/lib/server/services/work-logs";

export const PATCH = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  updateWorkLog(actor, params.id, await parseBody(request, editWorkLogSchema)),
);
export const DELETE = endpoint<{ id: string }>(({ actor, params }) => deleteWorkLog(actor, params.id));
