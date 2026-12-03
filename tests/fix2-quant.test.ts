import { describe, expect, it } from "vitest";

import {
  analyzePerpPosition,
  analyzePortfolio,
  createPresetWorkspace,
  evaluatePlaybook,
  getPositionContextualRemedies,
  runStressTest,
  STRESS_CURVE_SHOCKS_PCT,
  type DetailedHedgePlan,
  type EventInsuranceOverlay,
} from "@/lib/quant";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import type {
  PerpPosition,
  PortfolioSnapshot,
  PredictionPosition,
  SpotAsset,
} from "@/types/portfolio";

const NOW_MS = Date.parse("2026-12-03T22:00:00.000Z");
const HOUR_MS = 3_600_000;
const BTC_PX = 53739.12;
const DAILY_VOL: Record<string, number> = {
  SOL: 0.052,
  BTC: 0.033,
  ETH: 0.04,
  JUP: 0.062,
  BONK: 0.085,
};

const spot = (symbol: string, valueUsd: number, priceUsd = 1): SpotAsset => ({
  walletAddress: "A",
  mint: symbol,
  symbol,
  amount: valueUsd / priceUsd,
  priceUsd,
  valueUsd,
  isStablecoin: symbol === "USDC",
});
const perp = (o: Partial<PerpPosition>): PerpPosition => ({
  id: "perp",
  walletAddress: "A",
  venue: "jupiter",
  market: "SOL-PERP",
  asset: "SOL",
  side: "LONG",
  sizeUsd: 10_000,
  collateralUsd: 1500,
  entryPrice: 100,
  markPrice: 100,
  liquidationPrice: 86,
  unrealizedPnlUsd: 0,
  accruedFeeUsd: 0,
  openCloseFeeEstUsd: 0,
  hourlyCarryRate: 0,
  maintenanceMarginUsd: 100,
  ...o,
});
const pred = (o: Partial<PredictionPosition>): PredictionPosition => ({
  id: "pred",
  walletAddress: "A",
  venue: "jupiter-prediction",
  marketId: "POLY-1",
  question: "Question?",
  category: "crypto",
  outcome: "YES",
  shares: 1000,
  avgEntryPrice: 0.5,
  markPrice: 0.5,
  resolutionDateIso: "2027-01-01T00:00:00.000Z",
  status: "open",
  ...o,
});
const snap = (o: Partial<PortfolioSnapshot>): PortfolioSnapshot => ({
  wallets: ["A"],
  isDemo: false,
  timestampIso: "2026-12-03T22:00:00.000Z",
  spotAssets: [],
  perpPositions: [],
  predictionPositions: [],
  restingOrders: [],
  venueRates: [],
  ...o,
});
const market = (o: Partial<PredictionCatalogMarket>): PredictionCatalogMarket => ({
  eventId: "POLY-E",
  eventTitle: "What price will Bitcoin hit in December?",
  marketId: "POLY-M",
  marketTitle: "↑ 60,000",
  provider: "polymarket",
  category: "crypto",
  closeTimeIso: "2027-01-01T05:00:00.000Z",
  buyYesPrice: 0.2,
  sellYesPrice: 0.19,
  buyNoPrice: 0.81,
  sellNoPrice: 0.8,
  spreadPct: 1,
  volumeUsd: 100_000,
  correlatedAsset: "BTC",
  correlationBeta: 1,
  ...o,
});
const closesIn = (hours: number) => new Date(NOW_MS + hours * HOUR_MS).toISOString();

