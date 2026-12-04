import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { analyzePortfolio } from "@/lib/quant";
import { NATIVE_SOL_MINT, WBTC_MINT } from "@/services/solana/constants";
import type * as PhoenixPerps from "@/services/solana/phoenixPerps";
import type { PerpPosition, PortfolioSnapshot } from "@/types/portfolio";

const PRED_WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const PERP_WALLET = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const JUPUSD = "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD";
const JLP = "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4";

// Balances of the prediction preset wallet (2026-12-03) plus a perp wallet holding SOL and JLP.
const chain = vi.hoisted(() => ({
  wallets: {} as Record<string, { lamports: number; tokens: Array<[string, number]> }>,
}));
chain.wallets[PRED_WALLET] = {
  lamports: 212_200_000,
  tokens: [
    [JUPUSD, 13046.85],
    [USDT, 10479.07],
  ],
};
chain.wallets[PERP_WALLET] = { lamports: 1_500_000_000, tokens: [[JLP, 20]] };

const phoenixStub = vi.hoisted(() => ({
  result: { positions: [], restingOrders: [], warnings: [] as string[] },
}));

vi.mock("@solana/web3.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@solana/web3.js")>();
  class Connection {
    async getBalance(owner: InstanceType<typeof actual.PublicKey>) {
      return chain.wallets[owner.toBase58()]?.lamports ?? 0;
    }
    async getParsedTokenAccountsByOwner(
      owner: InstanceType<typeof actual.PublicKey>,
      filter: { programId: InstanceType<typeof actual.PublicKey> }
    ) {
      if (filter.programId.toBase58() !== "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA") {
        return { value: [] };
      }
      const tokens = chain.wallets[owner.toBase58()]?.tokens ?? [];
      return {
        value: tokens.map(([mint, uiAmount]) => ({
          account: { data: { parsed: { info: { mint, tokenAmount: { uiAmount, decimals: 6 } } } } },
        })),
      };
    }
  }
  return { ...actual, Connection };
});

vi.mock("@/services/solana/jupiterPerps", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/jupiterPerps")>()),
  fetchJupiterPerpPositions: async () => [],
  fetchJupiterPerpRates: async () => [],
}));
vi.mock("@/services/solana/phoenixPerps", async (importOriginal) => ({
  ...(await importOriginal<typeof PhoenixPerps>()),
  fetchPhoenixPositions: async () => phoenixStub.result,
  fetchPhoenixCarryRates: async () => [],
}));
vi.mock("@/services/solana/jupiterPrediction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/jupiterPrediction")>()),
  fetchJupiterPredictionPositions: async () => ({ positions: [], restingOrders: [] }),
}));
vi.mock("@/services/solana/worldPrediction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/worldPrediction")>()),
  fetchWorldPredictionPositions: async () => [],
}));

let priceStatus = 200;
let priceCalls = 0;
let phoenixRoute: (path: string) => unknown = () => {
  throw new Error("no Phoenix route");
};

