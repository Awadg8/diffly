import { NextResponse, type NextRequest } from "next/server";
import type { UserProfile } from "@/lib/domain/types";
import { safeEqual, verify } from "@/lib/server/crypto";
import { AppError } from "@/lib/server/errors";
import { db } from "@/lib/server/firebase-admin";
import { connectGmail } from "@/lib/server/gmail/sync";

/** Google redirects here without our token, so the signed state proves who started it. */
export async function GET(request: NextRequest) {
  const finish = (result: string) => {
    const base = process.env.APP_URL ?? request.nextUrl.origin;
    const response = NextResponse.redirect(new URL(`/settings?gmail=${result}`, base));
    response.cookies.delete({ name: "diffly_gmail_oauth", path: "/api/integrations/gmail" });
    return response;
  };
  try {
    const { searchParams } = request.nextUrl;
    const state = verify<{ uid: string; nonce: string; exp: number }>(searchParams.get("state") ?? "");
    const cookie = request.cookies.get("diffly_gmail_oauth")?.value;
    if (!state || !cookie || state.exp < Date.now() || !safeEqual(state.nonce, cookie)) return finish("expired");
    const user = (await db().doc(`users/${state.uid}`).get()).data() as UserProfile | undefined;
    if (!user?.active || user.role !== "ADMIN") return finish("denied");
    const code = searchParams.get("code");
    if (!code) return finish("denied");
    await connectGmail(code);
    return finish("connected");
  } catch (error) {
    if (!(error instanceof AppError)) console.error("[diffly] Gmail callback failed", error);
    return finish("failed");
  }
}