const BTC_SHORT = snap({
  spotAssets: [spot("USDC", 5000)],
  perpPositions: [
    perp({
      id: "btc-short",
      market: "BTC-PERP",
      asset: "BTC",
      side: "SHORT",
      sizeUsd: 1097,
      collateralUsd: 1000,
      entryPrice: BTC_PX,
      markPrice: BTC_PX,
      liquidationPrice: 0,
      maintenanceMarginUsd: 0,
    }),
  ],
});
const BTC_LONG = snap({
  ...BTC_SHORT,
  perpPositions: [{ ...BTC_SHORT.perpPositions[0]!, id: "btc-long", side: "LONG" }],
});
const BTC_DAILY = market({
  eventTitle: "Bitcoin above ___ on December 4?",
  marketId: "POLY-DAILY",
  marketTitle: "56,000",
  closeTimeIso: closesIn(19),
  buyYesPrice: 0.223,
});
const BTC_WEEKLY = market({
  eventTitle: "Bitcoin above ___ on December 8?",
  marketId: "POLY-WEEKLY",
  marketTitle: "58,000",
  closeTimeIso: "2026-12-08T17:00:00.000Z",
});

function insurancePlan(
  s: PortfolioSnapshot,
  catalog: PredictionCatalogMarket[],
  nowMs = NOW_MS
): DetailedHedgePlan {
  const a = analyzePortfolio(s, nowMs);
  const plan = getPositionContextualRemedies(
    { kind: "perp", position: a.perps[0]! },
    a,
    catalog
  ).find((r) => r.kind === "event_insurance");
  expect(plan?.stressOverlay?.kind).toBe("event_insurance");
  return plan!;
}

function payoutAt(s: PortfolioSnapshot, plan: DetailedHedgePlan, asset: string, shock: number) {
  const overlay = plan.stressOverlay as EventInsuranceOverlay;
  const res = runStressTest(s, analyzePortfolio(s, NOW_MS), {
    priceShocksPct: { [asset]: shock },
    hedgeOverlay: overlay,
  });
  return Math.round((res.hedgeNetImpactUsd + overlay.upfrontCostUsd) * 1e6) / 1e6;
}

const var95 = (s: PortfolioSnapshot) => analyzePortfolio(s, NOW_MS).varMetrics;
const closedFormVar = (valueUsd: number, sigma: number) =>
  valueUsd * (1 - Math.exp(-0.5 * sigma * sigma - 1.6448536 * sigma));
const relDiff = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const nwAt = (s: PortfolioSnapshot, shocks: Record<string, number>, overlay?: DetailedHedgePlan) =>
  runStressTest(s, analyzePortfolio(s, NOW_MS), {
    priceShocksPct: shocks,
    hedgeOverlay: overlay?.stressOverlay,
  }).projectedNetWorthUsd;

describe("B1: insurance contract closes at least 72 hours out", () => {
  it("skips a daily contract and takes the weekly one", () => {
    const plan = insurancePlan(BTC_SHORT, [BTC_DAILY, BTC_WEEKLY]);
    expect(plan.matchedMarket?.marketId).toBe("POLY-WEEKLY");
  });

  it("keeps a contract closing in exactly 72 hours and skips one closing in 71.9", () => {
    const at72 = market({ ...BTC_WEEKLY, marketId: "POLY-72H", closeTimeIso: closesIn(72) });
    const at719 = market({ ...BTC_WEEKLY, marketId: "POLY-71H", closeTimeIso: closesIn(71.9) });
    expect(insurancePlan(BTC_SHORT, [at72]).matchedMarket?.marketId).toBe("POLY-72H");
    expect(insurancePlan(BTC_SHORT, [at719]).matchedMarket?.marketId).toMatch(/^SIM-/);
  });

  it("measures time to expiry against the analytics clock", () => {
    const june = Date.parse("2026-06-01T00:00:00.000Z");
    const nineDays = market({ ...BTC_WEEKLY, closeTimeIso: "2026-06-10T00:00:00.000Z" });
    expect(insurancePlan(BTC_SHORT, [nineDays], june).matchedMarket?.marketId).toBe("POLY-WEEKLY");
  });

  it("with only a daily contract, the plan says no live contract and buys nothing", () => {
    const plan = insurancePlan(BTC_SHORT, [BTC_DAILY]);
    expect(plan.plainSummary).toMatch(/No live Jupiter Prediction contract/);
    expect(plan.plainSummary).not.toContain("Bitcoin above");
    expect(plan.upfrontCostUsd).toBe(0);
    expect(plan.matchedMarket?.shares).toBe(0);
    for (const shock of STRESS_CURVE_SHOCKS_PCT) {
      expect(payoutAt(BTC_SHORT, plan, "BTC", shock)).toBe(0);
    }
  });
});

