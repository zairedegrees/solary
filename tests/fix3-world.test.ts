import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { analyzePredictionPosition } from "@/lib/quant/metrics";
import { USDC_MINT, WORLD_CASH_MINT } from "@/services/solana/constants";
import type { PerpPosition, PredictionPosition } from "@/types/portfolio";

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const WORLD_URL = `https://api.world.xyz/api/v1/positions?wallet=${WALLET}`;

// Fixture built from the documented response shape (docs.world.xyz/api/portfolio/positions.md
// and recipes/track-positions.md), not a live capture: size and *Usd are 6-decimal base units,
// prices are in [0, 1], an unquoted market omits markPrice, marketValueUsd and the PnL fields.
const DOCUMENTED_RESPONSE = {
  positions: [
    {
      marketTicker: "BTC-ABOVE-100K-DEC31",
      eventTicker: "BTC-ABOVE-100K",
      marketTitle: "Bitcoin above $100,000 on Dec 31",
      shortTitle: "BTC",
      outcome: "yes",
      outcomeMint: "YesMint1111111111111111111111111111111111111",
      settlementMint: WORLD_CASH_MINT,
      size: "250000000",
      avgEntryPrice: "0.4",
      costBasisUsd: "100000000",
      markPrice: "0.62",
      marketValueUsd: "155000000",
      unrealizedPnlUsd: "55000000",
      unrealizedPnlPercent: "55",
      status: "active",
      imageUrl: null,
    },
    {
      marketTicker: "NBA-LAL-BOS-LAL",
      eventTicker: "NBA-LAL-BOS",
      marketTitle: "Lakers beat the Celtics",
      shortTitle: "NBA",
      outcome: "no",
      outcomeMint: "NoMint11111111111111111111111111111111111111",
      settlementMint: WORLD_CASH_MINT,
      size: "40000000",
      avgEntryPrice: "0.35",
      costBasisUsd: "14000000",
      status: "inactive",
    },
  ],
};

let worldResponse: () => Response = () => new Response(JSON.stringify(DOCUMENTED_RESPONSE));
const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
  if (url.startsWith("https://api.world.xyz/")) return worldResponse();
  throw new Error(`unexpected request ${url}`);
});

const jupPred: PredictionPosition = {
  id: "jup-pred-1",
  walletAddress: WALLET,
  venue: "jupiter-prediction",
  marketId: "POLY-1",
  question: "Fed cuts in March",
  category: "economics",
  outcome: "YES",
  shares: 10,
  avgEntryPrice: 0.3,
  markPrice: 0.4,
  resolutionDateIso: null,
  status: "open",
};
const jupPerp = { id: "jup-perp-1", venue: "jupiter", asset: "SOL" } as PerpPosition;

vi.mock("@/services/solana/rpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/rpc")>()),
  fetchWalletBalances: async () => new Map([[USDC_MINT, 100]]),
  fetchTokenPricesUsd: async () => ({ [USDC_MINT]: 1 }),
}));
vi.mock("@/services/solana/jupiterPerps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/jupiterPerps")>()),
  fetchJupiterPerpPositions: async () => [jupPerp],
  fetchJupiterPerpRates: async () => [],
}));
vi.mock("@/services/solana/phoenixPerps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/phoenixPerps")>()),
  fetchPhoenixPositions: async () => ({ positions: [], restingOrders: [], warnings: [] }),
  fetchPhoenixCarryRates: async () => [],
}));
vi.mock("@/services/solana/jupiterPrediction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/jupiterPrediction")>()),
  fetchJupiterPredictionPositions: async () => ({ positions: [jupPred], restingOrders: [] }),
}));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("ORBITFLARE_RPC_URL", "https://rpc.example.test");
  vi.stubEnv("JUPITER_API_KEY", "test-key");
  vi.stubEnv("WORLD_API_KEY", "test-world-key");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  worldResponse = () => new Response(JSON.stringify(DOCUMENTED_RESPONSE));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function worldPositions() {
  const { fetchWorldPredictionPositions } = await import("@/services/solana/worldPrediction");
  return fetchWorldPredictionPositions(WALLET);
}

async function aggregate() {
  const { fetchAggregatedPortfolio } = await import("@/services/solana/aggregator");
  return fetchAggregatedPortfolio([WALLET]);
}

