import { describe, expect, it } from "vitest";

import {
  analyzePortfolio,
  buildBeforeAfterCurve,
  createPresetWorkspace,
  evaluatePlaybook,
  getPositionContextualRemedies,
  runStressTest,
  type DetailedHedgePlan,
  type EventInsuranceOverlay,
} from "@/lib/quant";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import type { PerpPosition, PortfolioSnapshot, SpotAsset } from "@/types/portfolio";

const NOW_MS = Date.parse("2026-12-03T22:00:00.000Z");
const SOL_PX = 69.68;
const BTC_PX = 53739.12;
const GRID = [-30, -25, -20, -15, -10, -5, 0, 10, 20];

// Trimmed from /api/prediction-markets?category=crypto&limit=25 (2026-12-03).
const market = (o: Partial<PredictionCatalogMarket>): PredictionCatalogMarket => ({
  eventId: "POLY-89525",
  eventTitle: "What price will Solana hit in 2026?",
  marketId: "POLY-701579",
  marketTitle: "↓ 40",
  provider: "polymarket",
  category: "crypto",
  closeTimeIso: "2027-01-01T05:00:00.000Z",
  buyYesPrice: 0.112,
  sellYesPrice: 0.102,
  buyNoPrice: 0.898,
  sellNoPrice: 0.888,
  spreadPct: 1,
  volumeUsd: 325279,
  correlatedAsset: "SOL",
  correlationBeta: -1,
  ...o,
});
const SOL_DOWN_40 = market({});
const SOL_DOWN_50 = market({
  marketId: "POLY-2467467",
  marketTitle: "↓ 50",
  buyYesPrice: 0.277,
  sellYesPrice: 0.266,
  buyNoPrice: 0.734,
  sellNoPrice: 0.723,
  volumeUsd: 235094,
});
const SOL_DOWN_60_WEEK = market({
  eventId: "POLY-1482308",
  eventTitle: "What price will Solana hit November 30-December 6?",
  marketId: "POLY-7468960",
  marketTitle: "↓ 60",
  closeTimeIso: "2026-12-07T05:00:00.000Z",
  buyYesPrice: 0.191,
  sellYesPrice: 0.148,
  buyNoPrice: 0.852,
  sellNoPrice: 0.809,
  volumeUsd: 26833,
});
const BTC_UP_70K = market({
  eventId: "POLY-1488034",
  eventTitle: "What price will Bitcoin hit in December?",
  marketId: "POLY-7494881",
  marketTitle: "↑ 70,000",
  buyYesPrice: 0.11,
  sellYesPrice: 0.1,
  buyNoPrice: 0.9,
  sellNoPrice: 0.89,
  volumeUsd: 113724,
  correlatedAsset: "BTC",
  correlationBeta: 1,
});
const BTC_UP_65K = market({
  ...BTC_UP_70K,
  marketId: "POLY-7494883",
  marketTitle: "↑ 65,000",
  buyYesPrice: 0.23,
  volumeUsd: 106506,
});
// Synthetic: correlated downside contract whose market title carries no strike.
const SOL_NO_STRIKE = market({
  eventTitle: "Will Solana dip in December?",
  marketId: "POLY-NOSTRIKE",
  marketTitle: "Yes",
  buyYesPrice: 0.2,
});