describe("B3: a parsed number must be a plausible price strike", () => {
  const DOMINANCE = market({
    eventTitle: "Bitcoin dominance above ___% on December 31?",
    marketId: "POLY-DOM",
    marketTitle: "60",
  });
  const VOL_INDEX_UP = market({
    eventTitle: "What will the Bitcoin Implied Volatility Index hit by December 31?",
    marketId: "POLY-BVIV-UP",
    marketTitle: "↑ 60",
  });
  const VOL_INDEX_DOWN = market({
    ...VOL_INDEX_UP,
    marketId: "POLY-BVIV-DOWN",
    marketTitle: "↓ 35",
    correlationBeta: -1,
  });

  it.each([
    ["percentage market", DOMINANCE],
    ["index value far from the mark", VOL_INDEX_UP],
  ])("%s: trigger unknown, no payout at any shock", (_label, m) => {
    const plan = insurancePlan(BTC_SHORT, [m]);
    expect(plan.matchedMarket?.marketId).toBe(m.marketId);
    expect((plan.stressOverlay as EventInsuranceOverlay).triggerShockPct).toBeUndefined();
    for (const shock of [...STRESS_CURVE_SHOCKS_PCT, -50, -90]) {
      expect(payoutAt(BTC_SHORT, plan, "BTC", shock)).toBe(0);
    }
    expect(plan.plainSummary).toMatch(/Trigger price unknown/);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
  });

  it("does not claim a -99.9% trigger for a long hedged with an index contract", () => {
    const plan = insurancePlan(BTC_LONG, [VOL_INDEX_DOWN]);
    expect((plan.stressOverlay as EventInsuranceOverlay).triggerShockPct).toBeUndefined();
    expect(plan.plainSummary).not.toContain("$35");
  });

  it("still reads a real price strike", () => {
    const plan = insurancePlan(BTC_SHORT, [market({ marketTitle: "↑ 60,000" })]);
    const trigger = (plan.stressOverlay as EventInsuranceOverlay).triggerShockPct!;
    expect(trigger).toBeCloseTo((60_000 / BTC_PX - 1) * 100, 6);
  });
});

