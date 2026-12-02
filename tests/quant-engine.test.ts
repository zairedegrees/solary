import { describe, expect, it } from "vitest";

import {
  analyzePerpPosition,
  analyzePortfolio,
  analyzePredictionPosition,
  buildBeforeAfterCurve,
  buildBinaryPayoffComparison,
  computeCustomPredictionEv,
  createPresetWorkspace,
  detectRecommendedPreset,
  evaluatePlaybook,
  getPositionContextualRemedies,
  runStressTest,
} from "@/lib/quant";
import type { PortfolioSnapshot } from "@/types/portfolio";

const NOW_MS = Date.parse("2026-12-02T12:00:00.000Z");

const HYBRID_SNAPSHOT: PortfolioSnapshot = {
  wallets: ["WalletA", "WalletB"],
  isDemo: true,
  timestampIso: "2026-12-02T12:00:00.000Z",
  spotAssets: [
    {
      walletAddress: "WalletA",
      mint: "USDC",
      symbol: "USDC",
      amount: 6000,
      priceUsd: 1,
      valueUsd: 6000,
      isStablecoin: true,
    },
    {
      walletAddress: "WalletA",
      mint: "SOL",
      symbol: "SOL",
      amount: 20,
      priceUsd: 186.2,
      valueUsd: 3724,
      isStablecoin: false,
    },
  ],
  perpPositions: [
    {
      id: "jup-sol",
      walletAddress: "WalletA",
      venue: "jupiter",
      market: "SOL-PERP",
      asset: "SOL",
      side: "LONG",
      sizeUsd: 11500,
      collateralUsd: 2300,
      entryPrice: 178.4,
      markPrice: 186.2,
      liquidationPrice: 164.2,
      unrealizedPnlUsd: 502.8,
      accruedFeeUsd: 138.4,
      openCloseFeeEstUsd: 13.8,
      hourlyCarryRate: 0.000079, // ~69.2% APR borrow bleed
      maintenanceMarginUsd: 230,
    },
    {
      id: "phx-btc",
      walletAddress: "WalletA",
      venue: "phoenix",
      market: "BTC-PERP",
      asset: "BTC",
      side: "SHORT",
      sizeUsd: 4200,
      collateralUsd: 1400,
      entryPrice: 96100,
      markPrice: 97400,
      liquidationPrice: 124500,
      unrealizedPnlUsd: -56.82,
      accruedFeeUsd: -12.0, // Short earned funding on Phoenix!
      openCloseFeeEstUsd: 2.94,
      hourlyCarryRate: -0.000012, // Earning funding
      maintenanceMarginUsd: 84,
    },
  ],
  predictionPositions: [
    {
      id: "pred-sol-up",
      walletAddress: "WalletB",
      venue: "world",
      marketId: "WLD-SOL-200",
      question: "SOL above $200 before Dec 31",
      category: "crypto",
      outcome: "YES",
      shares: 2400,
      avgEntryPrice: 0.42,
      markPrice: 0.56,
      yesAsk: 0.57,
      noAsk: 0.45,
      resolutionDateIso: "2026-12-31T23:59:00.000Z",
      status: "open",
      correlatedAsset: "SOL",
      correlationBeta: 1,
    },
    {
      id: "pred-fomc",
      walletAddress: "WalletB",
      venue: "jupiter-prediction",
      marketId: "POLY-FOMC",
      question: "Fed cuts 25 bps at FOMC",
      category: "economics",
      outcome: "YES",
      shares: 4500,
      avgEntryPrice: 0.61,
      markPrice: 0.72,
      yesAsk: 0.73,
      noAsk: 0.29,
      resolutionDateIso: "2026-12-04T18:00:00.000Z", // 2.25 days away!
      status: "open",
    },
    {
      id: "pred-expired",
      walletAddress: "WalletB",
      venue: "jupiter-prediction",
      marketId: "POLY-EXPIRED",
      question: "ETH ETF > $500M in November",
      category: "crypto",
      outcome: "YES",
      shares: 450,
      avgEntryPrice: 0.58,
      markPrice: 0,
      resolutionDateIso: "2026-11-30T23:59:00.000Z",
      status: "expired_unredeemed",
    },
  ],
  restingOrders: [
    {
      id: "ord-1",
      walletAddress: "WalletB",
      venue: "jupiter-prediction",
      label: "Limit bid",
      lockedUsd: 250,
    },
  ],
  venueRates: [
    { venue: "jupiter", asset: "SOL", side: "LONG", hourlyRate: 0.000079, takerFeeBps: 6 },
    { venue: "phoenix", asset: "SOL", side: "LONG", hourlyRate: 0.00002, takerFeeBps: 3.5 },
    { venue: "jupiter", asset: "BTC", side: "SHORT", hourlyRate: 0.000006, takerFeeBps: 6 },
    { venue: "phoenix", asset: "BTC", side: "SHORT", hourlyRate: -0.000012, takerFeeBps: 3.5 },
  ],
};

