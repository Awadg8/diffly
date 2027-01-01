import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import type { UserProfile } from "@/lib/domain/types";
import { AppError } from "./errors";
import { adminAuth, db } from "./firebase-admin";
import type { ServerActor } from "./store";

/** Verifies the Firebase ID token, then reads role and status from Firestore, never from the client. */
export async function authenticate(request: Request): Promise<ServerActor> {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new AppError(401, "Please sign in.");
  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(token, true)).uid;
  } catch {
    throw new AppError(401, "Your session has expired. Please sign in again.");
  }
  const snapshot = await db().doc(`users/${uid}`).get();
  const profile = snapshot.data() as UserProfile | undefined;
  if (!profile?.active) throw new AppError(403, "This account does not have access to Diffly.");
  return { id: uid, role: profile.role, name: profile.displayName, email: profile.email };
}

export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new AppError(400, "The request body is not valid JSON.");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) fields[issue.path.join(".")] ??= issue.message;
    throw new AppError(400, result.error.issues[0]?.message ?? "Check the form and try again.", fields);
  }
  return result.data;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof AppError)
    return NextResponse.json({ error: error.message, fields: error.fields }, { status: error.status });
  // gRPC ABORTED: still contended after every retry. Nothing was written.
  if ((error as { code?: unknown } | null)?.code === 10)
    return NextResponse.json({ error: "Someone else is saving the same record. Please try again." }, { status: 503 });
  console.error("[diffly] Unhandled API error", error);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

type Params<P> = { params: Promise<P> };

/** Wraps an authenticated JSON endpoint. */
export function endpoint<P = Record<string, never>>(
  handler: (context: { actor: ServerActor; request: Request; params: P }) => Promise<unknown>,
) {
  return async (request: Request, context: Params<P>): Promise<Response> => {
    try {
      const actor = await authenticate(request);
      const result = await handler({ actor, request, params: await context.params });
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}
