import type { AnalyzedPerpPosition, AnalyzedPredictionPosition } from "@/lib/quant/metrics";
import type { PortfolioSnapshot, PortfolioVaRMetrics } from "@/types/portfolio";

const SCENARIO_COUNT = 2048;
const CRYPTO_MARKET_CORR = 0.78; // Common crypto beta across BTC/SOL/ETH/alts
const MARKET_FACTOR_WEIGHT = Math.sqrt(CRYPTO_MARKET_CORR);
const IDIO_FACTOR_WEIGHT = Math.sqrt(1 - CRYPTO_MARKET_CORR);

/**
 * Calibrated 1-day historical return volatilities (annualized vol / sqrt(365)).
 * Stablecoins are explicitly 0.0; altcoins default conservatively to 6.2%/day.
 */
const DAILY_VOLATILITY_BY_ASSET: Record<string, number> = {
  BTC: 0.033,
  ETH: 0.04,
  SOL: 0.052,
  JUP: 0.062,
  BONK: 0.085,
  WIF: 0.085,
};
const DEFAULT_ALT_DAILY_VOL = 0.062;

function normalizeAsset(symbol: string): string {
  const upper = symbol.toUpperCase();
  if (upper === "JITOSOL" || upper === "MSOL" || upper === "WSOL") return "SOL";
  if (upper === "WBTC") return "BTC";
  if (upper === "WETH") return "ETH";
  return upper;
}

function getDailyVolatility(asset: string): number {
  return DAILY_VOLATILITY_BY_ASSET[normalizeAsset(asset)] ?? DEFAULT_ALT_DAILY_VOL;
}

/**
 * Deterministic van der Corput / Halton quasi-random sequence in (0, 1).
 * Avoids `Math.random()` so VaR numbers stay 100% reproducible across renders and tests.
 */
function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return Math.min(1 - 1e-9, Math.max(1e-9, result));
}

/** Uniform (0, 1) stream seeded by a stable id, so a draw never depends on position order. */
function seededUniforms(key: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < key.length; i += 1) state = Math.imul(state ^ key.charCodeAt(i), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
}

/** Binary price move per 100% move of its correlated asset (logistic slope, 1 at p = 0.5). */
export function predictionSensitivity(markPrice: number): number {
  return 4 * markPrice * (1 - markPrice);
}

/**
 * Converts two independent uniform (0, 1) draws into a standard normal variate Z ~ N(0, 1).
 */