const spot = (
  symbol: string,
  valueUsd: number,
  priceUsd: number,
  isStablecoin = false
): SpotAsset => ({
  walletAddress: "A",
  mint: symbol,
  symbol,
  amount: valueUsd / priceUsd,
  priceUsd,
  valueUsd,
  isStablecoin,
});
const perp = (o: Partial<PerpPosition>): PerpPosition => ({
  id: "sol-long",
  walletAddress: "A",
  venue: "jupiter",
  market: "SOL-PERP",
  asset: "SOL",
  side: "LONG",
  sizeUsd: 5000,
  collateralUsd: 2500,
  entryPrice: SOL_PX,
  markPrice: SOL_PX,
  liquidationPrice: 30,
  unrealizedPnlUsd: 0,
  accruedFeeUsd: 0,
  openCloseFeeEstUsd: 0,
  hourlyCarryRate: 0,
  maintenanceMarginUsd: 0,
  ...o,
});
const snap = (o: Partial<PortfolioSnapshot>): PortfolioSnapshot => ({
  wallets: ["A"],
  isDemo: false,
  timestampIso: "2026-12-03T22:00:00.000Z",
  spotAssets: [spot("USDC", 5000, 1, true)],
  perpPositions: [],
  predictionPositions: [],
  restingOrders: [],
  venueRates: [],
  ...o,
});

const SOL_LONG = snap({ perpPositions: [perp({})] });
const BTC_SHORT = snap({
  perpPositions: [
    perp({
      id: "btc-short",
      venue: "phoenix",
      market: "BTC-PERP",
      asset: "BTC",
      side: "SHORT",
      sizeUsd: 1097,
      collateralUsd: 1000,
      entryPrice: BTC_PX,
      markPrice: BTC_PX,
      liquidationPrice: 0,
    }),
  ],
});
const SOL_SPOT = snap({ spotAssets: [spot("USDC", 2000, 1, true), spot("SOL", 8000, SOL_PX)] });

function protectPlan(s: PortfolioSnapshot, catalog: PredictionCatalogMarket[]): DetailedHedgePlan {
  const a = analyzePortfolio(s, NOW_MS);
  const plan = getPositionContextualRemedies(
    { kind: "perp", position: a.perps[0]! },
    a,
    catalog
  ).find((r) => r.kind === "event_insurance");
  expect(plan?.stressOverlay?.kind).toBe("event_insurance");
  return plan!;
}

function payoutAt(s: PortfolioSnapshot, plan: DetailedHedgePlan, asset: string, shockPct: number) {
  const overlay = plan.stressOverlay as EventInsuranceOverlay;
  const res = runStressTest(s, analyzePortfolio(s, NOW_MS), {
    priceShocksPct: { [asset]: shockPct },
    hedgeOverlay: overlay,
  });
  return Math.round((res.hedgeNetImpactUsd + overlay.upfrontCostUsd) * 1e6) / 1e6;
}

function curveGain(s: PortfolioSnapshot, plan: DetailedHedgePlan, asset: string) {
  const curve = buildBeforeAfterCurve(s, analyzePortfolio(s, NOW_MS), asset, plan.stressOverlay!);
  return curve.map((c) => Math.round((c.afterNetWorthUsd - c.beforeNetWorthUsd) * 100) / 100);
}

