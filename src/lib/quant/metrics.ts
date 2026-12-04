import { computePortfolioVaR, predictionSensitivity } from "@/lib/quant/var";
import type {
  KpiId,
  PerpPosition,
  PerpVenue,
  PortfolioSnapshot,
  PortfolioVaRMetrics,
  PredictionPosition,
  SmartPresetId,
  VenueCarryRate,
} from "@/types/portfolio";

const TARGET_SAFE_LIQ_DISTANCE_PCT = 25;
const DEFAULT_TAKER_FEE_BPS: Record<PerpVenue, number> = {
  jupiter: 6,
  phoenix: 3.5,
};

export interface VenueArbitrageComparison {
  alternativeVenue: PerpVenue;
  currentAprPct: number;
  alternativeAprPct: number;
  dailySavingsUsd: number;
  monthlySavingsUsd: number;
  switchFrictionUsd: number;
  paybackDays: number | null;
  isWorthSwitching: boolean;
}

export interface AnalyzedPerpPosition extends PerpPosition {
  equityUsd: number;
  netPnlUsd: number;
  roePct: number;
  effectiveLeverage: number;
  totalFrictionUsd: number;
  trueBreakevenPrice: number;
  breakevenGapPct: number;
  /** Signed carry per day: positive = bleed paid, negative = funding earned. */
  dailyCarryUsd: number;
  monthlyCarryUsd: number;
  annualCarryUsd: number;
  carryAprPct: number;
  /** Signed distance to liquidation: negative for LONG (-11.8%), positive for SHORT (+27.8%). */
  signedDistanceToLiqPct: number | null;
  absDistanceToLiqPct: number | null;
  /** Unsigned USD delta at mark (quantity x mark). */
  markNotionalUsd: number;
  /** Exact USDC collateral top-up needed to reach 25% liquidation buffer. */
  marginTopUpTo25PctUsd: number;
  /** Days until carry fees drain available margin buffer if price stays flat (null if earning carry). */
  feeRunwayDays: number | null;
  venueArbitrage: VenueArbitrageComparison | null;
}

export interface AnalyzedPredictionPosition extends PredictionPosition {
  costBasisUsd: number;
  markValueUsd: number;
  truePnlUsd: number;
  roiPct: number;
  /** Gross $1/share payout if outcome wins (0 if already expired/resolved). */
  grossMaxPayoutUsd: number;
  /** Net profit above cost basis if outcome wins (0 if already expired/resolved). */
  maxNetProfitUsd: number;
  /** Asymmetric risk/reward ratio: (1 - avgEntry) / avgEntry (0 if not open). */
  riskRewardRatio: number;
  /** Implied orderbook/AMM overround spread in %: max(0, yesAsk + noAsk - 1) * 100. */
  marketSpreadPct: number | null;
  daysUntilResolution: number | null;
}

export interface AssetDeltaExposure {
  asset: string;
  spotDeltaUsd: number;
  perpDeltaUsd: number;
  predictionDeltaUsd: number;
  netDeltaUsd: number;
  exposurePctOfNetWorth: number;
  hasCrossProtocolOverlap: boolean;
}

export interface PortfolioAnalytics {
  asOfMs: number;
  trueNetWorthUsd: number;
  spotTotalUsd: number;
  stablecoinCashUsd: number;
  spotNonStableUsd: number;
  freeCashUsd: number;
  lockedCapitalUsd: number;
  perpEquityUsd: number;
  perpCollateralUsd: number;
  perpNotionalUsd: number;
  predictionMarkValueUsd: number;
  restingOrdersUsd: number;
  effectiveLeverage: number;
  marginUtilizationPct: number;
  /** Net daily carry across all perps (positive = paid, negative = earned). */
  netDailyCarryUsd: number;
  /** Gross daily carry bleed across fee-paying positions only (>= 0). */
  grossDailyBleedUsd: number;
  grossAnnualBleedUsd: number;
  weightedCarryAprPct: number;
  closestLiquidation: {
    positionId: string;
    market: string;
    venue: PerpVenue;
    side: "LONG" | "SHORT";
    liquidationPrice: number;
    signedDistancePct: number;
    absDistancePct: number;
    marginTopUpTo25PctUsd: number;
  } | null;
  shortestFeeRunway: {
    positionId: string;
    market: string;
    days: number;
  } | null;
  bestVenueSwitch: {
    positionId: string;
    market: string;
    fromVenue: PerpVenue;
    toVenue: PerpVenue;
    monthlySavingsUsd: number;
    paybackDays: number;
  } | null;
  predictionTruePnlUsd: number;
  predictionExpiredLossUsd: number;
  predictionOpenCount: number;
  predictionAvgSpreadPct: number | null;
  nextResolution: {
    positionId: string;
    question: string;
    venue: PredictionPosition["venue"];
    resolutionDateIso: string;
    daysUntilResolution: number;
    markValueUsd: number;
  } | null;
  assetDeltas: AssetDeltaExposure[];
  overlappingAssets: string[];
  diversificationScore: number;
  varMetrics: PortfolioVaRMetrics;
  recommendedPreset: Exclude<SmartPresetId, "custom">;
  perps: AnalyzedPerpPosition[];
  predictions: AnalyzedPredictionPosition[];
}

