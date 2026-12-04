import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { GET as accountGet } from "@/app/api/hedge/phoenix-account/route";
import { analyzePortfolio } from "@/lib/quant";
import { readPhoenixAccountState } from "@/services/solana/hedgeBuilder";
import { fetchPhoenixPositions } from "@/services/solana/phoenixPerps";

// Shapes trimmed from raw `perp-api.phoenix.trade` trader-state captures (2026-12-03).
const IDLE_WALLET = "J7cQBzPGC68ePJj2NCS6uQdg5t9yLmQp4zvNmsCZNbrH";
const MIXED_WALLET = "9o1xKkKWLdkJpUGKAidqajyfs2yWEZC3rMdgWVbErv78";
const ORDERS_WALLET = "1imt7zeK3mE17dvdfztuEDhfoCUwnK8RVcjRzxnXLba";

const amt = (ui: string, decimals = 6) => ({
  value: Math.round(Number(ui) * 10 ** decimals),
  decimals,
  ui,
});

const solMargin = (positionValue: string, limitOrderMargin: string) => ({
  positionValue: amt(positionValue),
  positionInitialMargin: amt("2.502000"),
  initialMargin: amt("2.502000"),
  maintenanceMargin: amt("1.251000"),
  backstopMargin: amt("0.000000"),
  limitOrderMargin: amt(limitOrderMargin),
  liquidationPrice: amt("68.1300", 4),
});

const subMargin = (portfolioValue: string, positions: Record<string, unknown>) => ({
  effectiveCollateral: amt(portfolioValue),
  effectiveCollateralForWithdrawals: amt(portfolioValue),
  withdrawableQuoteCollateral: amt("0.000000"),
  lockedDepositRemaining: amt("0.000000"),
  unrealizedPnl: amt("0.000000"),
  discountedUnrealizedPnl: amt("0.000000"),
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
});

const solLong = {
  symbol: "SOL",
  positionSequenceNumber: "1",
  basePositionLots: "90",
  entryPriceTicks: "0",
  entryPriceUsd: "69.75",
  virtualQuotePositionLots: "-62775000",
  unsettledFundingQuoteLots: "0",
  accumulatedFundingQuoteLots: "0",
  takeProfitTriggers: [],
  stopLossTriggers: [],
  conditionalTakeProfitTriggers: [],
  conditionalStopLossTriggers: [],
};

const solLimitOrders = {
  symbol: "SOL",
  orders: [
    {
      orderSequenceNumber: "18446744073633456984",
      side: "bid",
      orderType: "limit",
      priceTicks: "6000",
      priceUsd: "60",
      sizeRemainingLots: "50",
      initialSizeLots: "50",
      reduceOnly: false,
      isStopLoss: false,
      isStopLossDirection: false,
      isConditionalOrder: false,
      status: "active",
    },
  ],
};

const traderState = (
  authority: string,
  portfolioValue: string,
  marginPositions: Record<string, unknown>,
  positions: unknown[],
  orders: unknown[]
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
        collateral: String(Math.round(Number(portfolioValue) * 1_000_000)),
        margin: subMargin(portfolioValue, marginPositions),
        positions,
        orders,
      },
    ],
  },
});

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

const STATES: Record<string, unknown> = {
  // Just deposited, nothing open: the whole collateral is idle.
  [IDLE_WALLET]: traderState(IDLE_WALLET, "500.000000", {}, [], []),
  // 0.90 SOL long plus a resting SOL limit order holding $1.00 of the same collateral.
  [MIXED_WALLET]: traderState(
    MIXED_WALLET,
    "2.453828",
    { SOL: solMargin("62.550000", "1.000000") },
    [solLong],
    [solLimitOrders]
  ),
  // No position, one resting order holding $30 of $100.
  [ORDERS_WALLET]: traderState(
    ORDERS_WALLET,
    "100.000000",
    { SOL: solMargin("0.000000", "30.000000") },
    [],
    [solLimitOrders]
  ),
};

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const path = new URL(url).pathname;
      if (path === "/v1/view/exchange/markets") {
        return new Response(JSON.stringify([SOL_MARKET]));
      }
      const wallet = path.match(/^\/v1\/trader\/state\/(\w+)$/)?.[1];
      if (wallet && STATES[wallet]) return new Response(JSON.stringify(STATES[wallet]));
      throw new Error(`unexpected Phoenix request ${url}`);
    })
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
});

async function phoenixNetWorth(wallet: string) {
  const { positions, restingOrders, warnings } = await fetchPhoenixPositions(wallet, []);
  const analytics = analyzePortfolio({
    wallets: [wallet],
    isDemo: false,
    timestampIso: "2026-12-04T00:00:00.000Z",
    spotAssets: [],
    perpPositions: positions,
    predictionPositions: [],
    restingOrders,
    venueRates: [],
  });
  return { positions, restingOrders, warnings, netWorth: analytics.trueNetWorthUsd };
}

describe("Phoenix account state against the collateral a plan needs", () => {
  it("is ready only when the collateral covers the requirement", async () => {
    // ORDERS_WALLET holds $100 of collateral
    await expect(readPhoenixAccountState(ORDERS_WALLET)).resolves.toBe("ready");
    await expect(readPhoenixAccountState(ORDERS_WALLET, 50)).resolves.toBe("ready");
    await expect(readPhoenixAccountState(ORDERS_WALLET, 100)).resolves.toBe("ready");
    await expect(readPhoenixAccountState(ORDERS_WALLET, 400)).resolves.toBe("no_collateral");
  });

  it("is read through the route with the plan's requirement", async () => {
    const state = async (query: string) =>
      (
        await accountGet(
          new NextRequest(
            `http://localhost/api/hedge/phoenix-account?owner=${ORDERS_WALLET}${query}`
          )
        )
      ).json();
    await expect(state("&requiredUsd=400")).resolves.toEqual({ state: "no_collateral" });
    await expect(state("&requiredUsd=abc")).resolves.toEqual({ state: "ready" });
    await expect(state("")).resolves.toEqual({ state: "ready" });
  });
});

describe("Phoenix subaccount equity in net worth", () => {
  it("counts collateral that sits idle with no position (right after a deposit)", async () => {
    const { positions, warnings, netWorth } = await phoenixNetWorth(IDLE_WALLET);
    expect(warnings).toEqual([]);
    expect(positions).toHaveLength(0);
    expect(netWorth).toBeCloseTo(500, 2);
  });

  it("does not count limit-order margin twice when a position is open", async () => {
    const { positions, restingOrders, netWorth } = await phoenixNetWorth(MIXED_WALLET);
    expect(positions).toHaveLength(1);
    expect(restingOrders.map((o) => o.lockedUsd)).toEqual([1]);
    expect(netWorth).toBeCloseTo(2.453828, 2);
  });

  it("counts the whole collateral when only an order is resting", async () => {
    const { restingOrders, netWorth } = await phoenixNetWorth(ORDERS_WALLET);
    expect(restingOrders.some((o) => o.lockedUsd === 30)).toBe(true);
    expect(netWorth).toBeCloseTo(100, 2);
  });
});