describe("Event Insurance pays only where the matched contract pays", () => {
  it("I1: SOL long at 69.68 matched with '↓ 40' adds no payout anywhere on [-30%, +20%]", () => {
    const plan = protectPlan(SOL_LONG, [SOL_DOWN_40]);
    expect(plan.matchedMarket?.marketId).toBe("POLY-701579");
    const cost = Math.round(plan.upfrontCostUsd * 100) / 100;
    expect(curveGain(SOL_LONG, plan, "SOL")).toEqual(GRID.map(() => -cost));
    for (const shock of GRID) expect(payoutAt(SOL_LONG, plan, "SOL", shock)).toBe(0);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
    expect(plan.plainSummary).toMatch(/outside the -30% to \+20% stress range/);
  });

  it("I1: wealth playbook on SOL spot at 69.68 with '↓ 40' adds no payout on the curve", () => {
    const a = analyzePortfolio(SOL_SPOT, NOW_MS);
    const plan = evaluatePlaybook(a, createPresetWorkspace("wealth"), [SOL_DOWN_40], SOL_SPOT).find(
      (p) => p.kind === "event_insurance" && p.targetAsset === "SOL"
    )!;
    expect(plan.matchedMarket?.marketId).toBe("POLY-701579");
    for (const shock of GRID) expect(payoutAt(SOL_SPOT, plan, "SOL", shock)).toBe(0);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
  });

  it("I1: BTC short at 53739 matched with '↑ 70,000' pays nothing at +15%, only from +30.3%", () => {
    const plan = protectPlan(BTC_SHORT, [BTC_UP_70K]);
    expect(plan.matchedMarket?.marketId).toBe("POLY-7494881");
    const shares = plan.matchedMarket!.shares;
    expect(payoutAt(BTC_SHORT, plan, "BTC", 15)).toBe(0);
    expect(payoutAt(BTC_SHORT, plan, "BTC", 20)).toBe(0);
    expect(payoutAt(BTC_SHORT, plan, "BTC", 30.2)).toBe(0);
    expect(payoutAt(BTC_SHORT, plan, "BTC", 30.3)).toBe(shares);
    expect(payoutAt(BTC_SHORT, plan, "BTC", 40)).toBe(shares);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
  });

  it("I2: strike inside the range pays shares × $1 only beyond the strike-implied move", () => {
    const plan = protectPlan(SOL_LONG, [SOL_DOWN_60_WEEK]);
    const shares = plan.matchedMarket!.shares;
    const trigger = (60 / SOL_PX - 1) * 100; // -13.89%
    const cost = Math.round(plan.upfrontCostUsd * 100) / 100;
    expect(curveGain(SOL_LONG, plan, "SOL")).toEqual(
      GRID.map((s) => Math.round(((s <= trigger ? shares : 0) - cost) * 100) / 100)
    );
    expect(payoutAt(SOL_LONG, plan, "SOL", -13.8)).toBe(0);
    expect(payoutAt(SOL_LONG, plan, "SOL", -13.9)).toBe(shares);
    expect(plan.insuranceEfficiencyRatio).toBeGreaterThan(1);
    expect(plan.plainSummary).toContain("$60");
    expect(plan.plainSummary).toContain("-13.9%");
  });

  it("I3: no strike, no modelled payout, and the plan says so", () => {
    const plan = protectPlan(SOL_LONG, [SOL_NO_STRIKE]);
    expect(plan.matchedMarket?.marketId).toBe("POLY-NOSTRIKE");
    expect((plan.stressOverlay as EventInsuranceOverlay).triggerShockPct).toBeUndefined();
    for (const shock of [...GRID, -50, -90]) expect(payoutAt(SOL_LONG, plan, "SOL", shock)).toBe(0);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
    expect(plan.plainSummary).toMatch(/no payout is modelled/i);

    const sim = protectPlan(SOL_LONG, []);
    for (const shock of [-15, -30]) expect(payoutAt(SOL_LONG, sim, "SOL", shock)).toBe(0);
    expect(sim.plainSummary).toMatch(/no payout is modelled/i);
    expect(sim.plainSummary).not.toMatch(/15%/);
  });

  it("I4: prefers the highest-volume contract that triggers inside the range, else says it does not", () => {
    const sol = protectPlan(SOL_LONG, [SOL_DOWN_40, SOL_DOWN_50]);
    expect(sol.matchedMarket?.marketId).toBe("POLY-2467467");
    expect(payoutAt(SOL_LONG, sol, "SOL", -25)).toBe(0);
    expect(payoutAt(SOL_LONG, sol, "SOL", -30)).toBe(sol.matchedMarket!.shares);

    const btc = protectPlan(BTC_SHORT, [BTC_UP_70K, BTC_UP_65K]);
    expect(btc.matchedMarket?.marketId).toBe("POLY-7494881");
    for (const shock of GRID) expect(payoutAt(BTC_SHORT, btc, "BTC", shock)).toBe(0);
    expect(btc.insuranceEfficiencyRatio).toBeUndefined();
    expect(btc.plainSummary).toMatch(/outside the -30% to \+20% stress range/);
  });
});