export const SMART_PRESET_KPIS: Record<Exclude<SmartPresetId, "custom">, KpiId[]> = {
  wealth: ["var95", "dailyBleed", "closestLiq", "freeCash", "diversification"],
  perp: ["var95", "dailyBleed", "closestLiq", "feeRunway", "netDelta", "effectiveLeverage"],
  prediction: ["predictionTruePnl", "var95", "lockedCapital", "freeCash", "nextResolution"],
};

function normalizeUnderlyingAsset(symbol: string): string {
  const upper = symbol.toUpperCase();
  if (upper === "JITOSOL" || upper === "MSOL" || upper === "WSOL") return "SOL";
  if (upper === "WBTC") return "BTC";
  if (upper === "WETH") return "ETH";
  return upper;
}

/**
 * Recommends the best Smart Preset based on actual wallet composition so a 100%
 * Prediction Markets trader never sees irrelevant liquidation/perp KPIs by default.
 *
 * @param snapshot - Normalized portfolio snapshot.
 * @returns Recommended preset id (`wealth`, `perp`, or `prediction`).
 */
export function detectRecommendedPreset(
  snapshot: PortfolioSnapshot
): Exclude<SmartPresetId, "custom"> {
  const hasPerps = snapshot.perpPositions.length > 0;
  const hasPredictions = snapshot.predictionPositions.length > 0;

  if (!hasPerps && hasPredictions) return "prediction";
  if (hasPerps && !hasPredictions) return "perp";
  return "wealth";
}

/**
 * Computes honest Expected Value (EV) only when the trader supplies their own
 * probability estimate `customProb` (0..1), avoiding artificial hardcoded edges.
 *
 * @param shares - Number of binary outcome contracts held.
 * @param markPrice - Current market price per share (0..1).
 * @param customProb - User's estimated true probability (0..1).
 * @returns Expected net value in USD relative to current mark value.
 */
export function computeCustomPredictionEv(
  shares: number,
  markPrice: number,
  customProb: number
): number {
  const clampedProb = Math.max(0, Math.min(1, customProb));
  return shares * (clampedProb - markPrice);
}

/**
 * Computes all per-position perp risk, carry, breakeven, fee runway, margin top-up,
 * and cross-venue arbitrage metrics (Formulas 5–9).
 *
 * @param pos - Normalized open perp position.
 * @param venueRates - Live Jupiter & Phoenix carry rates.
 * @param targetSafeLiqPct - Target liquidation buffer % for margin top-up (default 25%).
 * @returns Enriched perp position analytics.
 */