function routeFetch(url: string): Response {
  const u = new URL(url);
  if (u.origin === "https://api.jup.ag" && u.pathname === "/price/v3") {
    priceCalls += 1;
    if (priceStatus !== 200) return new Response("rate limited", { status: priceStatus });
    const usd: Record<string, number> = {
      [NATIVE_SOL_MINT]: 69.6 + priceCalls * 0.02,
      [USDC]: 1,
      [USDT]: 1,
      [JUPUSD]: 1,
      [JLP]: 4.5,
    };
    const ids = (u.searchParams.get("ids") ?? "").split(",");
    return new Response(
      JSON.stringify(Object.fromEntries(ids.map((m) => [m, { usdPrice: usd[m] }])))
    );
  }
  if (u.origin === "https://perp-api.phoenix.trade") {
    const body = phoenixRoute(u.pathname);
    return body instanceof Response ? body : new Response(JSON.stringify(body));
  }
  throw new Error(`unexpected request ${url}`);
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("ORBITFLARE_RPC_URL", "https://rpc.example.test");
  vi.stubEnv("JUPITER_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => routeFetch(url))
  );
  priceStatus = 200;
  priceCalls = 0;
  phoenixStub.result = { positions: [], restingOrders: [], warnings: [] };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function aggregate(wallets: string[]) {
  const { fetchAggregatedPortfolio } = await import("@/services/solana/aggregator");
  return fetchAggregatedPortfolio(wallets);
}

const perpEquity = (positions: PerpPosition[]) =>
  analyzePortfolio({
    wallets: [],
    isDemo: false,
    timestampIso: "2026-12-04T00:00:00.000Z",
    spotAssets: [],
    perpPositions: positions,
    predictionPositions: [],
    restingOrders: [],
    venueRates: [],
  } satisfies PortfolioSnapshot).perpEquityUsd;

describe("D1 spot survives a Jupiter Price API failure", () => {
  it.each([429, 500])(
    "keeps balances on HTTP %i: stablecoins at 1 USD, others unpriced",
    async (status) => {
      priceStatus = status;
      const { snapshot, warnings } = await aggregate([PRED_WALLET]);

      expect(analyzePortfolio(snapshot).trueNetWorthUsd).toBeGreaterThanOrEqual(
        13046.85 + 10479.07
      );
      const bySymbol = Object.fromEntries(snapshot.spotAssets.map((a) => [a.symbol, a]));
      expect(bySymbol.JupUSD).toMatchObject({
        priceUsd: 1,
        valueUsd: 13046.85,
        isStablecoin: true,
      });
      expect(bySymbol.USDT).toMatchObject({ priceUsd: 1, valueUsd: 10479.07 });
      expect(bySymbol.SOL).toMatchObject({ amount: 0.2122, valueUsd: 0, isUnpriced: true });
      expect(bySymbol.JupUSD?.isUnpriced).toBeUndefined();

      expect(warnings.some((w) => /price/i.test(w) && w.includes(String(status)))).toBe(true);
      expect(warnings.some((w) => /RPC/.test(w))).toBe(false);
    }
  );
});

describe("D2 one price per asset per snapshot", () => {
  it("prices SOL identically in every wallet with a single price call", async () => {
    const { snapshot } = await aggregate([PRED_WALLET, PERP_WALLET]);
    const sol = snapshot.spotAssets.filter((a) => a.symbol === "SOL");
    expect(sol.map((a) => a.walletAddress).sort()).toEqual([PRED_WALLET, PERP_WALLET].sort());
    expect(new Set(sol.map((a) => a.priceUsd)).size).toBe(1);
    expect(priceCalls).toBe(1);
  });
});

describe("D3 Jupiter maintenance margin from the venue's liquidation price", () => {
  const equityAtLiq = (p: PerpPosition) =>
    p.collateralUsd +
    (p.side === "LONG" ? 1 : -1) *
      p.sizeUsd *
      ((p.liquidationPrice - p.entryPrice) / p.entryPrice) -
    p.accruedFeeUsd;

  it("matches the equity left at the venue liquidation price (BTC short capture, 2026-12-03)", async () => {
    const { parseJupiterPerpPosition } = await import("@/services/solana/jupiterPerps");
    const p = parseJupiterPerpPosition(
      {
        positionPubkey: "3EidUibDfbrHCShPjk5R73uxqUaiBYe1fXdqGcBspGcH",
        marketMint: WBTC_MINT,
        side: "short",
        sizeUsdDelta: "1096811106",
        collateralUsd: "182805087",
        entryPrice: "55741.72",
        markPrice: "53777.80",
        liquidationPrice: "64877.03",
        pnlBeforeFees: "38643363",
        borrowFees: "91215",
        openFees: "658087",
        closeFees: "658087",
      },
      PERP_WALLET,
      []
    )!;
    expect(p.maintenanceMarginUsd).toBeGreaterThan(0);
    expect(Math.abs(p.maintenanceMarginUsd / equityAtLiq(p) - 1)).toBeLessThan(0.05);
    expect(p.maintenanceMarginUsd).toBeLessThan(p.sizeUsd * 0.005);
  });

  it("derives it with the right sign for a long", async () => {
    const { parseJupiterPerpPosition } = await import("@/services/solana/jupiterPerps");
    const p = parseJupiterPerpPosition(
      {
        positionPubkey: "long",
        marketMint: NATIVE_SOL_MINT,
        side: "long",
        sizeUsdDelta: "1000000000",
        collateralUsd: "100000000",
        entryPrice: "100",
        markPrice: "100",
        liquidationPrice: "90.29",
        borrowFees: "500000",
      },
      PERP_WALLET,
      []
    )!;
    expect(p.maintenanceMarginUsd).toBeCloseTo(2.4, 6);
  });
});

// Raw `perp-api.phoenix.trade` shapes, trimmed from the 2026-12-03 captures.
const amt = (ui: number, decimals = 6) => ({
  value: Math.round(ui * 10 ** decimals),
  decimals,
  ui: ui.toFixed(decimals),
});
const posMargin = (positionValue: number, liquidationPrice: number) => ({
  positionValue: amt(positionValue),
  positionInitialMargin: amt(Math.abs(positionValue) / 20),
  initialMargin: amt(Math.abs(positionValue) / 20),
  maintenanceMargin: amt(Math.abs(positionValue) / 40),
  backstopMargin: amt(0),
  limitOrderMargin: amt(0),
  liquidationPrice: amt(liquidationPrice, 4),
});
const subMargin = (portfolioValue: number, positions: Record<string, unknown>) => {
  const zero = amt(0);
  return {
    effectiveCollateral: amt(portfolioValue),
    effectiveCollateralForWithdrawals: amt(portfolioValue),
    withdrawableQuoteCollateral: zero,
    lockedDepositRemaining: zero,
    unrealizedPnl: zero,
    discountedUnrealizedPnl: zero,
    unsettledFundingOwed: zero,
    accumulatedFunding: zero,
    portfolioValue: amt(portfolioValue),
    maintenanceMargin: zero,
    cancelMargin: zero,
    initialMargin: zero,
    initialMarginForWithdrawals: zero,
    riskState: "healthy",
    riskTier: "safe",
    positions,
  };
};
const position = (symbol: string, lots: number, entry: number, virtualQuoteLots: number) => ({
  symbol,
  positionSequenceNumber: "1",
  basePositionLots: String(lots),
  entryPriceTicks: "0",
  entryPriceUsd: String(entry),
  virtualQuotePositionLots: String(virtualQuoteLots),
  unsettledFundingQuoteLots: "0",
  accumulatedFundingQuoteLots: "0",
  takeProfitTriggers: [],
  stopLossTriggers: [],
  conditionalTakeProfitTriggers: [],
  conditionalStopLossTriggers: [],
});
const traderState = (
  authority: string,
  collateral: number,
  margin: unknown,
  positions: unknown[]
) => ({
  authority,
  traderPdaIndex: 0,
  slot: 477127714,
  slotIndex: 416,
  snapshot: {
    version: 1,
    capabilities: {
      flags: 62,
      state: "cold",
      capabilities: {
        placeLimitOrder: { immediate: false, viaColdActivation: true },
        placeMarketOrder: { immediate: true },
        riskIncreasingTrade: { immediate: true },
        riskReducingTrade: { immediate: true },
        depositCollateral: { immediate: true },
        withdrawCollateral: { immediate: true },
      },
    },
    makerFeeOverrideMultiplier: 0.9,
    takerFeeOverrideMultiplier: 0.9,
    subaccounts: [
      {
        subaccountIndex: 0,
        sequence: 0,
        collateral: String(collateral * 1e6),
        margin,
        positions,
        orders: [],
      },
    ],
  },
});
const market = (symbol: string, baseLotsDecimals: number) => ({
  symbol,
  assetId: 0,
  marketStatus: "active",
  marketPubkey: "71Si24E4uc3oCaPbPZTozC1ptSNNqygjjebxSmErSsC2",
  splinePubkey: "EVhkquLbfm5rDRXtZu9FoyDSXX5mYq2EYU6yD8zfKEqM",
  tickSize: 100,
  baseLotsDecimals,
  takerFee: 0.00035,
  makerFee: 0.00005,
  leverageTiers: [
    {
      maxLeverage: 25,
      maxSizeBaseLots: 32164684,
      limitOrderRiskFactor: 100,
      limitOrderRiskFactorBps: 10000,
    },
  ],
  riskFactors: {
    maintenance: 50,
    maintenanceBps: 5000,
    backstop: 20,
    backstopBps: 2000,
    highRisk: 10,
    highRiskBps: 1000,
    upnl: 100,
    upnlBps: 10000,
    upnlForWithdrawals: 70,
    upnlForWithdrawalsBps: 7000,
    cancelOrder: 75,
    cancelOrderBps: 7500,
  },
  fundingIntervalSeconds: 3600,
  fundingPeriodSeconds: 28800,
  maxFundingRatePerInterval: 1442,
  maxFundingRatePerIntervalPercentage: 0.2,
  openInterestCapBaseLots: "32164684",
  maxLiquidationSizeBaseLots: "500000",
  isolatedOnly: false,
});

// Deposit $1,000: ETH long 5 @ 1,600 marked 2,000 (+$2,000), BTC short 0.1 @ 81,000 marked
// 100,000 (-$1,900). Winners' PnL ($2,000) exceeds portfolioValue ($1,100).
const HEDGED_STATE = traderState(
  PERP_WALLET,
  1000,
  subMargin(1100, { ETH: posMargin(10000, 1820), BTC: posMargin(-10000, 109000) }),
  [position("ETH", 5000, 1600, -8_000_000_000), position("BTC", -1000, 81000, 8_100_000_000)]
);
// SOL long 1 @ 70 marked 70.5 plus a residual position on a market missing from the config.
const DELISTED_STATE = traderState(
  PRED_WALLET,
  50,
  subMargin(50.5, { SOL: posMargin(70.5, 40), OLD: posMargin(10, 1) }),
  [position("SOL", 100, 70, -70_000_000), position("OLD", 1000, 10, -10_000_000)]
);
const MARKETS = [market("SOL", 2), market("ETH", 3), market("BTC", 4)];

async function phoenixReader(marketsStatus: () => number) {
  phoenixRoute = (path) => {
    if (path === "/v1/view/exchange/markets") {
      const status = marketsStatus();
      return status === 200 ? MARKETS : new Response("upstream error", { status });
    }
    if (path === `/v1/trader/state/${PERP_WALLET}`) return HEDGED_STATE;
    if (path === `/v1/trader/state/${PRED_WALLET}`) return DELISTED_STATE;
    throw new Error(`unexpected Phoenix path ${path}`);
  };
  return vi.importActual<typeof PhoenixPerps>("@/services/solana/phoenixPerps");
}

describe("D4 Phoenix reader robustness", () => {
  it("skips a position missing from the markets list with a warning and keeps the others", async () => {
    const { fetchPhoenixPositions } = await phoenixReader(() => 200);
    const { positions, warnings } = await fetchPhoenixPositions(PRED_WALLET, []);
    expect(positions.map((p) => p.asset)).toEqual(["SOL"]);
    expect(positions[0]?.sizeUsd).toBeCloseTo(70.5, 6);
    expect(warnings.join(" ")).toMatch(/OLD/);
    expect(perpEquity(positions)).toBeCloseTo(50.5, 6);
  });

  it("turns a markets failure into a warning instead of rejecting, using the last known config", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let status = 200;
    const { fetchPhoenixPositions } = await phoenixReader(() => status);
    await fetchPhoenixPositions(PERP_WALLET, []);

    vi.setSystemTime(Date.now() + 11 * 60_000);
    status = 500;
    const { positions, warnings } = await fetchPhoenixPositions(PERP_WALLET, []);
    expect(positions.map((p) => p.asset).sort()).toEqual(["BTC", "ETH"]);
    expect(warnings.join(" ")).toMatch(/market/i);
  });

  it("resolves with a warning when the markets call fails on a cold start", async () => {
    const { fetchPhoenixPositions } = await phoenixReader(() => 503);
    const result = await fetchPhoenixPositions(PERP_WALLET, []);
    expect(result.warnings.join(" ")).toMatch(/market/i);
    // Positions cannot be sized without lot decimals, but the account's equity is still known.
    expect(result.positions).toEqual([]);
    expect(result.restingOrders).toHaveLength(1);
    expect(result.restingOrders[0]?.label).toBe("Phoenix account equity (positions unavailable)");
    expect(result.restingOrders[0]?.lockedUsd).toBeCloseTo(1100, 2);
  });

  it("keeps summed equity at portfolioValue when winners' PnL exceeds it", async () => {
    const { fetchPhoenixPositions } = await phoenixReader(() => 200);
    const { positions } = await fetchPhoenixPositions(PERP_WALLET, []);
    const bySymbol = Object.fromEntries(positions.map((p) => [p.asset, p]));
    expect(bySymbol.ETH?.unrealizedPnlUsd).toBeCloseTo(2000, 6);
    expect(bySymbol.BTC?.unrealizedPnlUsd).toBeCloseTo(-1900, 6);
    expect(Math.abs(perpEquity(positions) / 1100 - 1)).toBeLessThan(0.01);
    expect(positions.reduce((s, p) => s + p.collateralUsd, 0)).toBeCloseTo(1000, 6);
  });

  it("surfaces reader warnings in the aggregated response", async () => {
    phoenixStub.result = {
      positions: [],
      restingOrders: [],
      warnings: ["market config missing for OLD: positions skipped"],
    };
    const { warnings } = await aggregate([PERP_WALLET]);
    expect(warnings).toContain(
      "Phoenix Perps (Hdf9…): market config missing for OLD: positions skipped"
    );
  });
});