describe("X1 World positions map into the prediction model (documented shape)", () => {
  it("calls only GET /api/v1/positions with the x-api-key header", async () => {
    await worldPositions();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(WORLD_URL);
    expect(new Headers(init?.headers).get("x-api-key")).toBe("test-world-key");
  });

  it("divides base units by 1,000,000 and keeps the documented cost basis and mark value", async () => {
    const [quoted] = await worldPositions();
    expect(quoted).toMatchObject({
      venue: "world",
      walletAddress: WALLET,
      marketId: "BTC-ABOVE-100K-DEC31",
      question: "Bitcoin above $100,000 on Dec 31",
      outcome: "YES",
      shares: 250,
      avgEntryPrice: 0.4,
      markPrice: 0.62,
      status: "open",
      correlatedAsset: "BTC",
      correlationBeta: 1,
    });
    const a = analyzePredictionPosition(quoted!);
    expect(a.costBasisUsd).toBeCloseTo(100, 9);
    expect(a.markValueUsd).toBeCloseTo(155, 9);
    expect(a.truePnlUsd).toBeCloseTo(55, 9);
  });

  it("maps outcome no to NO and carries an unquoted market at cost, never at an invented mark", async () => {
    const [, unquoted] = await worldPositions();
    expect(unquoted).toMatchObject({ outcome: "NO", shares: 40, avgEntryPrice: 0.35 });
    expect(unquoted!.markPrice).toBe(0.35);
    const a = analyzePredictionPosition(unquoted!);
    expect(a.costBasisUsd).toBeCloseTo(14, 9);
    expect(a.markValueUsd).toBeCloseTo(14, 9);
    expect(a.truePnlUsd).toBeCloseTo(0, 9);
  });

  it("drops the dead registry and on-chain scan code", () => {
    const src = readFileSync("src/services/solana/worldPrediction.ts", "utf8");
    expect(src).not.toMatch(/\/v1\/markets|WORLD_PUBLIC_MARKETS|getParsedTokenAccountsByOwner/);
  });
});

describe("X2 World key is optional and failures stay isolated", () => {
  it.each([undefined, ""])("without a key (%j) makes no call and adds no warning", async (key) => {
    vi.stubEnv("WORLD_API_KEY", key);
    expect(await worldPositions()).toEqual([]);
    const { snapshot, warnings } = await aggregate();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warnings).toEqual([]);
    expect(snapshot.predictionPositions).toEqual([jupPred]);
  });

  it.each([
    [
      "401",
      () => new Response(JSON.stringify({ code: "unauthorized", msg: "x" }), { status: 401 }),
    ],
    ["403", () => new Response(JSON.stringify({ code: "forbidden", msg: "x" }), { status: 403 })],
    ["429", () => new Response("rate limited", { status: 429 })],
    ["non-JSON 200", () => new Response("<!DOCTYPE html><html></html>", { status: 200 })],
  ])("with a key, a %s answer yields one World warning and keeps the rest", async (_, res) => {
    worldResponse = res;
    const { snapshot, warnings } = await aggregate();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/World/);
    expect(snapshot.spotAssets.map((s) => s.symbol)).toEqual(["USDC"]);
    expect(snapshot.perpPositions).toEqual([jupPerp]);
    expect(snapshot.predictionPositions).toEqual([jupPred]);
  });
});

describe("X3 WORLD_API_KEY config", () => {
  it("is optional in the server env and parsed when present", async () => {
    const { getServerEnv } = await import("@/lib/env");
    const base = { ORBITFLARE_RPC_URL: "https://rpc.example.test", JUPITER_API_KEY: "k" };
    expect(getServerEnv(base).WORLD_API_KEY).toBeUndefined();
    expect(getServerEnv({ ...base, WORLD_API_KEY: "" }).WORLD_API_KEY).toBeUndefined();
    expect(getServerEnv({ ...base, WORLD_API_KEY: "w" }).WORLD_API_KEY).toBe("w");
  });

  it("is documented in .env.example without a NEXT_PUBLIC_ prefix", () => {
    const example = readFileSync(".env.example", "utf8");
    expect(example).toMatch(/^WORLD_API_KEY=/m);
    expect(example).not.toMatch(/NEXT_PUBLIC_WORLD/);
  });
});