export function analyzePerpPosition(
  pos: PerpPosition,
  venueRates: VenueCarryRate[],
  targetSafeLiqPct = TARGET_SAFE_LIQ_DISTANCE_PCT
): AnalyzedPerpPosition {
  const sign = pos.side === "LONG" ? 1 : -1;
  const netPnlUsd = pos.unrealizedPnlUsd - pos.accruedFeeUsd;
  const equityUsd = Math.max(0, pos.collateralUsd + netPnlUsd);
  const roePct = pos.collateralUsd > 0 ? (netPnlUsd / pos.collateralUsd) * 100 : 0;
  const effectiveLeverage = equityUsd > 0 ? pos.sizeUsd / equityUsd : Infinity;

  const totalFrictionUsd = Math.max(0, pos.accruedFeeUsd) + pos.openCloseFeeEstUsd;
  const trueBreakevenPrice =
    pos.sizeUsd > 0 && pos.entryPrice > 0
      ? pos.entryPrice * (1 + sign * (totalFrictionUsd / pos.sizeUsd))
      : pos.entryPrice;

  // Gap % needed in the position's favorable direction from markPrice to reach true breakeven
  const breakevenGapPct =
    pos.markPrice > 0 ? sign * ((trueBreakevenPrice - pos.markPrice) / pos.markPrice) * 100 : 0;

  const dailyCarryUsd = pos.sizeUsd * pos.hourlyCarryRate * 24;
  const monthlyCarryUsd = dailyCarryUsd * 30;
  const annualCarryUsd = dailyCarryUsd * 365;
  const carryAprPct = pos.hourlyCarryRate * 24 * 365 * 100;

  // POURQUOI: Distance signée par rapport au prix actuel — négative pour un LONG
  // (baisse requise pour liquider) et positive pour un SHORT (hausse requise pour liquider).
  // Une position déjà au-delà de sa liquidation est à distance 0, sans inversion de signe.
  let signedDistanceToLiqPct: number | null = null;
  let absDistanceToLiqPct: number | null = null;
  let bufferPct: number | null = null;
  if (pos.liquidationPrice > 0 && pos.markPrice > 0) {
    bufferPct = sign * ((pos.markPrice - pos.liquidationPrice) / pos.markPrice) * 100;
    signedDistanceToLiqPct = bufferPct > 0 ? -sign * bufferPct : 0;
    absDistanceToLiqPct = Math.abs(signedDistanceToLiqPct);
  }

  // Jupiter sizes at entry notional (quantity = size / entry), Phoenix at mark notional.
  const markNotionalUsd =
    pos.venue === "jupiter" && pos.entryPrice > 0
      ? (pos.sizeUsd * pos.markPrice) / pos.entryPrice
      : pos.sizeUsd;
  const marginTopUpTo25PctUsd =
    bufferPct !== null && bufferPct < targetSafeLiqPct
      ? markNotionalUsd * ((targetSafeLiqPct - bufferPct) / 100)
      : 0;

  const marginBufferUsd = Math.max(0, equityUsd - pos.maintenanceMarginUsd);
  const feeRunwayDays = dailyCarryUsd > 0 ? marginBufferUsd / dailyCarryUsd : null;

  // Cross-venue carry arbitrage (Jupiter Borrow vs Phoenix Funding)
  const alternativeVenue: PerpVenue = pos.venue === "jupiter" ? "phoenix" : "jupiter";
  const altRate = venueRates.find(
    (r) => r.venue === alternativeVenue && r.asset === pos.asset && r.side === pos.side
  );
  const currentRateInfo = venueRates.find(
    (r) => r.venue === pos.venue && r.asset === pos.asset && r.side === pos.side
  );

  let venueArbitrage: VenueArbitrageComparison | null = null;
  if (altRate) {
    const dailySavingsUsd = pos.sizeUsd * (pos.hourlyCarryRate - altRate.hourlyRate) * 24;
    const monthlySavingsUsd = dailySavingsUsd * 30;
    const currentBps = currentRateInfo?.takerFeeBps ?? DEFAULT_TAKER_FEE_BPS[pos.venue];
    const switchFrictionUsd = (pos.sizeUsd * (currentBps + altRate.takerFeeBps)) / 10_000;
    const paybackDays = dailySavingsUsd > 0 ? switchFrictionUsd / dailySavingsUsd : null;

    venueArbitrage = {
      alternativeVenue,
      currentAprPct: carryAprPct,
      alternativeAprPct: altRate.hourlyRate * 24 * 365 * 100,
      dailySavingsUsd,
      monthlySavingsUsd,
      switchFrictionUsd,
      paybackDays,
      isWorthSwitching: monthlySavingsUsd >= 5 && paybackDays !== null && paybackDays <= 14,
    };
  }

  return {
    ...pos,
    equityUsd,
    netPnlUsd,
    roePct,
    effectiveLeverage,
    totalFrictionUsd,
    trueBreakevenPrice,
    breakevenGapPct,
    dailyCarryUsd,
    monthlyCarryUsd,
    annualCarryUsd,
    carryAprPct,
    signedDistanceToLiqPct,
    absDistanceToLiqPct,
    markNotionalUsd,
    marginTopUpTo25PctUsd,
    feeRunwayDays,
    venueArbitrage,
  };
}

