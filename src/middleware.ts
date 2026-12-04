import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  ACCESS_COOKIE_NAME,
  isAccessGateEnabled,
  isPublicGatePath,
  verifyAccessToken,
} from "@/lib/accessGate";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_KEYS = 10_000;
const RATE_LIMITS = [
  { prefix: "/api/auth/unlock", limit: 5 },
  { prefix: "/api/hedge/submit", limit: 10 },
  { prefix: "/api/hedge/", limit: 10 },
  { prefix: "/api/", limit: 60 },
];
// Best-effort: counters live in this instance's memory, not shared across Vercel isolates/regions.
const rateWindows = new Map<string, { count: number; resetAt: number }>();

function rateLimit(request: NextRequest): NextResponse | null {
  const rule = RATE_LIMITS.find((r) => request.nextUrl.pathname.startsWith(r.prefix));
  if (!rule) return null;

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = `${ip}|${rule.prefix}`;
  const now = Date.now();
  let entry = rateWindows.get(key);
  if (!entry || entry.resetAt <= now) {
    rateWindows.delete(key);
    for (const [oldKey, old] of rateWindows) {
      if (old.resetAt > now && rateWindows.size < RATE_LIMIT_MAX_KEYS) break;
      rateWindows.delete(oldKey);
    }
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateWindows.set(key, entry);
  }

  entry.count += 1;
  if (entry.count <= rule.limit) return null;
  return NextResponse.json(
    { error: "Too many requests. Please retry in a minute." },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.ceil((entry.resetAt - now) / 1000)),
        "Cache-Control": "no-store",
      },
    }
  );
}

/**
 * Optional private-beta access gate for Solary.
 * Active ONLY when `SOLARY_ACCESS_CODE` is set in server environment variables.
 * Protects both UI pages and `/api/*` RPC/Jupiter endpoints from unauthorized access.
 * Rate-limits `/api/*` per client IP whether or not the gate is enabled.
 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const limited = rateLimit(request);
  if (limited) {
    return limited;
  }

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
