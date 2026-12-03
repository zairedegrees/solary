import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { analyzePortfolio } from "@/lib/quant";
import { fetchPhoenixPositions } from "@/services/solana/phoenixPerps";
import type { PerpPosition, VenueCarryRate } from "@/types/portfolio";

// Fixtures trimmed from raw `perp-api.phoenix.trade` captures (2026-12-03).
const CROSS_WALLET = "1imt7zeK3mE17dvdfztuEDhfoCUwnK8RVcjRzxnXLba";
const RETAIL_WALLET = "9o1xKkKWLdkJpUGKAidqajyfs2yWEZC3rMdgWVbErv78";

const amt = (ui: string, decimals = 6) => ({
  value: Math.round(Number(ui) * 10 ** decimals),
  decimals,
  ui,
});

const positionMargin = (
  positionValue: string,
  initialMargin: string,
  liquidationPrice: string
) => ({
  positionValue: amt(positionValue),
  positionInitialMargin: amt(initialMargin),
  initialMargin: amt(initialMargin),
  maintenanceMargin: amt((Number(initialMargin) / 2).toFixed(6)),
  backstopMargin: amt("0.000000"),
  limitOrderMargin: amt("0.000000"),
  liquidationPrice: amt(liquidationPrice, 4),
});

const subMargin = (
  collateral: string,
  unrealizedPnl: string,
  positions: Record<string, unknown>
) => {
  const portfolioValue = (Number(collateral) + Number(unrealizedPnl)).toFixed(6);
  return {
    effectiveCollateral: amt(portfolioValue),
    effectiveCollateralForWithdrawals: amt(portfolioValue),
    withdrawableQuoteCollateral: amt("0.000000"),
    lockedDepositRemaining: amt("0.000000"),
    unrealizedPnl: amt(unrealizedPnl),
    discountedUnrealizedPnl: amt(unrealizedPnl),
    unsettledFundingOwed: amt("0.000000"),
    accumulatedFunding: amt("0.000000"),
    portfolioValue: amt(portfolioValue),
    maintenanceMargin: amt("0.000000"),
    cancelMargin: amt("0.000000"),
    initialMargin: amt("0.000000"),
    initialMarginForWithdrawals: amt("0.000000"),
    riskState: "healthy",
    riskTier: "safe",
    positions,
  };
};

const position = (
  symbol: string,
  basePositionLots: string,
  entryPriceUsd: string,
  virtualQuotePositionLots: string,
  accumulatedFundingQuoteLots: string
) => ({
  symbol,
  positionSequenceNumber: "1",
  basePositionLots,
  entryPriceTicks: "0",
  entryPriceUsd,
  virtualQuotePositionLots,
  unsettledFundingQuoteLots: "0",
  accumulatedFundingQuoteLots,
  takeProfitTriggers: [],
  stopLossTriggers: [],
  conditionalTakeProfitTriggers: [],
  conditionalStopLossTriggers: [],
});

const traderState = (
  authority: string,
  collateralLots: string,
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
        collateral: collateralLots,
        margin,
        positions,
        orders: [],
      },
    ],
  },
});

// Cross-margin trader trimmed to 5 of its 69 positions. Collateral lowered to $40,000 and
// portfolioValue recomputed with Phoenix's formula (collateral + Σ positionValue + virtualQuote).
const CROSS_STATE = traderState(
  CROSS_WALLET,
  "40000000000",
  subMargin("40000.000000", "-28346.286924", {
    BTC: positionMargin("-1047.929800", "26.198245", "16058913.0000"),
    ETH: positionMargin("44374.500000", "1774.980000", "-1"),
    LLY: positionMargin("-33410.400000", "3341.040000", "13867.4000"),
    SOL: positionMargin("-2229.915000", "89.196600", "9684.5700"),
    kBONK: positionMargin("34358.000000", "3435.800000", "-1"),
  }),
  [
    position("BTC", "-194", "53734", "1042439600", "12998"),
    position("ETH", "27000", "2288.1", "-61779104000", "-433998000"),
    position("LLY", "-240000", "1406.2", "33751008480", "179280000"),
    position("SOL", "-3163", "71.83", "2272239496", "517344776"),
    position("kBONK", "164000", "0.002785", "-45677125700", "1174732000"),
  ]
);

