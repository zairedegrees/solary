import type { PortfolioAnalytics } from "@/lib/quant/metrics";
import { predictionSensitivity } from "@/lib/quant/var";
import type { PortfolioSnapshot, PredictionOutcome } from "@/types/portfolio";

export type PredictionOutcomeOverride = "mark" | PredictionOutcome;

export interface MarginTopUpOverlay {
  kind: "margin_topup";
  targetPositionId: string;
  topUpUsd: number;
}

export interface PhoenixDeltaHedgeOverlay {
  kind: "phoenix_delta_hedge";
  asset: string;
  side: "LONG" | "SHORT";
  sizeUsd: number;
  collateralUsd: number;
  upfrontFeeUsd: number;
}

export interface EventInsuranceOverlay {
  kind: "event_insurance";
  asset?: string;
  targetPredictionId?: string;
  targetOutcome?: PredictionOutcome;
  /** Asset % move threshold at or beyond which the binary downside/upside contract pays $1. */
  triggerShockPct?: number;
  triggerDirection?: "below" | "above";
  shares: number;
  upfrontCostUsd: number;
}

export type SimulatedHedgeOverlay =
  MarginTopUpOverlay | PhoenixDeltaHedgeOverlay | EventInsuranceOverlay;

export interface StressScenarioInput {
  /** Asset price shocks in percent, e.g. `{ SOL: -15, BTC: -5 }`. */
  priceShocksPct: Record<string, number>;
  /** Explicit binary overrides by prediction position id. */
  predictionOverrides?: Record<string, PredictionOutcomeOverride>;
  /** Days forward to simulate flat-market carry fee bleed (default 0). */
  daysForward?: number;
  /** Optional honest hedge overlay applied on top of the portfolio. */
  hedgeOverlay?: SimulatedHedgeOverlay;
}

export interface SimulatedPerpOutcome {
  positionId: string;
  market: string;
  simulatedMarkPrice: number;
  simulatedLiqPrice: number;
  simulatedEquityUsd: number;
  liquidated: boolean;
}

export interface StressTestResult {
  projectedNetWorthUsd: number;
  deltaUsd: number;
  deltaPct: number;
  liquidatedMarkets: string[];
  perpOutcomes: SimulatedPerpOutcome[];
  hedgeNetImpactUsd: number;
}

export const STRESS_CURVE_SHOCKS_PCT = [-30, -25, -20, -15, -10, -5, 0, 10, 20];

export interface CurveComparisonPoint {
  shockPct: number;
  beforeNetWorthUsd: number;
  afterNetWorthUsd: number;
}

export interface BinaryPayoffComparison {
  eventLabel: string;
  ifYesBeforeUsd: number;
  ifYesAfterUsd: number;
  ifNoBeforeUsd: number;
  ifNoAfterUsd: number;
}

function getShockForAsset(shocks: Record<string, number>, symbol: string): number {
  const upper = symbol.toUpperCase();
  const normalized =
    upper === "JITOSOL" || upper === "MSOL" || upper === "WSOL"
      ? "SOL"
      : upper === "WBTC"
        ? "BTC"
        : upper === "WETH"
          ? "ETH"
          : upper;
  return shocks[normalized] ?? shocks[upper] ?? 0;
}

/**
 * Runs an instant client-side portfolio stress test (Formula 11) across spot assets,
 * leveraged perps (with exact liquidation cascade and optional flat-market carry bleed),
 * open binary prediction markets (`YES` / `NO` / `mark`), and an optional honest hedge overlay.
 *
 * @param snapshot - Normalized portfolio snapshot.
 * @param analytics - Precomputed baseline portfolio analytics.
 * @param input - Scenario shocks, binary toggles, time horizon, and optional hedge overlay.
 * @returns Projected Net Worth, drawdown, per-position liquidation status, and hedge net impact.
 */