describe("Quant Engine — Formulas 1 to 10 (Metrics & Reconciliation)", () => {
  it("reconciles True Net Worth to 100% of spot + perp equity + predictions + resting orders", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);
    const componentSum =
      a.spotTotalUsd + a.perpEquityUsd + a.predictionMarkValueUsd + a.restingOrdersUsd;

    expect(a.trueNetWorthUsd).toBeCloseTo(componentSum, 6);
    expect(a.spotTotalUsd).toBe(9724);
    expect(a.stablecoinCashUsd).toBe(6000);
    expect(a.freeCashUsd).toBe(9724); // USDC + SOL
    expect(a.restingOrdersUsd).toBe(250);
  });

  it("computes signed liquidation distance (- for LONG, + for SHORT), true breakeven, fee runway, and Phoenix arbitrage", () => {
    const solPerp = analyzePerpPosition(
      HYBRID_SNAPSHOT.perpPositions[0]!,
      HYBRID_SNAPSHOT.venueRates
    );
    const btcShort = analyzePerpPosition(
      HYBRID_SNAPSHOT.perpPositions[1]!,
      HYBRID_SNAPSHOT.venueRates
    );

    // LONG SOL: negative distance to liq, breakeven ABOVE entry, positive bleed, finite runway, worth switching to Phoenix
    expect(solPerp.signedDistanceToLiqPct).toBeCloseTo(-11.815, 2);
    expect(solPerp.trueBreakevenPrice).toBeGreaterThan(solPerp.entryPrice);
    expect(solPerp.dailyCarryUsd).toBeGreaterThan(20);
    expect(solPerp.feeRunwayDays).not.toBeNull();
    expect(solPerp.marginTopUpTo25PctUsd).toBeGreaterThan(1500);
    expect(solPerp.venueArbitrage?.alternativeVenue).toBe("phoenix");
    expect(solPerp.venueArbitrage?.isWorthSwitching).toBe(true);
    expect(solPerp.venueArbitrage?.paybackDays).toBeLessThan(2);

    // SHORT BTC: POSITIVE distance to liq (+27.82%), breakeven BELOW entry, earning funding -> null runway
    expect(btcShort.signedDistanceToLiqPct).toBeCloseTo(27.823, 2);
    expect(btcShort.trueBreakevenPrice).toBeLessThan(btcShort.entryPrice);
    expect(btcShort.dailyCarryUsd).toBeLessThan(0);
    expect(btcShort.feeRunwayDays).toBeNull();
  });

  it("tracks signed multi-asset Net Delta (SOL long & BTC short) and flags SOL cross-protocol overlap", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);
    const solDelta = a.assetDeltas.find((d) => d.asset === "SOL");
    const btcDelta = a.assetDeltas.find((d) => d.asset === "BTC");

    expect(solDelta?.netDeltaUsd).toBeGreaterThan(15_000);
    expect(solDelta?.hasCrossProtocolOverlap).toBe(true);
    expect(a.overlappingAssets).toContain("SOL");

    expect(btcDelta?.netDeltaUsd).toBe(-4200);
    expect(btcDelta?.exposurePctOfNetWorth).toBeLessThan(0);
  });

  it("distinguishes Cost Basis, Gross Payout, and Max Net Profit on open predictions, and zeroes expired tickets", () => {
    const fomc = analyzePredictionPosition(HYBRID_SNAPSHOT.predictionPositions[1]!, NOW_MS);
    const expired = analyzePredictionPosition(HYBRID_SNAPSHOT.predictionPositions[2]!, NOW_MS);

    expect(fomc.costBasisUsd).toBeCloseTo(2745, 2);
    expect(fomc.grossMaxPayoutUsd).toBe(4500);
    expect(fomc.maxNetProfitUsd).toBeCloseTo(1755, 2);
    expect(fomc.marketSpreadPct).toBeCloseTo(2.0, 4);
    expect(computeCustomPredictionEv(fomc.shares, fomc.markPrice, 0.8)).toBeCloseTo(360, 2);

    expect(expired.markValueUsd).toBe(0);
    expect(expired.truePnlUsd).toBeCloseTo(-261, 2);
    expect(expired.grossMaxPayoutUsd).toBe(0);
    expect(expired.maxNetProfitUsd).toBe(0);
  });

  it("auto-detects the Prediction Hunter preset for 0-perp wallets (Sofia persona)", () => {
    const predOnly: PortfolioSnapshot = {
      ...HYBRID_SNAPSHOT,
      perpPositions: [],
    };
    expect(detectRecommendedPreset(predOnly)).toBe("prediction");
    const ws = createPresetWorkspace("prediction");
    expect(ws.enabledKpis).not.toContain("closestLiq");
    expect(ws.enabledKpis).not.toContain("dailyBleed");
    expect(ws.enabledKpis).toContain("predictionTruePnl");
  });
});

