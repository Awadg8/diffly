import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/server/api";
import { safeEqual } from "@/lib/server/crypto";
import { syncGmail } from "@/lib/server/gmail/sync";

export const maxDuration = 300;

/** Called by an external scheduler with "Authorization: Bearer {CRON_SECRET}". */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await syncGmail());
  } catch (error) {
    return errorResponse(error);
  }
}