// Isolated subaccount of a retail trader, unmodified (0.90 SOL long, collateral 2.678828).
const RETAIL_STATE = traderState(
  RETAIL_WALLET,
  "2678828",
  subMargin("2.678828", "-0.225000", { SOL: positionMargin("62.550000", "2.502000", "68.1300") }),
  [position("SOL", "90", "69.75", "-62775000", "0")]
);

const SOL_MARKET = {
  symbol: "SOL",
  assetId: 0,
  marketStatus: "active",
  marketPubkey: "71Si24E4uc3oCaPbPZTozC1ptSNNqygjjebxSmErSsC2",
  splinePubkey: "EVhkquLbfm5rDRXtZu9FoyDSXX5mYq2EYU6yD8zfKEqM",
  tickSize: 100,
  baseLotsDecimals: 2,
  takerFee: 0.00035,
  makerFee: 0.00005,
  leverageTiers: [
    {
      maxLeverage: 25.0,
      maxSizeBaseLots: 32164684,
      limitOrderRiskFactor: 100.0,
      limitOrderRiskFactorBps: 10000,
    },
  ],
  riskFactors: {
    maintenance: 50.0,
    maintenanceBps: 5000,
    backstop: 20.0,
    backstopBps: 2000,
    highRisk: 10.0,
    highRiskBps: 1000,
    upnl: 100.0,
    upnlBps: 10000,
    upnlForWithdrawals: 70.0,
    upnlForWithdrawalsBps: 7000,
    cancelOrder: 75.0,
    cancelOrderBps: 7500,
  },
  fundingIntervalSeconds: 3600,
  fundingPeriodSeconds: 28800,
  maxFundingRatePerInterval: 1442,
  maxFundingRatePerIntervalPercentage: 0.20775104451808096,
  openInterestCapBaseLots: "32164684",
  maxLiquidationSizeBaseLots: "500000",
  isolatedOnly: false,
};

const MARKETS = Object.entries({ SOL: 2, BTC: 4, ETH: 3, LLY: 4, kBONK: -2 }).map(
  ([symbol, baseLotsDecimals]) => ({ ...SOL_MARKET, symbol, baseLotsDecimals })
);

// Last hourly funding-overview points (stale marks: SOL 68.32, ETH 1614.7, BTC 52530).
const FUNDING_OVERVIEW: Record<string, { markPrice: string; fundingRate: string }> = {
  SOL: { markPrice: "68.320000000000", fundingRate: "0.117096018735" },
  BTC: { markPrice: "52530.000000000000", fundingRate: "0.091376356368" },
  ETH: { markPrice: "1614.700000000000", fundingRate: "0.123862017712" },
};

const RATES: VenueCarryRate[] = [];

function routePhoenixApi(url: string): unknown {
  const path = new URL(url).pathname;
  if (path === "/v1/view/exchange/markets") return MARKETS;
  if (path === `/v1/trader/state/${CROSS_WALLET}`) return CROSS_STATE;
  if (path === `/v1/trader/state/${RETAIL_WALLET}`) return RETAIL_STATE;
  const [, symbol] = path.match(/^\/v1\/funding\/overview\/(\w+)$/) ?? [];
  if (symbol) {
    return {
      marketId: 1,
      symbol,
      points: [
        { timestamp: 1796331600, fundingAmountPerUnit: "0.0008", ...FUNDING_OVERVIEW[symbol] },
      ],
    };
  }
  throw new Error(`unexpected Phoenix request ${url}`);
}

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(JSON.stringify(routePhoenixApi(url))))
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const bySymbol = (positions: PerpPosition[]) =>
  Object.fromEntries(positions.map((p) => [p.asset, p])) as Record<
    "BTC" | "ETH" | "LLY" | "SOL" | "kBONK",
    PerpPosition
  >;

const perpEquity = (positions: PerpPosition[]) =>
  analyzePortfolio({
    wallets: [],
    isDemo: false,
    timestampIso: "2026-12-03T00:00:00.000Z",
    spotAssets: [],
    perpPositions: positions,
    predictionPositions: [],
    restingOrders: [],
    venueRates: [],
  }).perpEquityUsd;

