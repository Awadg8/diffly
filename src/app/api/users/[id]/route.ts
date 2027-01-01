import { updateUserSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { updateUser } from "@/lib/server/services/users";

export const PATCH = endpoint<{ id: string }>(async ({ actor, request, params }) =>
  updateUser(actor, params.id, await parseBody(request, updateUserSchema)),
);