describe("B9: no fabricated contract, no cross-venue counter-hedge", () => {
  it("an empty catalog gives no price, cost or question", () => {
    const plan = insurancePlan(BTC_SHORT, []);
    expect(plan.plainSummary).not.toMatch(/Pay \$/);
    expect(plan.plainSummary).toMatch(/no payout is modelled/);
    expect(plan.upfrontCostUsd).toBe(0);
    expect(plan.projectedProtectionUsd).toBe(0);
    expect(plan.matchedMarket?.marketId).toMatch(/^SIM-/);
    expect(plan.matchedMarket?.pricePerShare).toBe(0);
    expect(plan.matchedMarket?.maxPayoutUsd).toBe(0);
    expect(plan.insuranceEfficiencyRatio).toBeUndefined();
  });

  const worldBet = pred({
    id: "world-sol",
    venue: "world",
    marketId: "WLD-SOL-100",
    question: "SOL above $100 before year-end",
    shares: 2400,
    markPrice: 0.56,
    resolutionDateIso: new Date(NOW_MS + 24 * HOUR_MS).toISOString(),
  });
  const jupBet = pred({
    ...worldBet,
    id: "jup-bet",
    venue: "jupiter-prediction",
    marketId: "POLY-9",
  });

  it("Protect on a World.xyz bet offers no Jupiter order on the World market id", () => {
    const s = snap({ spotAssets: [spot("USDC", 1000)], predictionPositions: [worldBet] });
    const a = analyzePortfolio(s, NOW_MS);
    const hedge = getPositionContextualRemedies(
      { kind: "prediction", position: a.predictions[0]! },
      a
    ).find((r) => r.kind === "event_insurance")!;
    expect(hedge.matchedMarket).toBeUndefined();
    expect(hedge.plainSummary).toMatch(/World\.xyz/);
    expect(hedge.stressOverlay).toMatchObject({ targetPredictionId: "world-sol" });
  });

  it("the resolution countdown on a World.xyz bet offers no Jupiter order either", () => {
    const s = snap({ spotAssets: [spot("USDC", 1000)], predictionPositions: [worldBet] });
    const plan = evaluatePlaybook(
      analyzePortfolio(s, NOW_MS),
      createPresetWorkspace("prediction"),
      []
    ).find((p) => p.ruleId === "resolutionCountdownGuard")!;
    expect(plan.matchedMarket).toBeUndefined();
    expect(plan.plainSummary).toMatch(/World\.xyz/);
  });

  it("a Jupiter Prediction bet keeps its counter-hedge on the same market", () => {
    const s = snap({ spotAssets: [spot("USDC", 1000)], predictionPositions: [jupBet] });
    const a = analyzePortfolio(s, NOW_MS);
    const hedge = getPositionContextualRemedies(
      { kind: "prediction", position: a.predictions[0]! },
      a
    ).find((r) => r.kind === "event_insurance")!;
    expect(hedge.matchedMarket).toMatchObject({ marketId: "POLY-9", outcome: "NO" });
    expect(hedge.plainSummary).not.toMatch(/World\.xyz/);
  });
});

describe("B4: varCapGuard only promises what the recomputed VaR shows", () => {
  const varCapPlan = (s: PortfolioSnapshot, threshold: number, withSnapshot = true) => {
    const ws = createPresetWorkspace("wealth");
    ws.hedgeRules.varCapGuard.threshold = threshold;
    const a = analyzePortfolio(s, NOW_MS);
    return evaluatePlaybook(a, ws, [], withSnapshot ? s : undefined).find(
      (p) => p.ruleId === "varCapGuard"
    )!;
  };
  const withHedgeApplied = (s: PortfolioSnapshot, plan: DetailedHedgePlan) => {
    const o = plan.linearOrder!;
    return snap({
      ...s,
      spotAssets: s.spotAssets.map((x) =>
        x.symbol === "USDC" ? spot("USDC", x.valueUsd - o.collateralRequiredUsd) : x
      ),
      perpPositions: [
        ...s.perpPositions,
        perp({
          id: "hedge",
          venue: "phoenix",
          asset: plan.targetAsset!,
          side: o.side,
          sizeUsd: o.sizeUsd,
          collateralUsd: o.collateralRequiredUsd,
          entryPrice: 70,
          markPrice: 70,
          liquidationPrice: 0,
          maintenanceMarginUsd: 0,
        }),
      ],
    });
  };

  it("event-driven VaR: says the hedge leaves VaR above the cap", () => {
    const s = snap({
      spotAssets: [spot("USDC", 1000), spot("SOL", 3000, 70)],
      predictionPositions: [
        pred({
          id: "politics",
          category: "politics",
          shares: 4000,
          resolutionDateIso: new Date(NOW_MS + 24 * HOUR_MS).toISOString(),
        }),
      ],
    });
    expect(var95(s).var95PctNw).toBeGreaterThan(12);
    const plan = varCapPlan(s, 12);
    expect(plan.plainSummary).not.toMatch(/back under target/);
    expect(plan.plainSummary).toMatch(/still above the 12% cap/);
    expect(var95(withHedgeApplied(s, plan)).var95PctNw).toBeGreaterThanOrEqual(12);
  });

  it("crypto-driven VaR: the claim holds once the hedge is applied", () => {
    const s = snap({ spotAssets: [spot("USDC", 2000), spot("SOL", 8000, 70)] });
    const plan = varCapPlan(s, 5);
    expect(plan.plainSummary).toMatch(/back under target/);
    expect(var95(withHedgeApplied(s, plan)).var95PctNw).toBeLessThan(5);
  });

  it("without a snapshot to recompute VaR, makes no promise", () => {
    const s = snap({ spotAssets: [spot("USDC", 2000), spot("SOL", 8000, 70)] });
    const plan = varCapPlan(s, 5, false);
    expect(plan.plainSummary).not.toMatch(/back under target/);
  });
});