describe("Phoenix positions reader (raw trader-state fixtures)", () => {
  it("sizes shorts from |positionValue| and converts lots with each market's lot decimals", async () => {
    const { positions } = await fetchPhoenixPositions(CROSS_WALLET, RATES);
    const p = bySymbol(positions);

    expect(p.LLY.side).toBe("SHORT");
    expect(p.LLY.sizeUsd).toBeCloseTo(33410.4, 6);
    expect(p.LLY.markPrice).toBeCloseTo(1392.1, 6);
    expect(p.BTC.sizeUsd).toBeCloseTo(1047.9298, 6);
    expect(p.BTC.markPrice).toBeCloseTo(54017, 6);
    expect(p.SOL.sizeUsd).toBeCloseTo(2229.915, 6);
    expect(p.SOL.markPrice).toBeCloseTo(70.5, 6);
    expect(p.ETH.side).toBe("LONG");
    expect(p.ETH.markPrice).toBeCloseTo(1643.5, 6);
    expect(p.kBONK.markPrice).toBeCloseTo(0.002095, 9);
    expect(p.kBONK.sizeUsd).toBeCloseTo(34358, 6);
  });

  it("matches Phoenix unrealized PnL (positionValue + virtualQuotePosition)", async () => {
    const cross = bySymbol((await fetchPhoenixPositions(CROSS_WALLET, RATES)).positions);
    expect(cross.BTC.unrealizedPnlUsd).toBeCloseTo(-5.4902, 6);
    expect(cross.ETH.unrealizedPnlUsd).toBeCloseTo(-17404.604, 6);
    expect(cross.LLY.unrealizedPnlUsd).toBeCloseTo(340.60848, 6);
    expect(cross.SOL.unrealizedPnlUsd).toBeCloseTo(42.324496, 6);
    expect(cross.kBONK.unrealizedPnlUsd).toBeCloseTo(-11319.1257, 6);

    const retail = bySymbol((await fetchPhoenixPositions(RETAIL_WALLET, RATES)).positions).SOL;
    expect(retail.markPrice).toBeCloseTo(69.5, 6);
    expect(retail.sizeUsd).toBeCloseTo(62.55, 6);
    expect(retail.unrealizedPnlUsd).toBeCloseTo(-0.225, 6);
  });

  it("reports funding paid as a positive accrued fee and funding received as negative", async () => {
    const p = bySymbol((await fetchPhoenixPositions(CROSS_WALLET, RATES)).positions);
    expect(p.ETH.accruedFeeUsd).toBeCloseTo(433.998, 6);
    expect(p.SOL.accruedFeeUsd).toBeCloseTo(-517.344776, 6);
    expect(p.kBONK.accruedFeeUsd).toBeLessThan(0);
  });

  it("takes the mark from the trader snapshot whatever the funding-rates cache holds", async () => {
    const cold = bySymbol((await fetchPhoenixPositions(CROSS_WALLET, RATES)).positions);
    const warm = bySymbol((await fetchPhoenixPositions(CROSS_WALLET)).positions);
    for (const snapshot of [cold, warm]) {
      expect(snapshot.ETH.markPrice).toBeCloseTo(1643.5, 6);
      expect(snapshot.SOL.markPrice).toBeCloseTo(70.5, 6);
      expect(snapshot.BTC.markPrice).toBeCloseTo(54017, 6);
    }
  });

  it("allocates subaccount equity so summed perp equity equals Phoenix portfolioValue", async () => {
    const cross = (await fetchPhoenixPositions(CROSS_WALLET, RATES)).positions;
    expect(perpEquity(cross)).toBeCloseTo(11653.713076, 4);
    for (const p of cross) expect(p.collateralUsd).toBeGreaterThanOrEqual(0);

    const retail = (await fetchPhoenixPositions(RETAIL_WALLET, RATES)).positions;
    expect(bySymbol(retail).SOL.collateralUsd).toBeCloseTo(2.678828, 6);
    expect(perpEquity(retail)).toBeCloseTo(2.453828, 6);
  });
});
