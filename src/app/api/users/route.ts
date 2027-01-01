import { createUserSchema } from "@/lib/domain/schemas";
import { endpoint, parseBody } from "@/lib/server/api";
import { createUser } from "@/lib/server/services/users";

export const POST = endpoint(async ({ actor, request }) => createUser(actor, await parseBody(request, createUserSchema)));
