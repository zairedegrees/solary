import { NextResponse } from "next/server";
import { z } from "zod";

import {
  ACCESS_COOKIE_MAX_AGE_SECONDS,
  ACCESS_COOKIE_NAME,
  computeAccessToken,
  isAccessGateEnabled,
  verifyAccessCode,
} from "@/lib/accessGate";

const unlockBodySchema = z.object({
  code: z.string().trim().min(1, "Access code is required").max(128),
});

/**
 * POST /api/auth/unlock
 * Validates the private-beta access code and issues an HttpOnly HMAC session cookie.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!isAccessGateEnabled(process.env)) {
    return NextResponse.json({ ok: true, gateEnabled: false });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = unlockBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter an access code." }, { status: 400 });
  }

  const secret = (process.env.SOLARY_ACCESS_CODE ?? "").trim();
  if (!verifyAccessCode(parsed.data.code, secret)) {
    return NextResponse.json(
      { error: "Invalid access code. Please check with the Solary team." },
      { status: 401 }
    );
  }

  const token = await computeAccessToken(secret);
  const response = NextResponse.json({ ok: true, gateEnabled: true });

  response.cookies.set({
    name: ACCESS_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE_SECONDS,
  });

  return response;
}

/**
 * DELETE /api/auth/unlock
 * Clears the private-beta access cookie to lock the session again.
 */
export async function DELETE(): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ACCESS_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
