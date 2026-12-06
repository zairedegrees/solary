export const ACCESS_COOKIE_NAME = "solary_access";
export const ACCESS_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const TOKEN_DOMAIN_SEPARATOR = "solary-private-beta-gate-v1";

/**
 * Checks whether the optional private-beta access gate is enabled via server env.
 * When `SOLARY_ACCESS_CODE` is unset or empty, the app remains publicly accessible.
 *
 * @param env - Environment map (defaults to `process.env`).
 * @returns True if an access code is configured.
 */
export function isAccessGateEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env.SOLARY_ACCESS_CODE ?? "").trim().length > 0;
}

/**
 * Constant-time UTF-8 string comparison safe for both Edge Runtime and Node.js.
 *
 * @param left - First string to compare.
 * @param right - Second string to compare.
 * @returns True iff both strings contain identical bytes.
 */
export function constantTimeEqual(left: string, right: string): boolean {
  // WHY: Constant-time comparison compatible with the Edge Runtime (no dependency on node:crypto)
  // to avoid any timing leak when checking the code or the HMAC token.
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  const maxLength = Math.max(leftBytes.length, rightBytes.length);

  let diff = leftBytes.length ^ rightBytes.length;
  for (let i = 0; i < maxLength; i += 1) {
    const a = leftBytes[i] ?? 0;
    const b = rightBytes[i] ?? 0;
    diff |= a ^ b;
  }

  return diff === 0;
}

/**
 * Computes a deterministic HMAC-SHA256 session cookie token derived from the access code.
 * Never stores the plaintext access code inside browser cookies.
 *
 * @param secret - Server-side `SOLARY_ACCESS_CODE` value.
 * @returns Hex-encoded HMAC-SHA256 digest.
 */
export async function computeAccessToken(secret: string): Promise<string> {
  const cleanSecret = secret.trim();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(cleanSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(TOKEN_DOMAIN_SEPARATOR));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Verifies a user-submitted access code against the configured server secret.
 *
 * @param inputCode - Raw code entered by the user.
 * @param expectedSecret - Configured `SOLARY_ACCESS_CODE`.
 * @returns True if the code matches.
 */
export function verifyAccessCode(inputCode: string, expectedSecret: string): boolean {
  const cleanInput = inputCode.trim();
  const cleanSecret = expectedSecret.trim();
  if (!cleanInput || !cleanSecret) {
    return false;
  }
  return constantTimeEqual(cleanInput, cleanSecret);
}

/**
 * Validates the signed `solary_access` cookie token in middleware or route handlers.
 *
 * @param cookieValue - Value read from the request cookie.
 * @param expectedSecret - Configured `SOLARY_ACCESS_CODE`.
 * @returns True if the cookie matches the expected HMAC digest.
 */
export async function verifyAccessToken(
  cookieValue: string | undefined,
  expectedSecret: string
): Promise<boolean> {
  const cleanCookie = (cookieValue ?? "").trim();
  const cleanSecret = expectedSecret.trim();
  if (!cleanCookie || !cleanSecret) {
    return false;
  }
  const expectedToken = await computeAccessToken(cleanSecret);
  return constantTimeEqual(cleanCookie, expectedToken);
}

/**
 * Determines whether a request pathname must bypass the private-beta access gate.
 *
 * @param pathname - URL pathname from the incoming request.
 * @returns True if the path is publicly accessible even when the gate is active.
 */
export function isPublicGatePath(pathname: string): boolean {
  if (
    pathname === "/unlock" ||
    pathname === "/api/auth/unlock" ||
    pathname === "/icon.svg" ||
    pathname === "/favicon.svg" ||
    pathname === "/opengraph-image.png" ||
    pathname === "/manifest.json" ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt"
  ) {
    return true;
  }
  return pathname.startsWith("/_next/");
}

/**
 * Sanitizes post-unlock redirect targets to prevent open-redirect vulnerabilities.
 *
 * @param rawNext - Optional `next` query string value.
 * @returns Safe relative internal path (defaults to `/`).
 */
export function sanitizeReturnPath(rawNext: string | null | undefined): string {
  if (!rawNext) {
    return "/";
  }
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) {
    return "/";
  }
  // WHY: Browsers read "\" as "/" and ignore tab/CR/LF: we resolve it the same way.
  const base = new URL("https://solary.invalid");
  let url: URL;
  try {
    url = new URL(trimmed, base);
  } catch {
    return "/";
  }
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (url.origin !== base.origin || path.startsWith("//") || url.pathname.startsWith("/unlock")) {
    return "/";
  }
  return path;
}