describe("Quant Engine — Formula 11 & 12 (Honest Stress-Test & 3 Hedge Mechanics)", () => {
  it("clears liquidation on Margin Top-Up, keeps liquidation on Event Insurance, and linearly trims upside on Phoenix Delta Hedge", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);

    // Baseline -15% SOL shock liquidates SOL-PERP
    const baseCrash = runStressTest(HYBRID_SNAPSHOT, a, { priceShocksPct: { SOL: -15 } });
    expect(baseCrash.liquidatedMarkets).toContain("SOL-PERP");

    // 1) Margin Top-Up genuinely pushes liquidation away
    const withTopUp = runStressTest(HYBRID_SNAPSHOT, a, {
      priceShocksPct: { SOL: -15 },
      hedgeOverlay: { kind: "margin_topup", targetPositionId: "jup-sol", topUpUsd: 1600 },
    });
    expect(withTopUp.liquidatedMarkets).not.toContain("SOL-PERP");

    // 2) Binary Event Insurance cushions cash drawdown but HONESTLY still liquidates SOL-PERP
    const withInsurance = runStressTest(HYBRID_SNAPSHOT, a, {
      priceShocksPct: { SOL: -15 },
      hedgeOverlay: {
        kind: "event_insurance",
        asset: "SOL",
        triggerShockPct: -15,
        triggerDirection: "below",
        shares: 600,
        upfrontCostUsd: 96,
      },
    });
    expect(withInsurance.liquidatedMarkets).toContain("SOL-PERP");
    expect(withInsurance.projectedNetWorthUsd).toBeGreaterThan(baseCrash.projectedNetWorthUsd);

    // 3) Linear Phoenix Short Hedge cushions -20% AND honestly trims +20% upside (no free lunch!)
    const curve = buildBeforeAfterCurve(HYBRID_SNAPSHOT, a, "SOL", {
      kind: "phoenix_delta_hedge",
      asset: "SOL",
      side: "SHORT",
      sizeUsd: 7500,
      collateralUsd: 2500,
      upfrontFeeUsd: 2.6,
    });
    const atMinus20 = curve.find((c) => c.shockPct === -20)!;
    const atPlus20 = curve.find((c) => c.shockPct === 20)!;
    expect(atMinus20.afterNetWorthUsd).toBeGreaterThan(atMinus20.beforeNetWorthUsd);
    expect(atPlus20.afterNetWorthUsd).toBeLessThan(atPlus20.beforeNetWorthUsd);
  });

  it("simulates flat-market carry bleed over daysForward and binary YES/NO payoff tables", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);
    const flat30d = runStressTest(HYBRID_SNAPSHOT, a, { priceShocksPct: {}, daysForward: 30 });
    expect(flat30d.projectedNetWorthUsd).toBeLessThan(a.trueNetWorthUsd);

    const binary = buildBinaryPayoffComparison(HYBRID_SNAPSHOT, a, "pred-fomc", "FOMC 25 bps", {
      kind: "event_insurance",
      targetPredictionId: "pred-fomc",
      targetOutcome: "NO",
      shares: 1200,
      upfrontCostUsd: 348,
    });
    expect(binary.ifNoAfterUsd).toBeGreaterThan(binary.ifNoBeforeUsd);
    expect(binary.ifYesAfterUsd).toBeLessThan(binary.ifYesBeforeUsd);
  });

  it("evaluates Playbook alerts and generates BTC-only remedies when clicking Protect on BTC-PERP", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);
    const ws = createPresetWorkspace("wealth");
    const alerts = evaluatePlaybook(a, ws, []);

    expect(alerts.some((p) => p.kind === "margin_topup" && p.preventsLiquidation)).toBe(true);
    expect(alerts.some((p) => p.kind === "phoenix_venue_switch" && p.venue === "phoenix")).toBe(
      true
    );
    expect(alerts.some((p) => p.ruleId === "resolutionCountdownGuard")).toBe(true);

    // Clicking Protect on BTC-PERP MUST target BTC, NEVER SOL!
    const btcPerp = a.perps.find((p) => p.id === "phx-btc")!;
    const btcRemedies = getPositionContextualRemedies({ kind: "perp", position: btcPerp }, a, []);
    expect(btcRemedies.length).toBeGreaterThan(0);
    expect(btcRemedies.every((r) => r.targetAsset === "BTC")).toBe(true);
  });

  it("computes deterministic cross-asset 24h 95% VaR & CVaR, recognizes Short hedges, and triggers varCapGuard", () => {
    const a = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);
    const aRepeat = analyzePortfolio(HYBRID_SNAPSHOT, NOW_MS);

    // 100% deterministic (no Math.random jitter)
    expect(a.varMetrics.var95Usd24h).toBe(aRepeat.varMetrics.var95Usd24h);
    expect(a.varMetrics.var95Usd24h).toBeGreaterThan(500);
    expect(a.varMetrics.var95Usd24h).toBeLessThanOrEqual(a.trueNetWorthUsd);
    expect(a.varMetrics.cvar95Usd24h).toBeGreaterThanOrEqual(a.varMetrics.var95Usd24h);
    expect(a.varMetrics.var95PctNw).toBeCloseTo(
      (a.varMetrics.var95Usd24h / a.trueNetWorthUsd) * 100,
      4
    );

    // Removing the correlated BTC Short hedge should INCREASE crypto 24h VaR!
    const unhedgedSnapshot: PortfolioSnapshot = {
      ...HYBRID_SNAPSHOT,
      perpPositions: HYBRID_SNAPSHOT.perpPositions.filter((p) => p.id !== "phx-btc"),
    };
    const unhedged = analyzePortfolio(unhedgedSnapshot, NOW_MS);
    expect(unhedged.varMetrics.cryptoVar95Usd).toBeGreaterThan(a.varMetrics.cryptoVar95Usd);

    // Pure stablecoin wallet has zero VaR
    const cashOnly: PortfolioSnapshot = {
      ...HYBRID_SNAPSHOT,
      spotAssets: [HYBRID_SNAPSHOT.spotAssets[0]!],
      perpPositions: [],
      predictionPositions: [],
    };
    expect(analyzePortfolio(cashOnly, NOW_MS).varMetrics.var95Usd24h).toBe(0);

    // Tight VaR cap rule triggers a concrete Phoenix Delta Hedge plan
    const ws = createPresetWorkspace("perp");
    ws.hedgeRules.varCapGuard.threshold = 5;
    const alerts = evaluatePlaybook(a, ws, []);
    expect(alerts.some((p) => p.ruleId === "varCapGuard" && p.venue === "phoenix")).toBe(true);
  });
});
