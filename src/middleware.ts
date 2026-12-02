import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  ACCESS_COOKIE_NAME,
  isAccessGateEnabled,
  isPublicGatePath,
  verifyAccessToken,
} from "@/lib/accessGate";

/**
 * Optional private-beta access gate for Solary.
 * Active ONLY when `SOLARY_ACCESS_CODE` is set in server environment variables.
 * Protects both UI pages and `/api/*` RPC/Jupiter endpoints from unauthorized access.
 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  if (!isAccessGateEnabled(process.env)) {
    return NextResponse.next();
  }

  const secret = (process.env.SOLARY_ACCESS_CODE ?? "").trim();
  const { pathname, search } = request.nextUrl;
  const cookieValue = request.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const isAuthorized = await verifyAccessToken(cookieValue, secret);

  if (pathname === "/unlock" && isAuthorized) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (isPublicGatePath(pathname) || isAuthorized) {
    return NextResponse.next();
  }

  // POURQUOI: Bloquer directement les endpoints /api/* en 401 JSON pour protéger
  // le quota OrbitFlare (50 RPS) et la clé API Jupiter pendant la bêta privée.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Private preview access code required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const unlockUrl = new URL("/unlock", request.url);
  if (pathname !== "/") {
    unlockUrl.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(unlockUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
