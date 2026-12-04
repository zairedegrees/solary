import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as portfolioGet } from "@/app/api/portfolio/route";
import { analyzePortfolio, createPresetWorkspace, evaluatePlaybook } from "@/lib/quant";
import { fetchAggregatedPortfolio } from "@/services/solana/aggregator";
import type { PortfolioSnapshot, SpotAsset } from "@/types/portfolio";

vi.mock("@/services/solana/aggregator", () => ({
  fetchAggregatedPortfolio: vi.fn(async () => ({
    snapshot: {},
    warnings: [],
    rpcProvider: "orbitflare",
  })),
}));

const WALLET = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";

const spot = (symbol: string, valueUsd: number): SpotAsset => ({
  walletAddress: WALLET,
  mint: `${symbol}-mint`,
  symbol,
  amount: valueUsd,
  priceUsd: 1,
  valueUsd,
  isStablecoin: false,
});

const snapshotOf = (spotAssets: SpotAsset[]): PortfolioSnapshot => ({
  wallets: [WALLET],
  isDemo: false,
  timestampIso: "2026-12-04T00:00:00.000Z",
  spotAssets,
  perpPositions: [],
  predictionPositions: [],
  restingOrders: [],
  venueRates: [],
});

function phoenixPlans(spotAssets: SpotAsset[]) {
  const config = createPresetWorkspace("perp");
  config.hedgeRules.deltaNeutralizer = { ...config.hedgeRules.deltaNeutralizer, enabled: true };
  config.hedgeRules.varCapGuard = { id: "varCapGuard", enabled: true, threshold: 0.01 };
  const snapshot = snapshotOf(spotAssets);
  return evaluatePlaybook(analyzePortfolio(snapshot), config, [], snapshot).filter(
    (p) => p.kind === "phoenix_delta_hedge"
  );
}

describe("Phoenix hedge plans only target markets the app can trade", () => {
  it("hedges the largest tradable delta, not an unlisted token that happens to be bigger", () => {
    const plans = phoenixPlans([spot("JUP", 5_000), spot("SOL", 1_000)]);
    expect(plans.length).toBeGreaterThan(0);
    expect(plans.map((p) => p.targetAsset)).not.toContain("JUP");
    expect(plans.every((p) => p.linearOrder?.market === "SOL-PERP")).toBe(true);
  });

  it("offers no Phoenix order when nothing held is tradable there", () => {
    expect(phoenixPlans([spot("JUP", 5_000)])).toEqual([]);
  });
});

describe("/api/portfolio without live keys", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("answers 503 with setup guidance instead of an empty portfolio", async () => {
    vi.stubEnv("ORBITFLARE_RPC_URL", "");
    vi.stubEnv("JUPITER_API_KEY", "");
    vi.mocked(fetchAggregatedPortfolio).mockClear();

    const res = await portfolioGet(new NextRequest("http://localhost/api/portfolio?preset=hybrid"));

    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/\.env\.local.*Showcase/);
    expect(fetchAggregatedPortfolio).not.toHaveBeenCalled();
  });
});

describe("/api/portfolio cache policy", () => {
  beforeEach(() => {
    vi.stubEnv("ORBITFLARE_RPC_URL", "https://rpc.test");
    vi.stubEnv("JUPITER_API_KEY", "test-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  const cacheControl = async (query: string) =>
    (await portfolioGet(new NextRequest(`http://localhost/api/portfolio?${query}`))).headers.get(
      "Cache-Control"
    );

  it("lets the CDN serve a demo preset to every visitor", async () => {
    expect(await cacheControl("preset=hybrid")).toMatch(/public.*s-maxage=\d+/);
  });

  it("keeps a visitor's own wallets private", async () => {
    expect(await cacheControl(`wallets=${WALLET}`)).toMatch(/^private/);
  });
});
