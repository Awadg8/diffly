import "server-only";
import { randomBytes } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { canConfigure, canManageUsers } from "@/lib/domain/permissions";
import type { CreateUserInput, ProfileInput, SettingsInput, UpdateUserInput } from "@/lib/domain/schemas";
import type { UserProfile } from "@/lib/domain/types";
import { conflict, forbidden, notFound } from "../errors";
import { adminAuth, db } from "../firebase-admin";
import type { ServerActor } from "../store";

/**
 * Creates the sign-in account and profile without a password. The admin's browser
 * then sends Firebase's reset email, so no one ever handles another person's password.
 */
export async function createUser(actor: ServerActor, input: CreateUserInput): Promise<{ id: string }> {
  if (!canManageUsers(actor)) throw forbidden();
  return provisionUser(input);
}

/** Also used by scripts/create-admin.ts to set up the first administrator. */
export async function provisionUser(input: CreateUserInput): Promise<{ id: string }> {
  const auth = adminAuth();
  const existing = await auth.getUserByEmail(input.email).catch((error: { code?: string }) => {
    if (error.code === "auth/user-not-found") return null;
    throw error;
  });
  if (existing && (await db().doc(`users/${existing.uid}`).get()).exists)
    throw conflict("Someone with this email address already has an account.");
  const account = existing ?? (await auth.createUser({ email: input.email, displayName: input.displayName }));
  if (existing) {
    // Anyone can register an address with Firebase directly. Drop whatever password was
    // set, so only the person who receives the reset email can use the account.
    await auth.updateUser(existing.uid, { password: randomBytes(32).toString("base64url"), disabled: false });
    await auth.revokeRefreshTokens(existing.uid);
  }
  const ref = db().doc(`users/${account.uid}`);
  const now = Timestamp.now();
  const profile: Omit<UserProfile, "id"> = { ...input, active: true, createdAt: now, updatedAt: now };
  try {
    await ref.create(profile);
  } catch (error) {
    if ((error as { code?: number }).code === 6) throw conflict("Someone with this email address already has an account.");
    throw error;
  }
  // storage.rules reads the role from the token. Everything else reads users/{uid}.
  await auth.setCustomUserClaims(account.uid, { role: input.role });
  return { id: account.uid };
}

export async function updateUser(actor: ServerActor, id: string, input: UpdateUserInput): Promise<void> {
  if (!canManageUsers(actor)) throw forbidden();
  // Also guarantees that at least one administrator always remains.
  if (id === actor.id && (input.role !== "ADMIN" || !input.active))
    throw conflict("You can't remove your own admin access. Ask another admin to do it.");
  const ref = db().doc(`users/${id}`);
  const before = (await ref.get()).data() as UserProfile | undefined;
  if (!before) throw notFound("That person");
  await ref.update({ ...input, updatedAt: Timestamp.now() });
  const auth = adminAuth();
  await auth.updateUser(id, { displayName: input.displayName, disabled: !input.active });
  await auth.setCustomUserClaims(id, input.active ? { role: input.role } : null);
  if (before.active && !input.active) await auth.revokeRefreshTokens(id);
}

export async function updateProfile(actor: ServerActor, input: ProfileInput): Promise<void> {
  await db().doc(`users/${actor.id}`).update({ ...input, updatedAt: Timestamp.now() });
  await adminAuth().updateUser(actor.id, { displayName: input.displayName });
}

export async function updateSettings(actor: ServerActor, input: SettingsInput): Promise<void> {
  if (!canConfigure(actor)) throw forbidden();
  await db().doc("settings/general").set(input);
}