describe("B5: one prediction sensitivity for Net Delta, stress and VaR", () => {
  const solBet = (correlationBeta: 1 | -1) =>
    pred({
      id: "sol-bet",
      shares: 2400,
      markPrice: 0.56,
      correlatedAsset: "SOL",
      correlationBeta,
    });
  const BET_ONLY = snap({ spotAssets: [spot("USDC", 5000)], predictionPositions: [solBet(1)] });

  it("Net Delta equals the stress slope and sets the VaR-equivalent spot", () => {
    const a = analyzePortfolio(BET_ONLY, NOW_MS);
    const delta = a.assetDeltas.find((d) => d.asset === "SOL")!.predictionDeltaUsd;
    expect(delta).toBeCloseTo(2400 * 4 * 0.56 * 0.44, 6);

    const slope = (nwAt(BET_ONLY, { SOL: 1 }) - nwAt(BET_ONLY, { SOL: -1 })) / 0.02;
    expect(relDiff(slope, delta)).toBeLessThan(0.01);

    const sameDeltaSpot = snap({ spotAssets: [spot("USDC", 5000), spot("SOL", delta, 70)] });
    expect(relDiff(var95(BET_ONLY).var95Usd24h, var95(sameDeltaSpot).var95Usd24h)).toBeLessThan(
      0.01
    );
  });

  it("a beta -1 bet is a negative delta that offsets spot in VaR", () => {
    const a = analyzePortfolio(
      snap({ spotAssets: [spot("USDC", 5000)], predictionPositions: [solBet(-1)] }),
      NOW_MS
    );
    const delta = a.assetDeltas.find((d) => d.asset === "SOL")!.predictionDeltaUsd;
    expect(delta).toBeCloseTo(-2400 * 4 * 0.56 * 0.44, 6);
    const hedged = snap({
      spotAssets: [spot("USDC", 5000), spot("SOL", -delta, 70)],
      predictionPositions: [solBet(-1)],
    });
    const unhedgedSpot = snap({ spotAssets: [spot("USDC", 5000), spot("SOL", -delta, 70)] });
    expect(var95(hedged).var95Usd24h).toBeLessThan(var95(unhedgedSpot).var95Usd24h * 0.05);
  });

  it("the Delta Neutralizer's 'Delta After $0' leaves no stress slope", () => {
    const s = snap({
      spotAssets: [spot("USDC", 5000), spot("SOL", 3724, 186.2)],
      predictionPositions: [solBet(1)],
    });
    const ws = createPresetWorkspace("wealth");
    ws.hedgeRules.deltaNeutralizer = { id: "deltaNeutralizer", enabled: true, threshold: 100 };
    const plan = evaluatePlaybook(analyzePortfolio(s, NOW_MS), ws, []).find(
      (p) => p.ruleId === "deltaNeutralizer"
    )!;
    expect(plan.linearOrder?.deltaAfterUsd).toBe(0);
    const slope = (nwAt(s, { SOL: 1 }, plan) - nwAt(s, { SOL: -1 }, plan)) / 0.02;
    expect(Math.abs(slope)).toBeLessThan(plan.linearOrder!.sizeUsd * 0.01);
  });
});

