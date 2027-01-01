import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { canConfigure } from "@/lib/domain/permissions";
import { endpoint } from "@/lib/server/api";
import { hasEncryptionKey, sign } from "@/lib/server/crypto";
import { conflict, forbidden } from "@/lib/server/errors";
import { authorizationUrl, gmailCredentials } from "@/lib/server/gmail/client";

/** Starts OAuth. The state is signed, and tied to this browser by a cookie. */
export const POST = endpoint(async ({ actor }) => {
  if (!canConfigure(actor)) throw forbidden();
  if (!gmailCredentials() || !hasEncryptionKey()) throw conflict("Add the Gmail settings on the server first.");
  const nonce = randomUUID();
  const response = NextResponse.json({ url: authorizationUrl(sign({ uid: actor.id, nonce, exp: Date.now() + 600_000 })) });
  response.cookies.set("diffly_gmail_oauth", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/gmail",
    maxAge: 600,
  });
  return response;
});
