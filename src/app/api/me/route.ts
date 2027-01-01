import { profileSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateProfile } from "@/lib/server/services/users";

export const PATCH = endpoint(async ({ actor, request }) => updateProfile(actor, await parseBody(request, profileSchema)));
