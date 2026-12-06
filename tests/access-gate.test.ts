import { describe, expect, it } from "vitest";

import {
  computeAccessToken,
  isAccessGateEnabled,
  isPublicGatePath,
  sanitizeReturnPath,
  verifyAccessCode,
  verifyAccessToken,
} from "@/lib/accessGate";

describe("Private beta access gate", () => {
  it("stays disabled when SOLARY_ACCESS_CODE is unset or whitespace", () => {
    expect(isAccessGateEnabled({})).toBe(false);
    expect(isAccessGateEnabled({ SOLARY_ACCESS_CODE: "   " })).toBe(false);
    expect(isAccessGateEnabled({ SOLARY_ACCESS_CODE: "SOLARY-BETA" })).toBe(true);
  });

  it("verifies access codes in constant time with trim normalization", () => {
    expect(verifyAccessCode("SOLARY-BETA", "SOLARY-BETA")).toBe(true);
    expect(verifyAccessCode("  SOLARY-BETA  ", "SOLARY-BETA")).toBe(true);
    expect(verifyAccessCode("solary-beta", "SOLARY-BETA")).toBe(false);
    expect(verifyAccessCode("WRONG", "SOLARY-BETA")).toBe(false);
    expect(verifyAccessCode("", "SOLARY-BETA")).toBe(false);
  });

  it("derives and validates deterministic HMAC session tokens without leaking plaintext", async () => {
    const sampleCode = "preview-gate-demo";
    const token = await computeAccessToken(sampleCode);

    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(token).not.toContain(sampleCode);
    expect(await verifyAccessToken(token, sampleCode)).toBe(true);
    const flippedLast = token.endsWith("0") ? "1" : "0";
    expect(await verifyAccessToken(`${token.slice(0, -1)}${flippedLast}`, sampleCode)).toBe(false);
    expect(await verifyAccessToken(token, "other-demo-code")).toBe(false);
    expect(await verifyAccessToken(undefined, sampleCode)).toBe(false);
  });

  it("allows only unlock/static paths and blocks open redirects", () => {
    expect(isPublicGatePath("/unlock")).toBe(true);
    expect(isPublicGatePath("/api/auth/unlock")).toBe(true);
    expect(isPublicGatePath("/icon.svg")).toBe(true);
    expect(isPublicGatePath("/favicon.svg")).toBe(true);
    expect(isPublicGatePath("/opengraph-image.png")).toBe(true);
    expect(isPublicGatePath("/_next/static/chunk.js")).toBe(true);

    expect(isPublicGatePath("/")).toBe(false);
    expect(isPublicGatePath("/api/portfolio")).toBe(false);
    expect(isPublicGatePath("/api/hedge/build")).toBe(false);

    expect(sanitizeReturnPath("/")).toBe("/");
    expect(sanitizeReturnPath("/?tab=simulate")).toBe("/?tab=simulate");
    expect(sanitizeReturnPath("https://evil.example.com")).toBe("/");
    expect(sanitizeReturnPath("//evil.example.com")).toBe("/");
    expect(sanitizeReturnPath("/unlock")).toBe("/");
  });
});