describe("B6: VaR does not depend on position order", () => {
  const MIXED = snap({
    spotAssets: [
      spot("USDC", 3000),
      spot("SOL", 5000, 70),
      spot("BTC", 4000, BTC_PX),
      spot("JUP", 800, 0.5),
      spot("BONK", 300, 0.00002),
      spot("JitoSOL", 1200, 85),
    ],
    perpPositions: [
      perp({
        id: "eth-long",
        market: "ETH-PERP",
        asset: "ETH",
        sizeUsd: 3000,
        entryPrice: 1600,
        markPrice: 1600,
        liquidationPrice: 1200,
        collateralUsd: 900,
      }),
      perp({
        id: "sol-short",
        side: "SHORT",
        sizeUsd: 2000,
        entryPrice: 70,
        markPrice: 70,
        liquidationPrice: 90,
        collateralUsd: 700,
      }),
    ],
    predictionPositions: [
      pred({
        id: "fomc",
        category: "economics",
        shares: 3000,
        markPrice: 0.7,
        resolutionDateIso: new Date(NOW_MS + 30 * HOUR_MS).toISOString(),
      }),
      pred({ id: "election", category: "politics", shares: 2000, markPrice: 0.35 }),
      pred({
        id: "sol-up",
        shares: 1500,
        markPrice: 0.4,
        correlatedAsset: "SOL",
        correlationBeta: 1,
      }),
    ],
  });
  const reversed = (s: PortfolioSnapshot): PortfolioSnapshot => ({
    ...s,
    spotAssets: [...s.spotAssets].reverse(),
    perpPositions: [...s.perpPositions].reverse(),
    predictionPositions: [...s.predictionPositions].reverse(),
  });
  const rotated = (s: PortfolioSnapshot): PortfolioSnapshot => ({
    ...s,
    spotAssets: [...s.spotAssets.slice(2), ...s.spotAssets.slice(0, 2)],
    predictionPositions: [...s.predictionPositions.slice(1), s.predictionPositions[0]!],
  });

  it("permuting spot, perps and predictions leaves VaR unchanged (well under 1%)", () => {
    const base = var95(MIXED);
    for (const p of [reversed(MIXED), rotated(MIXED)]) {
      const v = var95(p);
      expect(relDiff(v.var95Usd24h, base.var95Usd24h)).toBeLessThan(1e-9);
      expect(relDiff(v.cvar95Usd24h, base.cvar95Usd24h)).toBeLessThan(1e-9);
    }
  });

  it("nine dust tokens listed before SOL barely change its VaR", () => {
    const solOnly = snap({ spotAssets: [spot("SOL", 10_000, 70)] });
    const dust = Array.from({ length: 9 }, (_, i) => spot(`DUST${i}`, 1, 0.01));
    const withDust = snap({ spotAssets: [...dust, spot("SOL", 10_000, 70)] });
    expect(relDiff(var95(withDust).var95Usd24h, var95(solOnly).var95Usd24h)).toBeLessThan(0.01);
  });
});

describe("B10: VaR properties", () => {
  it.each(Object.entries(DAILY_VOL))(
    "single %s spot VaR is within 5%% of the closed form",
    (asset, sigma) => {
      const v = var95(snap({ spotAssets: [spot(asset, 10_000, 10)] }));
      expect(relDiff(v.var95Usd24h, closedFormVar(10_000, sigma))).toBeLessThan(0.05);
    }
  );

  it("VaR >= 0 and CVaR >= VaR on mixed, hedged and binary books", () => {
    const books = [
      snap({ spotAssets: [spot("USDC", 1000)] }),
      snap({
        spotAssets: [spot("SOL", 4000, 70)],
        predictionPositions: [pred({ shares: 5000, resolutionDateIso: null })],
      }),
      snap({
        spotAssets: [spot("USDC", 500), spot("SOL", 2000, 70)],
        perpPositions: [perp({ side: "SHORT", sizeUsd: 2000, liquidationPrice: 130 })],
      }),
      snap({
        predictionPositions: [
          pred({ shares: 800, markPrice: 0.997, correlatedAsset: "ETH", correlationBeta: 1 }),
        ],
      }),
    ];
    for (const s of books) {
      const v = var95(s);
      expect(v.var95Usd24h).toBeGreaterThanOrEqual(0);
      expect(v.cvar95Usd24h).toBeGreaterThanOrEqual(v.var95Usd24h);
    }
  });
});