export function runStressTest(
  snapshot: PortfolioSnapshot,
  analytics: PortfolioAnalytics,
  input: StressScenarioInput
): StressTestResult {
  const daysForward = Math.max(0, input.daysForward ?? 0);
  const overrides = input.predictionOverrides ?? {};
  const overlay = input.hedgeOverlay;

  // 1. Spot assets under price shocks
  let simSpotUsd = 0;
  for (const s of snapshot.spotAssets) {
    if (s.isStablecoin) {
      simSpotUsd += s.valueUsd;
    } else {
      const shock = getShockForAsset(input.priceShocksPct, s.symbol);
      simSpotUsd += Math.max(0, s.valueUsd * (1 + shock / 100));
    }
  }

  // 2. Leveraged Perps under price shocks + carry bleed over `daysForward` + optional Margin Top-Up
  let simPerpEquityUsd = 0;
  let topUpCashUsedUsd = 0;
  const liquidatedMarkets: string[] = [];
  const perpOutcomes: SimulatedPerpOutcome[] = [];

  for (const p of analytics.perps) {
    const shock = getShockForAsset(input.priceShocksPct, p.asset);
    const simMark = Math.max(0, p.markPrice * (1 + shock / 100));
    const sign = p.side === "LONG" ? 1 : -1;
    // Jupiter sizes at entry notional, Phoenix at mark notional.
    const sizePrice = p.venue === "jupiter" ? p.entryPrice : p.markPrice;
    const quantity = sizePrice > 0 ? p.sizeUsd / sizePrice : 0;

    // POURQUOI: Un Margin Top-Up transfère du cash libre vers le collatéral de la position,
    // ce qui repousse réellement le prix de liquidation (à la différence d'une Event Insurance).
    let effectiveCollateral = p.collateralUsd;
    let effectiveLiqPrice = p.liquidationPrice;

    if (
      overlay?.kind === "margin_topup" &&
      overlay.targetPositionId === p.id &&
      overlay.topUpUsd > 0
    ) {
      topUpCashUsedUsd += overlay.topUpUsd;
      effectiveCollateral += overlay.topUpUsd;
      if (quantity > 0 && p.liquidationPrice > 0) {
        const liqPriceShift = overlay.topUpUsd / quantity;
        effectiveLiqPrice =
          p.side === "LONG"
            ? Math.max(0, p.liquidationPrice - liqPriceShift)
            : p.liquidationPrice + liqPriceShift;
      }
    }

    const extraCarryFee = p.dailyCarryUsd * daysForward;
    const totalCarryPaid = p.accruedFeeUsd + extraCarryFee;
    const simRawPnl = p.unrealizedPnlUsd + sign * quantity * (simMark - p.markPrice);
    const rawEquity = effectiveCollateral + simRawPnl - totalCarryPaid;

    const hitPriceLiq =
      effectiveLiqPrice > 0 &&
      ((p.side === "LONG" && simMark <= effectiveLiqPrice) ||
        (p.side === "SHORT" && simMark >= effectiveLiqPrice));
    const hitMarginLiq = rawEquity <= p.maintenanceMarginUsd;
    const liquidated = hitPriceLiq || hitMarginLiq;

    const simEquity = liquidated ? 0 : Math.max(0, rawEquity);
    if (liquidated) {
      liquidatedMarkets.push(p.market);
    }
    simPerpEquityUsd += simEquity;

    perpOutcomes.push({
      positionId: p.id,
      market: p.market,
      simulatedMarkPrice: simMark,
      simulatedLiqPrice: effectiveLiqPrice,
      simulatedEquityUsd: simEquity,
      liquidated,
    });
  }

  // 3. Binary Prediction Markets under explicit YES / NO toggles or mark sensitivity
  let simPredUsd = 0;
  for (const pr of analytics.predictions) {
    if (pr.status !== "open") {
      simPredUsd += pr.markValueUsd;
      continue;
    }
    const mode = overrides[pr.id] ?? "mark";
    if (mode === "YES") {
      simPredUsd += pr.outcome === "YES" ? pr.shares : 0;
    } else if (mode === "NO") {
      simPredUsd += pr.outcome === "NO" ? pr.shares : 0;
    } else if (pr.correlatedAsset && pr.correlationBeta) {
      const shock = getShockForAsset(input.priceShocksPct, pr.correlatedAsset);
      const adjMark = Math.max(
        0,
        Math.min(
          1,
          pr.markPrice + (shock / 100) * predictionSensitivity(pr.markPrice) * pr.correlationBeta
        )
      );
      simPredUsd += pr.shares * adjMark;
    } else {
      simPredUsd += pr.markValueUsd;
    }
  }

  // 4. Optional Linear Phoenix Hedge or Binary Event Insurance overlay
  let hedgeNetImpactUsd = 0;
  if (overlay?.kind === "phoenix_delta_hedge") {
    // POURQUOI: Un hedge perp Phoenix est strictement linéaire (delta-1) : il amortit la
    // baisse MAIS réduit aussi symétriquement l'upside si le marché monte.
    const shock = getShockForAsset(input.priceShocksPct, overlay.asset);
    const hedgeSign = overlay.side === "LONG" ? 1 : -1;
    const linearPnl = hedgeSign * overlay.sizeUsd * (shock / 100);
    hedgeNetImpactUsd = Math.max(-overlay.collateralUsd, linearPnl) - overlay.upfrontFeeUsd;
  } else if (overlay?.kind === "event_insurance") {
    let triggered = false;
    if (overlay.targetPredictionId && overlay.targetOutcome) {
      triggered = overrides[overlay.targetPredictionId] === overlay.targetOutcome;
    } else if (overlay.asset && overlay.triggerShockPct !== undefined) {
      const shock = getShockForAsset(input.priceShocksPct, overlay.asset);
      triggered =
        overlay.triggerDirection === "above"
          ? shock >= overlay.triggerShockPct
          : shock <= overlay.triggerShockPct;
    }
    const payout = triggered ? overlay.shares : 0;
    hedgeNetImpactUsd = payout - overlay.upfrontCostUsd;
  }

  const projectedNetWorthUsd = Math.max(
    0,
    simSpotUsd -
      topUpCashUsedUsd +
      simPerpEquityUsd +
      simPredUsd +
      analytics.restingOrdersUsd +
      hedgeNetImpactUsd
  );
  const deltaUsd = projectedNetWorthUsd - analytics.trueNetWorthUsd;
  const deltaPct = analytics.trueNetWorthUsd > 0 ? (deltaUsd / analytics.trueNetWorthUsd) * 100 : 0;

  return {
    projectedNetWorthUsd,
    deltaUsd,
    deltaPct,
    liquidatedMarkets,
    perpOutcomes,
    hedgeNetImpactUsd,
  };
}

