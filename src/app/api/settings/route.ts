import { settingsSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateSettings } from "@/lib/server/services/users";

export const PATCH = endpoint(async ({ actor, request }) => updateSettings(actor, await parseBody(request, settingsSchema)));