describe("B7: margin top-up brings a Jupiter perp to a 25% liquidation buffer", () => {
  // Jupiter sizes at entry notional: quantity = sizeUsd / entryPrice.
  const distAfterTopUp = (p: PerpPosition) => {
    const a = analyzePerpPosition(p, []);
    const qty = p.sizeUsd / (p.venue === "jupiter" ? p.entryPrice : p.markPrice);
    const shift = a.marginTopUpTo25PctUsd / qty;
    const liqAfter = p.side === "LONG" ? p.liquidationPrice - shift : p.liquidationPrice + shift;
    const s = snap({ spotAssets: [spot("USDC", 10_000)], perpPositions: [p] });
    const stressed = runStressTest(s, analyzePortfolio(s, NOW_MS), {
      priceShocksPct: {},
      hedgeOverlay: {
        kind: "margin_topup",
        targetPositionId: p.id,
        topUpUsd: a.marginTopUpTo25PctUsd,
      },
    }).perpOutcomes[0]!.simulatedLiqPrice;
    return {
      analyzed: a,
      byMarginEquation: (Math.abs(p.markPrice - liqAfter) / p.markPrice) * 100,
      byStressTest: (Math.abs(p.markPrice - stressed) / p.markPrice) * 100,
    };
  };
  const JUP_LONG = perp({ id: "jl", markPrice: 90, liquidationPrice: 86, unrealizedPnlUsd: -1000 });
  const JUP_SHORT = perp({
    id: "js",
    side: "SHORT",
    markPrice: 110,
    liquidationPrice: 114,
    unrealizedPnlUsd: -1000,
  });
  const PHX_LONG = perp({
    id: "pl",
    venue: "phoenix",
    sizeUsd: 9000,
    markPrice: 90,
    liquidationPrice: 86,
    unrealizedPnlUsd: -1000,
  });

  it.each([
    ["Jupiter long", JUP_LONG],
    ["Jupiter short", JUP_SHORT],
    ["Phoenix long (mark-notional size)", PHX_LONG],
  ])("%s lands on 25% within 0.5", (_label, p) => {
    const r = distAfterTopUp(p);
    expect(Math.abs(r.byMarginEquation - 25)).toBeLessThan(0.5);
    expect(Math.abs(r.byStressTest - 25)).toBeLessThan(0.5);
  });

  it("Jupiter top-up is quantity x (liq - 0.75 x mark) for a long", () => {
    expect(distAfterTopUp(JUP_LONG).analyzed.marginTopUpTo25PctUsd).toBeCloseTo(
      100 * (86 - 67.5),
      6
    );
    expect(distAfterTopUp(JUP_SHORT).analyzed.marginTopUpTo25PctUsd).toBeCloseTo(
      100 * (137.5 - 114),
      6
    );
  });

  it("a position past liquidation keeps the sign convention and still reaches 25%", () => {
    const longPast = perp({
      id: "lp",
      markPrice: 80,
      liquidationPrice: 86,
      unrealizedPnlUsd: -2000,
    });
    const shortPast = perp({
      id: "sp",
      side: "SHORT",
      markPrice: 120,
      liquidationPrice: 114,
      unrealizedPnlUsd: -2000,
    });
    const l = distAfterTopUp(longPast);
    const sh = distAfterTopUp(shortPast);
    expect(l.analyzed.signedDistanceToLiqPct).toBeLessThanOrEqual(0);
    expect(l.analyzed.absDistanceToLiqPct).toBe(0);
    expect(sh.analyzed.signedDistanceToLiqPct).toBeGreaterThanOrEqual(0);
    expect(sh.analyzed.absDistanceToLiqPct).toBe(0);
    expect(l.analyzed.marginTopUpTo25PctUsd).toBeCloseTo(100 * (86 - 60), 6);
    expect(Math.abs(l.byMarginEquation - 25)).toBeLessThan(0.5);
    expect(Math.abs(sh.byMarginEquation - 25)).toBeLessThan(0.5);
  });

  it("a safe long keeps its negative signed distance", () => {
    expect(
      analyzePerpPosition(perp({ markPrice: 100, liquidationPrice: 86 }), []).signedDistanceToLiqPct
    ).toBeCloseTo(-14, 6);
  });
});