/**
 * Generates Before/After Net Worth curve points across [-30% .. +20%] price shocks
 * on `asset` for honest visualization inside the Protect bottom sheet.
 *
 * @param snapshot - Portfolio snapshot.
 * @param analytics - Baseline portfolio analytics.
 * @param asset - Primary asset being stressed (e.g. "SOL" or "BTC").
 * @param hedgeOverlay - Honest hedge overlay to compare against baseline.
 * @returns Ordered shock points with Before and After projected Net Worth.
 */
export function buildBeforeAfterCurve(
  snapshot: PortfolioSnapshot,
  analytics: PortfolioAnalytics,
  asset: string,
  hedgeOverlay: SimulatedHedgeOverlay
): CurveComparisonPoint[] {
  return STRESS_CURVE_SHOCKS_PCT.map((shockPct) => {
    const priceShocksPct = { [asset]: shockPct };
    const before = runStressTest(snapshot, analytics, { priceShocksPct });
    const after = runStressTest(snapshot, analytics, { priceShocksPct, hedgeOverlay });
    return {
      shockPct,
      beforeNetWorthUsd: before.projectedNetWorthUsd,
      afterNetWorthUsd: after.projectedNetWorthUsd,
    };
  });
}

/**
 * Builds a clean 2-column binary payoff comparison ("If YES" vs "If NO", Before vs After)
 * for non-price prediction hedges (e.g. FOMC / Elections / Sports) instead of an irrelevant
 * continuous price curve.
 *
 * @param snapshot - Portfolio snapshot.
 * @param analytics - Baseline portfolio analytics.
 * @param predictionId - Target prediction position id.
 * @param eventLabel - Human-readable event name.
 * @param hedgeOverlay - Opposing binary insurance overlay.
 * @returns Exact Before/After Net Worth for YES and NO resolutions.
 */
export function buildBinaryPayoffComparison(
  snapshot: PortfolioSnapshot,
  analytics: PortfolioAnalytics,
  predictionId: string,
  eventLabel: string,
  hedgeOverlay: EventInsuranceOverlay
): BinaryPayoffComparison {
  const yesBefore = runStressTest(snapshot, analytics, {
    priceShocksPct: {},
    predictionOverrides: { [predictionId]: "YES" },
  });
  const yesAfter = runStressTest(snapshot, analytics, {
    priceShocksPct: {},
    predictionOverrides: { [predictionId]: "YES" },
    hedgeOverlay,
  });
  const noBefore = runStressTest(snapshot, analytics, {
    priceShocksPct: {},
    predictionOverrides: { [predictionId]: "NO" },
  });
  const noAfter = runStressTest(snapshot, analytics, {
    priceShocksPct: {},
    predictionOverrides: { [predictionId]: "NO" },
    hedgeOverlay,
  });

  return {
    eventLabel,
    ifYesBeforeUsd: yesBefore.projectedNetWorthUsd,
    ifYesAfterUsd: yesAfter.projectedNetWorthUsd,
    ifNoBeforeUsd: noBefore.projectedNetWorthUsd,
    ifNoAfterUsd: noAfter.projectedNetWorthUsd,
  };
}