/**
 * Computes honest Prediction Market metrics (Formula 10):
 * distinguishes Cost Basis, Gross Payout, and Max Net Profit, zeroes potential gain on
 * expired/resolved tickets, and computes Market Spread (Vig) when quotes are available.
 *
 * @param pos - Normalized prediction position.
 * @param nowMs - Current timestamp in milliseconds (injectable for deterministic tests).
 * @returns Enriched prediction position analytics.
 */
export function analyzePredictionPosition(
  pos: PredictionPosition,
  nowMs = Date.now()
): AnalyzedPredictionPosition {
  const isOpen = pos.status === "open";
  const costBasisUsd = pos.shares * pos.avgEntryPrice;
  const markValueUsd = isOpen || pos.status === "claimable" ? pos.shares * pos.markPrice : 0;
  const truePnlUsd = markValueUsd - costBasisUsd;
  const roiPct = costBasisUsd > 0 ? (truePnlUsd / costBasisUsd) * 100 : 0;

  const grossMaxPayoutUsd = isOpen ? pos.shares : 0;
  const maxNetProfitUsd = isOpen ? pos.shares * (1 - pos.avgEntryPrice) : 0;
  const riskRewardRatio =
    isOpen && pos.avgEntryPrice > 0 ? (1 - pos.avgEntryPrice) / pos.avgEntryPrice : 0;

  const marketSpreadPct =
    isOpen && pos.yesAsk !== undefined && pos.noAsk !== undefined
      ? Math.max(0, (pos.yesAsk + pos.noAsk - 1) * 100)
      : null;

  let daysUntilResolution: number | null = null;
  if (isOpen && pos.resolutionDateIso) {
    const targetMs = Date.parse(pos.resolutionDateIso);
    if (Number.isFinite(targetMs)) {
      daysUntilResolution = (targetMs - nowMs) / (1000 * 60 * 60 * 24);
    }
  }

  return {
    ...pos,
    costBasisUsd,
    markValueUsd,
    truePnlUsd,
    roiPct,
    grossMaxPayoutUsd,
    maxNetProfitUsd,
    riskRewardRatio,
    marketSpreadPct,
    daysUntilResolution,
  };
}

/**
 * Computes full portfolio-level financial analytics (Formulas 1–10) with strict 100%
 * balance reconciliation (`spot + perpEquity + predictions + restingOrders === trueNetWorth`).
 *
 * @param snapshot - Normalized multi-wallet Solana portfolio snapshot.
 * @param nowMs - Current timestamp in milliseconds.
 * @returns Complete `PortfolioAnalytics` ready for Home, Positions, Simulate, and Playbook.
 */