describe("B8: a 0% shock is a 0 P&L", () => {
  const books: Record<string, PortfolioSnapshot> = {
    "ETH YES at 0.997": snap({
      spotAssets: [spot("USDC", 1000)],
      predictionPositions: [
        pred({ shares: 10_000, markPrice: 0.997, correlatedAsset: "ETH", correlationBeta: 1 }),
      ],
    }),
    "SOL NO at 0.004": snap({
      predictionPositions: [
        pred({
          outcome: "NO",
          shares: 10_000,
          markPrice: 0.004,
          correlatedAsset: "SOL",
          correlationBeta: -1,
        }),
      ],
    }),
    "Jupiter perps, spot and binaries": snap({
      spotAssets: [spot("USDC", 2000), spot("SOL", 3000, 70)],
      perpPositions: [
        perp({ markPrice: 104, unrealizedPnlUsd: 400 }),
        perp({
          id: "s",
          side: "SHORT",
          asset: "BTC",
          market: "BTC-PERP",
          entryPrice: 50_000,
          markPrice: 51_000,
          liquidationPrice: 60_000,
          unrealizedPnlUsd: -200,
        }),
      ],
      predictionPositions: [
        pred({ shares: 900, markPrice: 0.31 }),
        pred({
          id: "b",
          shares: 500,
          markPrice: 0.62,
          correlatedAsset: "BTC",
          correlationBeta: -1,
        }),
      ],
    }),
    "Phoenix short sized at mark": snap({
      spotAssets: [spot("USDC", 1000)],
      perpPositions: [
        perp({
          id: "phx",
          venue: "phoenix",
          side: "SHORT",
          asset: "BTC",
          market: "BTC-PERP",
          sizeUsd: 0.05 * 54_000,
          entryPrice: 50_000,
          markPrice: 54_000,
          liquidationPrice: 0,
          unrealizedPnlUsd: -0.05 * 4000,
          collateralUsd: 1000,
        }),
      ],
    }),
  };

  it.each(Object.entries(books))("%s", (_label, s) => {
    const a = analyzePortfolio(s, NOW_MS);
    for (const shocks of [{}, { SOL: 0, BTC: 0, ETH: 0 }] as Record<string, number>[]) {
      expect(Math.abs(runStressTest(s, a, { priceShocksPct: shocks }).deltaUsd)).toBeLessThan(1e-6);
    }
  });

  it("a shock moves perp P&L by quantity x price move, from the mark", () => {
    const jup = perp({ id: "j", markPrice: 104, unrealizedPnlUsd: 400, liquidationPrice: 0 });
    const phx = perp({
      id: "x",
      venue: "phoenix",
      side: "SHORT",
      sizeUsd: 5200,
      markPrice: 104,
      unrealizedPnlUsd: -200,
      liquidationPrice: 0,
    });
    for (const [p, expected] of [
      [jup, (10_000 / 100) * 10.4],
      [phx, -(5200 / 104) * 10.4],
    ] as const) {
      const s = snap({ spotAssets: [spot("USDC", 1000)], perpPositions: [p] });
      expect(
        runStressTest(s, analyzePortfolio(s, NOW_MS), { priceShocksPct: { SOL: 10 } }).deltaUsd
      ).toBeCloseTo(expected, 6);
    }
  });
});