function boxMuller(u1: number, u2: number): number {
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Extracts 95% VaR and Conditional VaR (Expected Shortfall) from a scenario PnL array.
 */
function summarizeTailRisk(pnls: number[], capUsd: number): { var95: number; cvar95: number } {
  if (pnls.length === 0 || capUsd <= 0) {
    return { var95: 0, cvar95: 0 };
  }
  const sorted = [...pnls].sort((a, b) => a - b); // Worst (most negative) PnLs first
  const tailIndex = Math.max(0, Math.floor(sorted.length * 0.05) - 1);
  const varPnl = sorted[tailIndex] ?? 0;
  const var95 = Math.min(capUsd, Math.max(0, -varPnl));

  const tailCount = Math.max(1, Math.floor(sorted.length * 0.05));
  let tailSum = 0;
  for (let i = 0; i < tailCount; i += 1) {
    tailSum += sorted[i] ?? 0;
  }
  const avgTailPnl = tailSum / tailCount;
  const cvar95 = Math.min(capUsd, Math.max(var95, -avgTailPnl));

  return { var95, cvar95 };
}

/**
 * Computes institutional-grade 24h 95% Value at Risk (VaR) and Conditional VaR (CVaR)
 * across Spot, Leveraged Perps (with exact liquidation loss floors), and open Prediction Markets.
 *
 * Uses a deterministic 2048-scenario simulation (Halton market factor + seeded per-asset draws)
 * so cross-asset hedges (e.g. BTC Short vs SOL Long) genuinely reduce VaR while
 * liquidation non-linearities and binary prediction tails are modeled honestly.
 *
 * @param snapshot - Normalized portfolio snapshot.
 * @param perps - Analyzed open perp positions.
 * @param predictions - Analyzed prediction positions.
 * @param trueNetWorthUsd - Total consolidated Net Worth (USD).
 * @returns Full `PortfolioVaRMetrics` summary.
 */
export function computePortfolioVaR(
  snapshot: PortfolioSnapshot,
  perps: AnalyzedPerpPosition[],
  predictions: AnalyzedPredictionPosition[],
  trueNetWorthUsd: number
): PortfolioVaRMetrics {
  // POURQUOI: Simulation Monte Carlo déterministe (2048 scénarios) plutôt
  // qu'une simple VaR linéaire Δ·σ afin de modéliser réellement la troncature de liquidation
  // des Perps, la réduction de risque des hedges corrélés (Short BTC vs Long SOL) et le risque binaire.
  const openPredictions = predictions.filter((p) => p.status === "open" && p.markValueUsd > 0);
  const nonStableSpot = snapshot.spotAssets.filter((a) => !a.isStablecoin && a.valueUsd > 0);

  if (
    trueNetWorthUsd <= 0 ||
    (nonStableSpot.length === 0 && perps.length === 0 && openPredictions.length === 0)
  ) {
    return {
      var95Usd24h: 0,
      var95PctNw: 0,
      cvar95Usd24h: 0,
      cryptoVar95Usd: 0,
      predictionVar95Usd: 0,
      diversificationBenefitUsd: 0,
      confidencePct: 95,
      horizonHours: 24,
      scenarioCount: SCENARIO_COUNT,
    };
  }

  // Collect unique non-stable crypto underlyings present in Spot, Perps, or correlated Predictions
  const assetSet = new Set<string>();
  for (const s of nonStableSpot) assetSet.add(normalizeAsset(s.symbol));
  for (const p of perps) assetSet.add(normalizeAsset(p.asset));
  for (const pr of openPredictions) {
    if (pr.correlatedAsset && pr.correlationBeta) {
      assetSet.add(normalizeAsset(pr.correlatedAsset));
    }
  }
  const assets = [...assetSet];
  const idioDraws = new Map(assets.map((a) => [a, seededUniforms(`asset:${a}`)]));
  const oddsDraws = openPredictions.map((pr) => seededUniforms(`prediction:${pr.id}`));

  const totalPnls: number[] = new Array(SCENARIO_COUNT);
  const cryptoPnls: number[] = new Array(SCENARIO_COUNT);
  const predictionPnls: number[] = new Array(SCENARIO_COUNT);

  for (let sIdx = 0; sIdx < SCENARIO_COUNT; sIdx += 1) {
    const n = sIdx + 1;
    // Common crypto market factor Z_m ~ N(0, 1)
    const zMarket = boxMuller(halton(n, 2), halton(n, 3));

    // Per-asset 24h arithmetic returns (bounded above -95% so prices stay positive)
    const assetReturns = new Map<string, number>();
    for (const [asset, draw] of idioDraws) {
      const zIdio = boxMuller(draw(), draw());
      const zAsset = MARKET_FACTOR_WEIGHT * zMarket + IDIO_FACTOR_WEIGHT * zIdio;
      const sigma = getDailyVolatility(asset);
      // Log-normal 1-day return: exp(-0.5*sigma^2 + sigma*Z) - 1
      const ret = Math.max(-0.95, Math.exp(-0.5 * sigma * sigma + sigma * zAsset) - 1);
      assetReturns.set(asset, ret);
    }

    // 1. Crypto PnL: Spot + Perps (with exact liquidation loss cap + 1-day carry bleed)
    let cryptoPnl = 0;
    for (const spot of nonStableSpot) {
      const ret = assetReturns.get(normalizeAsset(spot.symbol)) ?? 0;
      cryptoPnl += spot.valueUsd * ret;
    }

    for (const perp of perps) {
      const ret = assetReturns.get(normalizeAsset(perp.asset)) ?? 0;
      const sign = perp.side === "LONG" ? 1 : -1;
      const shockedPrice = Math.max(0.000001, perp.markPrice * (1 + ret));
      const liquidated =
        perp.liquidationPrice > 0 &&
        (perp.side === "LONG"
          ? shockedPrice <= perp.liquidationPrice
          : shockedPrice >= perp.liquidationPrice);

      if (liquidated) {
        // Isolated margin loss caps cleanly at current perp equity
        cryptoPnl += -perp.equityUsd;
      } else {
        const rawPnl = sign * perp.markNotionalUsd * ret - perp.dailyCarryUsd;
        cryptoPnl += Math.max(-perp.equityUsd, rawPnl);
      }
    }

    // 2. Prediction Markets PnL (correlated crypto repricing OR binary / 24h odds move)
    let predPnl = 0;
    for (let pIdx = 0; pIdx < openPredictions.length; pIdx += 1) {
      const pr = openPredictions[pIdx]!;
      if (pr.correlatedAsset && pr.correlationBeta) {
        const ret = assetReturns.get(normalizeAsset(pr.correlatedAsset)) ?? 0;
        const sensitivity = predictionSensitivity(pr.markPrice);
        const shockedProb = Math.max(
          0,
          Math.min(1, pr.markPrice + pr.correlationBeta * ret * sensitivity)
        );
        predPnl += pr.shares * shockedProb - pr.markValueUsd;
      } else {
        const uDraw = oddsDraws[pIdx]!();
        const days = pr.daysUntilResolution;
        if (days !== null && days <= 2) {
          // Near-term binary event can resolve to $0 or $1 within 24–48h
          const wins = uDraw < pr.markPrice;
          predPnl += (wins ? pr.shares : 0) - pr.markValueUsd;
        } else {
          // Longer-dated binary contract: 24h implied-probability mark-to-market volatility
          const u2 = oddsDraws[pIdx]!();
          const zOdds = boxMuller(uDraw, u2);
          const oddsVol = Math.min(0.22, Math.sqrt(pr.markPrice * (1 - pr.markPrice)) * 0.45);
          const shockedProb = Math.max(0, Math.min(1, pr.markPrice + zOdds * oddsVol));
          predPnl += pr.shares * shockedProb - pr.markValueUsd;
        }
      }
    }

    cryptoPnls[sIdx] = cryptoPnl;
    predictionPnls[sIdx] = predPnl;
    totalPnls[sIdx] = cryptoPnl + predPnl;
  }

  const totalTail = summarizeTailRisk(totalPnls, trueNetWorthUsd);
  const cryptoCap =
    nonStableSpot.reduce((s, a) => s + a.valueUsd, 0) + perps.reduce((s, p) => s + p.equityUsd, 0);
  const predCap = openPredictions.reduce((s, p) => s + p.markValueUsd, 0);

  const cryptoTail = summarizeTailRisk(cryptoPnls, cryptoCap);
  const predTail = summarizeTailRisk(predictionPnls, predCap);
  const diversificationBenefitUsd = Math.max(
    0,
    cryptoTail.var95 + predTail.var95 - totalTail.var95
  );

  return {
    var95Usd24h: totalTail.var95,
    var95PctNw: trueNetWorthUsd > 0 ? (totalTail.var95 / trueNetWorthUsd) * 100 : 0,
    cvar95Usd24h: totalTail.cvar95,
    cryptoVar95Usd: cryptoTail.var95,
    predictionVar95Usd: predTail.var95,
    diversificationBenefitUsd,
    confidencePct: 95,
    horizonHours: 24,
    scenarioCount: SCENARIO_COUNT,
  };
}
