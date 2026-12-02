import { describe, expect, it } from "vitest";

import { getServerEnv, getServerEnvStatus } from "@/lib/env";

describe("server environment validation", () => {
  it("parses valid server credentials and defaults Phoenix API URL", () => {
    const parsed = getServerEnv({
      ORBITFLARE_RPC_URL: "https://fra.orbitflare.example/rpc",
      JUPITER_API_KEY: "test-jup-key",
    });

    expect(parsed.ORBITFLARE_RPC_URL).toBe("https://fra.orbitflare.example/rpc");
    expect(parsed.JUPITER_API_KEY).toBe("test-jup-key");
    expect(parsed.PHOENIX_API_URL).toBe("https://perp-api.phoenix.trade");
  });

  it("throws a clear error when required credentials are missing", () => {
    expect(() => getServerEnv({})).toThrowError(/Invalid Solary server environment configuration/);
  });

  it("reports readiness booleans without exposing secret values", () => {
    const status = getServerEnvStatus({
      ORBITFLARE_RPC_URL: "https://fra.orbitflare.example/rpc",
      JUPITER_API_KEY: "",
    });

    expect(status).toEqual({
      hasOrbitFlareRpc: true,
      hasJupiterApiKey: false,
      phoenixApiUrl: "https://perp-api.phoenix.trade",
    });
  });
});