export function analyzePortfolio(
  snapshot: PortfolioSnapshot,
  nowMs = Date.now()
): PortfolioAnalytics {
  const perps = snapshot.perpPositions.map((p) => analyzePerpPosition(p, snapshot.venueRates));
  const predictions = snapshot.predictionPositions.map((p) => analyzePredictionPosition(p, nowMs));

  const spotTotalUsd = snapshot.spotAssets.reduce((sum, a) => sum + a.valueUsd, 0);
  const stablecoinCashUsd = snapshot.spotAssets
    .filter((a) => a.isStablecoin)
    .reduce((sum, a) => sum + a.valueUsd, 0);
  const spotNonStableUsd = spotTotalUsd - stablecoinCashUsd;
  const freeCashUsd = snapshot.spotAssets
    .filter((a) => a.isStablecoin || a.symbol.toUpperCase() === "SOL")
    .reduce((sum, a) => sum + a.valueUsd, 0);

  const perpEquityUsd = perps.reduce((sum, p) => sum + p.equityUsd, 0);
  const perpCollateralUsd = perps.reduce((sum, p) => sum + p.collateralUsd, 0);
  const perpNotionalUsd = perps.reduce((sum, p) => sum + p.sizeUsd, 0);
  const predictionMarkValueUsd = predictions.reduce((sum, p) => sum + p.markValueUsd, 0);
  const restingOrdersUsd = snapshot.restingOrders.reduce((sum, o) => sum + o.lockedUsd, 0);

  // POURQUOI: Somme stricte garantissant 100% de réconciliation entre le solde global
  // affiché en Hero et la somme des poches visibles (zéro "argent fantôme").
  const trueNetWorthUsd = spotTotalUsd + perpEquityUsd + predictionMarkValueUsd + restingOrdersUsd;
  const lockedCapitalUsd = perpCollateralUsd + predictionMarkValueUsd + restingOrdersUsd;

  const effectiveLeverage = trueNetWorthUsd > 0 ? perpNotionalUsd / trueNetWorthUsd : 0;
  const marginUtilizationPct =
    freeCashUsd + perpCollateralUsd > 0
      ? (perpCollateralUsd / (freeCashUsd + perpCollateralUsd)) * 100
      : 0;

  const netDailyCarryUsd = perps.reduce((sum, p) => sum + p.dailyCarryUsd, 0);
  const grossDailyBleedUsd = perps.reduce((sum, p) => sum + Math.max(0, p.dailyCarryUsd), 0);
  const grossAnnualBleedUsd = grossDailyBleedUsd * 365;
  const weightedCarryAprPct =
    perpNotionalUsd > 0 ? ((netDailyCarryUsd * 365) / perpNotionalUsd) * 100 : 0;

  // Closest liquidation across all venues
  let closestLiquidation: PortfolioAnalytics["closestLiquidation"] = null;
  for (const p of perps) {
    if (p.absDistanceToLiqPct === null || p.signedDistanceToLiqPct === null) continue;
    if (!closestLiquidation || p.absDistanceToLiqPct < closestLiquidation.absDistancePct) {
      closestLiquidation = {
        positionId: p.id,
        market: p.market,
        venue: p.venue,
        side: p.side,
        liquidationPrice: p.liquidationPrice,
        signedDistancePct: p.signedDistanceToLiqPct,
        absDistancePct: p.absDistanceToLiqPct,
        marginTopUpTo25PctUsd: p.marginTopUpTo25PctUsd,
      };
    }
  }

  // Shortest Fee Runway
  let shortestFeeRunway: PortfolioAnalytics["shortestFeeRunway"] = null;
  for (const p of perps) {
    if (p.feeRunwayDays === null) continue;
    if (!shortestFeeRunway || p.feeRunwayDays < shortestFeeRunway.days) {
      shortestFeeRunway = { positionId: p.id, market: p.market, days: p.feeRunwayDays };
    }
  }

  // Best cross-venue switch (e.g. Jupiter Borrow -> Phoenix Funding)
  let bestVenueSwitch: PortfolioAnalytics["bestVenueSwitch"] = null;
  for (const p of perps) {
    const arb = p.venueArbitrage;
    if (!arb || !arb.isWorthSwitching || arb.paybackDays === null) continue;
    if (!bestVenueSwitch || arb.monthlySavingsUsd > bestVenueSwitch.monthlySavingsUsd) {
      bestVenueSwitch = {
        positionId: p.id,
        market: p.market,
        fromVenue: p.venue,
        toVenue: arb.alternativeVenue,
        monthlySavingsUsd: arb.monthlySavingsUsd,
        paybackDays: arb.paybackDays,
      };
    }
  }

  // Prediction Market aggregates
  const predictionTruePnlUsd = predictions.reduce((sum, p) => sum + p.truePnlUsd, 0);
  const predictionExpiredLossUsd = predictions
    .filter((p) => p.status === "expired_unredeemed" && p.truePnlUsd < 0)
    .reduce((sum, p) => sum + Math.abs(p.truePnlUsd), 0);
  const openPredictions = predictions.filter((p) => p.status === "open");
  const spreadValues = openPredictions
    .map((p) => p.marketSpreadPct)
    .filter((v): v is number => v !== null);
  const predictionAvgSpreadPct =
    spreadValues.length > 0
      ? spreadValues.reduce((sum, v) => sum + v, 0) / spreadValues.length
      : null;

  let nextResolution: PortfolioAnalytics["nextResolution"] = null;
  for (const pr of openPredictions) {
    if (pr.resolutionDateIso === null || pr.daysUntilResolution === null) continue;
    if (pr.daysUntilResolution < 0) continue;
    if (!nextResolution || pr.daysUntilResolution < nextResolution.daysUntilResolution) {
      nextResolution = {
        positionId: pr.id,
        question: pr.question,
        venue: pr.venue,
        resolutionDateIso: pr.resolutionDateIso,
        daysUntilResolution: pr.daysUntilResolution,
        markValueUsd: pr.markValueUsd,
      };
    }
  }

  // Signed Net Delta per underlying asset (Spot + Perps + Correlated Predictions)
  const deltaMap = new Map<
    string,
    { spot: number; perp: number; pred: number; hasLongPerp: boolean; hasShortPerp: boolean }
  >();

  const ensureAsset = (asset: string) => {
    const key = normalizeUnderlyingAsset(asset);
    let entry = deltaMap.get(key);
    if (!entry) {
      entry = { spot: 0, perp: 0, pred: 0, hasLongPerp: false, hasShortPerp: false };
      deltaMap.set(key, entry);
    }
    return entry;
  };

  for (const s of snapshot.spotAssets) {
    if (s.isStablecoin) continue;
    ensureAsset(s.symbol).spot += s.valueUsd;
  }

  for (const p of perps) {
    const entry = ensureAsset(p.asset);
    const sign = p.side === "LONG" ? 1 : -1;
    entry.perp += sign * p.markNotionalUsd;
    if (p.side === "LONG") entry.hasLongPerp = true;
    else entry.hasShortPerp = true;
  }

  for (const pr of openPredictions) {
    if (!pr.correlatedAsset || !pr.correlationBeta) continue;
    const entry = ensureAsset(pr.correlatedAsset);
    entry.pred += pr.correlationBeta * pr.shares * predictionSensitivity(pr.markPrice);
  }

  const assetDeltas: AssetDeltaExposure[] = [];
  const overlappingAssets: string[] = [];

  for (const [asset, d] of deltaMap.entries()) {
    const netDeltaUsd = d.spot + d.perp + d.pred;
    const hasCrossProtocolOverlap = (d.perp > 0 && d.pred > 0) || (d.perp < 0 && d.pred < 0);
    if (hasCrossProtocolOverlap) {
      overlappingAssets.push(asset);
    }
    assetDeltas.push({
      asset,
      spotDeltaUsd: d.spot,
      perpDeltaUsd: d.perp,
      predictionDeltaUsd: d.pred,
      netDeltaUsd,
      exposurePctOfNetWorth: trueNetWorthUsd > 0 ? (netDeltaUsd / trueNetWorthUsd) * 100 : 0,
      hasCrossProtocolOverlap,
    });
  }
  assetDeltas.sort((a, b) => Math.abs(b.netDeltaUsd) - Math.abs(a.netDeltaUsd));

  // Diversification Score (/100) using HHI across independent risk buckets
  const categoryBuckets = new Map<string, number>();
  for (const ad of assetDeltas) {
    if (Math.abs(ad.netDeltaUsd) > 1) {
      categoryBuckets.set(`asset:${ad.asset}`, Math.abs(ad.netDeltaUsd));
    }
  }
  if (stablecoinCashUsd > 1) {
    categoryBuckets.set("cash:stable", stablecoinCashUsd);
  }
  for (const pr of openPredictions) {
    if (pr.correlatedAsset && pr.correlationBeta) continue; // already counted in asset delta
    const key = `pred:${pr.category.toLowerCase()}`;
    categoryBuckets.set(key, (categoryBuckets.get(key) ?? 0) + pr.markValueUsd);
  }

  const bucketValues = [...categoryBuckets.values()];
  const bucketTotal = bucketValues.reduce((sum, v) => sum + v, 0);
  let diversificationScore = 100;
  if (bucketTotal > 0) {
    const hhi = bucketValues.reduce((sum, v) => sum + Math.pow(v / bucketTotal, 2), 0);
    const rawScore = 100 * (1 - hhi) - overlappingAssets.length * 10;
    diversificationScore = Math.max(5, Math.min(100, Math.round(rawScore)));
  }

  const varMetrics = computePortfolioVaR(snapshot, perps, predictions, trueNetWorthUsd);

  return {
    asOfMs: nowMs,
    trueNetWorthUsd,
    spotTotalUsd,
    stablecoinCashUsd,
    spotNonStableUsd,
    freeCashUsd,
    lockedCapitalUsd,
    perpEquityUsd,
    perpCollateralUsd,
    perpNotionalUsd,
    predictionMarkValueUsd,
    restingOrdersUsd,
    effectiveLeverage,
    marginUtilizationPct,
    netDailyCarryUsd,
    grossDailyBleedUsd,
    grossAnnualBleedUsd,
    weightedCarryAprPct,
    closestLiquidation,
    shortestFeeRunway,
    bestVenueSwitch,
    predictionTruePnlUsd,
    predictionExpiredLossUsd,
    predictionOpenCount: openPredictions.length,
    predictionAvgSpreadPct,
    nextResolution,
    assetDeltas,
    overlappingAssets,
    diversificationScore,
    varMetrics,
    recommendedPreset: detectRecommendedPreset(snapshot),
    perps,
    predictions,
  };
}
