import { formatUsdExact } from "@/lib/format";
import type {
  AnalyzedPerpPosition,
  AnalyzedPredictionPosition,
  PortfolioAnalytics,
} from "@/lib/quant/metrics";
import { analyzePerpPosition, SMART_PRESET_KPIS } from "@/lib/quant/metrics";
import { STRESS_CURVE_SHOCKS_PCT, type SimulatedHedgeOverlay } from "@/lib/quant/stressTest";
import { computePortfolioVaR } from "@/lib/quant/var";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import type {
  HedgeRecommendation,
  HedgeRuleConfig,
  HedgeRuleId,
  PortfolioSnapshot,
  SmartPresetId,
  WorkspaceConfig,
} from "@/types/portfolio";

const CONSERVATIVE_HEDGE_LEVERAGE = 3; // 3x hedge margin for Phoenix Delta Shield
const PHOENIX_TAKER_RATE = 0.00035; // 3.5 bps
const MAX_INSURANCE_FRACTION_OF_FREE_CASH = 0.1; // Quarter-Kelly / 10% free cash safety cap
const MIN_INSURANCE_HOURS_TO_EXPIRY = 72;
const OFF_JUPITER_NOTE = " Place it on World.xyz: Solary routes orders to Jupiter Prediction only.";

/** "$12" for whole dollars, else cents like the sheet's cost figure ("$12.48"). */
const formatCostUsd = (usd: number) =>
  Math.round(usd * 100) % 100 === 0
    ? `$${Math.round(usd).toLocaleString("en-US")}`
    : formatUsdExact(usd);

export interface DetailedHedgePlan extends HedgeRecommendation {
  /** Exact asset or event targeted (never hardcoded to SOL). */
  targetAsset?: string;
  /** Live binary contract matched from Jupiter Prediction API, if Event Insurance. */
  matchedMarket?: {
    marketId: string;
    question: string;
    outcome: "YES" | "NO";
    pricePerShare: number;
    shares: number;
    maxPayoutUsd: number;
  };
  /** Exact linear order params for Phoenix Delta Hedge / Venue Switch. */
  linearOrder?: {
    market: string;
    side: "LONG" | "SHORT";
    sizeUsd: number;
    leverage: number;
    collateralRequiredUsd: number;
    deltaBeforeUsd: number;
    deltaAfterUsd: number;
  };
  /** Margin top-up details for Liquidation Guard. */
  topUpDetails?: {
    positionId: string;
    market: string;
    currentDistPct: number;
    targetDistPct: number;
    topUpUsd: number;
  };
  /** Honest overlay to drive the Before/After chart or binary payoff table. */
  stressOverlay?: SimulatedHedgeOverlay;
  /** Optional efficiency ratio ONLY for asymmetric binary insurance (never linear delta-1!). */
  insuranceEfficiencyRatio?: number;
}

export const DEFAULT_HEDGE_RULES: Record<HedgeRuleId, HedgeRuleConfig> = {
  liquidationGuard: { id: "liquidationGuard", enabled: true, threshold: 15 }, // % distance to liq
  varCapGuard: { id: "varCapGuard", enabled: true, threshold: 12 }, // % of Net Worth (24h 95% VaR)
  feeBleedGuard: { id: "feeBleedGuard", enabled: true, threshold: 25 }, // % Carry APR
  eventConcentrationGuard: { id: "eventConcentrationGuard", enabled: true, threshold: 45 }, // % of Net Worth
  resolutionCountdownGuard: { id: "resolutionCountdownGuard", enabled: true, threshold: 3 }, // days to expiry
  deltaNeutralizer: { id: "deltaNeutralizer", enabled: false, threshold: 50 }, // % delta neutralized
};

/**
 * Creates a clean workspace configuration for a chosen Smart Preset.
 *
 * @param preset - Preset id (`wealth`, `perp`, or `prediction`).
 * @returns Ready-to-persist `WorkspaceConfig`.
 */
// Phoenix markets the hedge builder trades (mirrors PHOENIX_TRACKED_ASSETS in services).
const PHOENIX_HEDGE_ASSETS = ["SOL", "BTC", "ETH"];

export function createPresetWorkspace(preset: Exclude<SmartPresetId, "custom">): WorkspaceConfig {
  const rules: Record<HedgeRuleId, HedgeRuleConfig> = {
    liquidationGuard: { ...DEFAULT_HEDGE_RULES.liquidationGuard, enabled: preset !== "prediction" },
    varCapGuard: {
      ...DEFAULT_HEDGE_RULES.varCapGuard,
      enabled: true,
      threshold: preset === "perp" ? 10 : 12,
    },
    feeBleedGuard: { ...DEFAULT_HEDGE_RULES.feeBleedGuard, enabled: preset !== "prediction" },
    eventConcentrationGuard: { ...DEFAULT_HEDGE_RULES.eventConcentrationGuard, enabled: true },
    resolutionCountdownGuard: {
      ...DEFAULT_HEDGE_RULES.resolutionCountdownGuard,
      enabled: preset !== "perp",
    },
    deltaNeutralizer: { ...DEFAULT_HEDGE_RULES.deltaNeutralizer, enabled: false },
  };

  return {
    activePreset: preset,
    enabledKpis: [...SMART_PRESET_KPIS[preset]],
    hedgeRules: rules,
  };
}

/**
 * Builds a contextual Phoenix Delta Hedge plan for a specific underlying asset.
 * Always reports the real USDC margin locked and honest Delta Before → After (never a fake ratio).
 */
function buildPhoenixDeltaPlan(params: {
  id: string;
  ruleId: HedgeRuleId;
  severity: "critical" | "warning" | "info";
  asset: string;
  netDeltaUsd: number;
  hedgeFraction: number;
  targetPositionId?: string;
}): DetailedHedgePlan {
  const hedgeSide = params.netDeltaUsd >= 0 ? "SHORT" : "LONG";
  const hedgeSizeUsd = Math.abs(params.netDeltaUsd) * params.hedgeFraction;
  const collateralRequiredUsd = hedgeSizeUsd / CONSERVATIVE_HEDGE_LEVERAGE;
  const upfrontCostUsd = hedgeSizeUsd * PHOENIX_TAKER_RATE;
  const deltaAfterUsd = params.netDeltaUsd * (1 - params.hedgeFraction);
  const pctLabel = Math.round(params.hedgeFraction * 100);

  return {
    id: params.id,
    ruleId: params.ruleId,
    kind: "phoenix_delta_hedge",
    targetPositionId: params.targetPositionId,
    targetAsset: params.asset,
    severity: params.severity,
    venue: "phoenix",
    title: `${hedgeSide === "SHORT" ? "Short" : "Long"} ${params.asset}-PERP on Phoenix (${pctLabel}% Delta)`,
    plainSummary: `Linear hedge on Phoenix Perps. Locks ~$${Math.round(collateralRequiredUsd).toLocaleString("en-US")} USDC margin (${CONSERVATIVE_HEDGE_LEVERAGE}×) and cuts both downside and upside exposure on ${params.asset} by ${pctLabel}%.`,
    upfrontCostUsd,
    collateralRequiredUsd,
    projectedProtectionUsd: hedgeSizeUsd * 0.2, // Downside offset on a 20% adverse move
    preventsLiquidation: false,
    linearOrder: {
      market: `${params.asset}-PERP`,
      side: hedgeSide,
      sizeUsd: hedgeSizeUsd,
      leverage: CONSERVATIVE_HEDGE_LEVERAGE,
      collateralRequiredUsd,
      deltaBeforeUsd: params.netDeltaUsd,
      deltaAfterUsd,
    },
    stressOverlay: {
      kind: "phoenix_delta_hedge",
      asset: params.asset,
      side: hedgeSide,
      sizeUsd: hedgeSizeUsd,
      collateralUsd: collateralRequiredUsd,
      upfrontFeeUsd: upfrontCostUsd,
    },
  };
}

/**
 * Matches a real live binary downside/upside contract from Jupiter Prediction API
 * for Event Insurance, capped at 10% of free cash so the trader never over-hedges.
 */
function buildEventInsurancePlan(params: {
  asset: string;
  netDeltaUsd: number;
  markPrice?: number;
  freeCashUsd: number;
  netWorthUsd: number;
  catalog: PredictionCatalogMarket[];
  nowMs: number;
}): DetailedHedgePlan | null {
  const isLongExposed = params.netDeltaUsd > 0;
  const neededBeta = isLongExposed ? -1 : 1;
  const minShockPct = Math.min(...STRESS_CURVE_SHOCKS_PCT);
  const maxShockPct = Math.max(...STRESS_CURVE_SHOCKS_PCT);

  // Strike from market titles like "↓ 40", "↑ 70,000" or "56,000"; anything else stays unknown,
  // as do percentages and values 10x away from the mark (index or dominance markets).
  const strikeOf = (m: PredictionCatalogMarket) => {
    const match = /^[↑↓]?\s*\$?(\d[\d,]*(?:\.\d+)?)$/.exec(m.marketTitle.trim());
    const strike = match && !m.eventTitle.includes("%") ? Number(match[1]!.replace(/,/g, "")) : 0;
    const ratio = params.markPrice ? strike / params.markPrice : 0;
    return ratio >= 0.1 && ratio <= 10 ? strike : undefined;
  };
  const triggerOf = (m: PredictionCatalogMarket) => {
    const strike = strikeOf(m);
    return strike && params.markPrice ? (strike / params.markPrice - 1) * 100 : undefined;
  };
  const isInStressRange = (pct: number | undefined) =>
    pct !== undefined && pct >= minShockPct && pct <= maxShockPct;

  // Prefer a live correlated contract matching the inverse direction (e.g. "BTC ↓ 55,000" for Long BTC),
  // first one whose strike is reachable inside the stress range, else the first one.
  const candidates = params.catalog.filter(
    (m) =>
      m.correlatedAsset === params.asset &&
      m.correlationBeta === neededBeta &&
      m.buyYesPrice >= 0.05 &&
      m.buyYesPrice <= 0.45 &&
      m.closeTimeIso !== null &&
      Date.parse(m.closeTimeIso) - params.nowMs >= MIN_INSURANCE_HOURS_TO_EXPIRY * 3_600_000
  );
  const matched = candidates.find((m) => isInStressRange(triggerOf(m))) ?? candidates[0];
  const strike = matched ? strikeOf(matched) : undefined;
  const triggerShockPct = matched ? triggerOf(matched) : undefined;
  const triggersInRange = isInStressRange(triggerShockPct);

  const sharePrice = matched?.buyYesPrice ?? 0;
  const targetLossOffset = Math.abs(params.netDeltaUsd) * 0.15;
  const rawShares = targetLossOffset / (1 - sharePrice);
  const maxSpendUsd = Math.max(25, params.freeCashUsd * MAX_INSURANCE_FRACTION_OF_FREE_CASH);
  const cappedShares = Math.min(rawShares, maxSpendUsd / sharePrice);
  const shares = matched ? Math.max(10, Math.floor(cappedShares)) : 0;
  const upfrontCostUsd = shares * sharePrice;
  const maxPayoutUsd = shares;
  const efficiencyRatio = upfrontCostUsd > 0 ? maxPayoutUsd / upfrontCostUsd : 0;

  const direction = isLongExposed ? "downside" : "upside";
  const question = matched
    ? `${matched.eventTitle} (${matched.marketTitle})`
    : `No live ${params.asset} ${direction} contract`;

  const costPct = params.netWorthUsd > 0 ? (upfrontCostUsd / params.netWorthUsd) * 100 : 0;
  const payoutTerms =
    strike === undefined || triggerShockPct === undefined
      ? "Trigger price unknown, so no payout is modelled"
      : `Pays $${maxPayoutUsd.toLocaleString("en-US")} only if ${params.asset} ${isLongExposed ? "falls to" : "rises to"} $${strike.toLocaleString("en-US")} (${triggerShockPct > 0 ? "+" : ""}${triggerShockPct.toFixed(1)}%)${triggersInRange ? "" : `, outside the ${minShockPct}% to +${maxShockPct}% stress range`}`;

  return {
    id: `event-ins-${params.asset.toLowerCase()}`,
    ruleId: "eventConcentrationGuard",
    kind: "event_insurance",
    targetAsset: params.asset,
    severity: "warning",
    venue: "jupiter-prediction",
    title: matched
      ? `Event Insurance: ${params.asset} ${isLongExposed ? "Downside" : "Upside"} Put`
      : `Event Insurance: no live ${params.asset} contract`,
    plainSummary: matched
      ? `Pay ${formatCostUsd(upfrontCostUsd)} USDC (${costPct.toFixed(1)}% of Net Worth) for ${shares} YES shares on "${question}". ${payoutTerms}; max loss is ${formatCostUsd(upfrontCostUsd)}. Cushions drawdown without preventing perp liquidation.`
      : `No live Jupiter Prediction contract on ${params.asset} ${direction} closes ${MIN_INSURANCE_HOURS_TO_EXPIRY / 24}+ days out right now, so there is nothing to buy and no payout is modelled.`,
    upfrontCostUsd,
    collateralRequiredUsd: 0,
    projectedProtectionUsd: maxPayoutUsd - upfrontCostUsd,
    preventsLiquidation: false,
    insuranceEfficiencyRatio: triggersInRange ? efficiencyRatio : undefined,
    matchedMarket: {
      marketId: matched?.marketId ?? `SIM-${params.asset}-PUT`,
      question,
      outcome: "YES",
      pricePerShare: sharePrice,
      shares,
      maxPayoutUsd,
    },
    stressOverlay: {
      kind: "event_insurance",
      asset: params.asset,
      triggerShockPct,
      triggerDirection: isLongExposed ? "below" : "above",
      shares,
      upfrontCostUsd,
    },
  };
}

/**
 * Evaluates all enabled user Playbook rules against live portfolio analytics and returns
 * prioritized, mathematically honest, position-contextual `DetailedHedgePlan[]`.
 *
 * @param analytics - Baseline portfolio analytics.
 * @param config - User's customizable workspace & hedge rules.
 * @param catalog - Live open prediction markets from Jupiter Prediction API.
 * @param snapshot - Portfolio snapshot, for spot prices when the asset has no perp mark.
 * @returns Ordered list of triggered hedge plans (critical first).
 */
export function evaluatePlaybook(
  analytics: PortfolioAnalytics,
  config: WorkspaceConfig,
  catalog: PredictionCatalogMarket[] = [],
  snapshot?: PortfolioSnapshot | null
): DetailedHedgePlan[] {
  const plans: DetailedHedgePlan[] = [];
  const rules = config.hedgeRules;

  // 1. Liquidation Guard -> Margin Top-Up (actually pushes liquidation away!)
  if (rules.liquidationGuard.enabled) {
    for (const p of analytics.perps) {
      if (p.absDistanceToLiqPct === null) continue;
      if (p.absDistanceToLiqPct < rules.liquidationGuard.threshold) {
        const topUpUsd = Math.max(10, Math.round(p.marginTopUpTo25PctUsd));
        plans.push({
          id: `liq-topup-${p.id}`,
          ruleId: "liquidationGuard",
          kind: "margin_topup",
          targetPositionId: p.id,
          targetAsset: p.asset,
          severity: "critical",
          venue: p.venue,
          title: `Top up ${p.market} margin (+$${topUpUsd.toLocaleString("en-US")} USDC)`,
          plainSummary: `${p.market} is ${p.absDistanceToLiqPct.toFixed(1)}% from liquidation ($${p.liquidationPrice.toLocaleString("en-US")}). Adding $${topUpUsd.toLocaleString("en-US")} USDC pushes your liquidation buffer to 25%.`,
          upfrontCostUsd: 0,
          collateralRequiredUsd: topUpUsd,
          projectedProtectionUsd: p.equityUsd,
          preventsLiquidation: true,
          topUpDetails: {
            positionId: p.id,
            market: p.market,
            currentDistPct: p.absDistanceToLiqPct,
            targetDistPct: 25,
            topUpUsd,
          },
          stressOverlay: {
            kind: "margin_topup",
            targetPositionId: p.id,
            topUpUsd,
          },
        });
      }
    }
  }

  // 1b. Value at Risk (24h 95% VaR) Cap Guard -> Reduce dominant delta on Phoenix or trim risk
  if (
    rules.varCapGuard?.enabled &&
    analytics.trueNetWorthUsd > 0 &&
    analytics.varMetrics.var95PctNw >= rules.varCapGuard.threshold
  ) {
    const dominantAsset = analytics.assetDeltas.find((d) => PHOENIX_HEDGE_ASSETS.includes(d.asset));
    const excessRatio = Math.min(
      0.75,
      Math.max(
        0.25,
        (analytics.varMetrics.var95PctNw - rules.varCapGuard.threshold * 0.8) /
          Math.max(1, analytics.varMetrics.var95PctNw)
      )
    );
    if (dominantAsset && Math.abs(dominantAsset.netDeltaUsd) >= 250) {
      const plan = buildPhoenixDeltaPlan({
        id: `var-cap-${dominantAsset.asset.toLowerCase()}`,
        ruleId: "varCapGuard",
        severity:
          analytics.varMetrics.var95PctNw >= rules.varCapGuard.threshold * 1.35
            ? "critical"
            : "warning",
        asset: dominantAsset.asset,
        netDeltaUsd: dominantAsset.netDeltaUsd,
        hedgeFraction: excessRatio,
      });
      const order = plan.linearOrder!;
      const hedgePerp = analyzePerpPosition(
        {
          id: plan.id,
          walletAddress: "",
          venue: "phoenix",
          market: order.market,
          asset: dominantAsset.asset,
          side: order.side,
          sizeUsd: order.sizeUsd,
          collateralUsd: order.collateralRequiredUsd,
          entryPrice: 1,
          markPrice: 1,
          liquidationPrice: 0,
          unrealizedPnlUsd: 0,
          accruedFeeUsd: 0,
          openCloseFeeEstUsd: 0,
          hourlyCarryRate: 0,
          maintenanceMarginUsd: 0,
        },
        []
      );
      const varAfterPct = snapshot
        ? computePortfolioVaR(
            snapshot,
            [...analytics.perps, hedgePerp],
            analytics.predictions,
            analytics.trueNetWorthUsd
          ).var95PctNw
        : undefined;
      const hedgeEffect =
        varAfterPct === undefined
          ? `cuts the ${dominantAsset.asset} price risk in it`
          : varAfterPct < rules.varCapGuard.threshold
            ? `brings daily VaR back under target (${varAfterPct.toFixed(1)}% NW)`
            : `only brings daily VaR to ${varAfterPct.toFixed(1)}% NW, still above the ${rules.varCapGuard.threshold}% cap`;
      plans.push({
        ...plan,
        title: `24h VaR (${analytics.varMetrics.var95PctNw.toFixed(1)}% NW) exceeds ${rules.varCapGuard.threshold}% cap`,
        plainSummary: `1-in-20 day downside is -$${Math.round(analytics.varMetrics.var95Usd24h).toLocaleString("en-US")} (CVaR -$${Math.round(analytics.varMetrics.cvar95Usd24h).toLocaleString("en-US")}). Hedging ${Math.round(excessRatio * 100)}% of ${dominantAsset.asset} on Phoenix Perps ${hedgeEffect}.`,
      });
    }
  }

  // 2. Fee Bleed Guard -> Venue Switch to Phoenix (triggered on % APR so whales aren't capped!)
  if (rules.feeBleedGuard.enabled) {
    for (const p of analytics.perps) {
      if (p.carryAprPct < rules.feeBleedGuard.threshold) continue;
      const arb = p.venueArbitrage;
      if (arb && arb.isWorthSwitching && arb.paybackDays !== null) {
        plans.push({
          id: `switch-${p.id}`,
          ruleId: "feeBleedGuard",
          kind: "phoenix_venue_switch",
          targetPositionId: p.id,
          targetAsset: p.asset,
          severity: "critical",
          venue: arb.alternativeVenue,
          title: `Switch ${p.market} to ${arb.alternativeVenue === "phoenix" ? "Phoenix" : "Jupiter"} (save $${Math.round(arb.monthlySavingsUsd)}/mo)`,
          plainSummary: `Current carry is ${p.carryAprPct.toFixed(1)}% APR ($${p.dailyCarryUsd.toFixed(2)}/day) vs ${arb.alternativeAprPct.toFixed(1)}% APR on ${arb.alternativeVenue === "phoenix" ? "Phoenix Perps" : "Jupiter"}. Switch fees ($${arb.switchFrictionUsd.toFixed(2)}) pay back in ${arb.paybackDays.toFixed(1)} days.`,
          upfrontCostUsd: arb.switchFrictionUsd,
          collateralRequiredUsd: p.collateralUsd,
          projectedProtectionUsd: arb.monthlySavingsUsd,
          preventsLiquidation: false,
        });
      }
    }
  }

  // 3. Event & Asset Concentration Guard
  if (rules.eventConcentrationGuard.enabled && analytics.trueNetWorthUsd > 0) {
    // 3a. Crypto asset concentration -> Event Insurance
    const dominantAsset = analytics.assetDeltas[0];
    if (
      dominantAsset &&
      Math.abs(dominantAsset.exposurePctOfNetWorth) >= rules.eventConcentrationGuard.threshold
    ) {
      const insPlan = buildEventInsurancePlan({
        asset: dominantAsset.asset,
        netDeltaUsd: dominantAsset.netDeltaUsd,
        markPrice:
          analytics.perps.find((p) => p.asset === dominantAsset.asset)?.markPrice ??
          snapshot?.spotAssets.find((s) => s.symbol.toUpperCase() === dominantAsset.asset)
            ?.priceUsd ??
          (dominantAsset.asset === "SOL"
            ? snapshot?.spotAssets.find((s) => s.underlyingPriceUsd)?.underlyingPriceUsd
            : undefined),
        freeCashUsd: analytics.freeCashUsd,
        netWorthUsd: analytics.trueNetWorthUsd,
        catalog,
        nowMs: analytics.asOfMs,
      });
      if (insPlan) plans.push(insPlan);
    }

    // 3b. Single Prediction Event concentration (for Prediction-only users like Sofia!)
    for (const pr of analytics.predictions) {
      if (pr.status !== "open") continue;
      const sharePct = (pr.markValueUsd / analytics.trueNetWorthUsd) * 100;
      if (sharePct < rules.eventConcentrationGuard.threshold) continue;

      if (pr.truePnlUsd > 0) {
        const trimShares = Math.round(pr.shares * 0.4);
        const cashFreedUsd = trimShares * pr.markPrice;
        plans.push({
          id: `pred-tp-${pr.id}`,
          ruleId: "eventConcentrationGuard",
          kind: "prediction_take_profit",
          targetPositionId: pr.id,
          severity: "warning",
          venue: pr.venue,
          title: `Lock profit on "${pr.question.slice(0, 38)}…"`,
          plainSummary: `This single event is ${sharePct.toFixed(0)}% of your Net Worth and already up +$${pr.truePnlUsd.toFixed(0)}. Trimming 40% (${trimShares} shares) frees $${cashFreedUsd.toFixed(0)} cash without paying opposing-side spread.`,
          upfrontCostUsd: 0,
          collateralRequiredUsd: 0,
          projectedProtectionUsd: cashFreedUsd,
          preventsLiquidation: false,
        });
      }
    }
  }

  // 4. Resolution Countdown Guard (Prediction Markets parity!)
  if (rules.resolutionCountdownGuard.enabled) {
    for (const pr of analytics.predictions) {
      if (
        pr.status !== "open" ||
        pr.daysUntilResolution === null ||
        pr.daysUntilResolution < 0 ||
        pr.daysUntilResolution > rules.resolutionCountdownGuard.threshold
      ) {
        continue;
      }
      const opposingOutcome = pr.outcome === "YES" ? "NO" : "YES";
      const opposingPrice = Math.max(0.05, Math.min(0.95, 1 - pr.markPrice));
      const hedgeShares = Math.max(10, Math.round(pr.shares * 0.35));
      const costUsd = hedgeShares * opposingPrice;
      const onJupiter = pr.venue === "jupiter-prediction";

      plans.push({
        id: `res-soon-${pr.id}`,
        ruleId: "resolutionCountdownGuard",
        kind: "event_insurance",
        targetPositionId: pr.id,
        severity: "info",
        venue: pr.venue,
        title: `Resolves in ${Math.max(1, Math.ceil(pr.daysUntilResolution))}d: hedge or trim`,
        plainSummary: `"${pr.question}" resolves soon ($${pr.markValueUsd.toFixed(0)} at stake). Buy ${hedgeShares} ${opposingOutcome} shares at $${opposingPrice.toFixed(2)} (${formatCostUsd(costUsd)}) or trim before resolution volatility.${onJupiter ? "" : OFF_JUPITER_NOTE}`,
        upfrontCostUsd: costUsd,
        collateralRequiredUsd: 0,
        projectedProtectionUsd: hedgeShares - costUsd,
        preventsLiquidation: false,
        insuranceEfficiencyRatio: costUsd > 0 ? hedgeShares / costUsd : 0,
        matchedMarket: onJupiter
          ? {
              marketId: pr.marketId,
              question: pr.question,
              outcome: opposingOutcome,
              pricePerShare: opposingPrice,
              shares: hedgeShares,
              maxPayoutUsd: hedgeShares,
            }
          : undefined,
        stressOverlay: {
          kind: "event_insurance",
          targetPredictionId: pr.id,
          targetOutcome: opposingOutcome,
          shares: hedgeShares,
          upfrontCostUsd: costUsd,
        },
      });
    }
  }

  // 5. Delta Neutralizer -> Linear Phoenix Perp Hedge
  if (rules.deltaNeutralizer.enabled) {
    const dominantAsset = analytics.assetDeltas.find((d) => PHOENIX_HEDGE_ASSETS.includes(d.asset));
    if (dominantAsset && Math.abs(dominantAsset.netDeltaUsd) >= 250) {
      plans.push(
        buildPhoenixDeltaPlan({
          id: `delta-neut-${dominantAsset.asset.toLowerCase()}`,
          ruleId: "deltaNeutralizer",
          severity: "info",
          asset: dominantAsset.asset,
          netDeltaUsd: dominantAsset.netDeltaUsd,
          hedgeFraction: Math.max(0.1, Math.min(1, rules.deltaNeutralizer.threshold / 100)),
        })
      );
    }
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  return plans.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

/**
 * Generates contextual hedge remedies bound STRICTLY to a clicked Perp or Prediction position
 * (guarantees clicking "Protect" on BTC-PERP opens BTC remedies, never SOL!).
 *
 * @param target - Clicked perp or prediction position.
 * @param analytics - Baseline portfolio analytics.
 * @param catalog - Live prediction market catalog.
 * @returns Contextual remedies for that exact position.
 */
export function getPositionContextualRemedies(
  target:
    | { kind: "perp"; position: AnalyzedPerpPosition }
    | { kind: "prediction"; position: AnalyzedPredictionPosition },
  analytics: PortfolioAnalytics,
  catalog: PredictionCatalogMarket[] = []
): DetailedHedgePlan[] {
  if (target.kind === "perp") {
    const p = target.position;
    const remedies: DetailedHedgePlan[] = [];

    if (p.venueArbitrage?.isWorthSwitching && p.venueArbitrage.paybackDays !== null) {
      remedies.push({
        id: `ctx-switch-${p.id}`,
        ruleId: "feeBleedGuard",
        kind: "phoenix_venue_switch",
        targetPositionId: p.id,
        targetAsset: p.asset,
        severity: "critical",
        venue: p.venueArbitrage.alternativeVenue,
        title: `Switch ${p.market} to ${p.venueArbitrage.alternativeVenue === "phoenix" ? "Phoenix Perps" : "Jupiter Perps"}`,
        plainSummary: `Save $${Math.round(p.venueArbitrage.monthlySavingsUsd)}/mo in carry (${p.carryAprPct.toFixed(1)}% → ${p.venueArbitrage.alternativeAprPct.toFixed(1)}% APR). Switch fees pay back in ${p.venueArbitrage.paybackDays.toFixed(1)} days.`,
        upfrontCostUsd: p.venueArbitrage.switchFrictionUsd,
        collateralRequiredUsd: p.collateralUsd,
        projectedProtectionUsd: p.venueArbitrage.monthlySavingsUsd,
        preventsLiquidation: false,
      });
    }

    const signedNotional = (p.side === "LONG" ? 1 : -1) * p.markNotionalUsd;
    remedies.push(
      buildPhoenixDeltaPlan({
        id: `ctx-delta-${p.id}`,
        ruleId: "deltaNeutralizer",
        severity: "warning",
        asset: p.asset,
        netDeltaUsd: signedNotional,
        hedgeFraction: 0.5,
        targetPositionId: p.id,
      })
    );

    const ins = buildEventInsurancePlan({
      asset: p.asset,
      netDeltaUsd: signedNotional,
      markPrice: p.markPrice,
      freeCashUsd: analytics.freeCashUsd,
      netWorthUsd: analytics.trueNetWorthUsd,
      catalog,
      nowMs: analytics.asOfMs,
    });
    if (ins) {
      remedies.push({ ...ins, id: `ctx-ins-${p.id}`, targetPositionId: p.id });
    }

    return remedies;
  }

  // Contextual remedies for an open Prediction position
  const pr = target.position;
  if (pr.status !== "open") return [];

  const remedies: DetailedHedgePlan[] = [];
  const trimShares = Math.max(1, Math.round(pr.shares * 0.5));
  const cashBack = trimShares * pr.markPrice;

  remedies.push({
    id: `ctx-pred-trim-${pr.id}`,
    ruleId: "eventConcentrationGuard",
    kind: "prediction_take_profit",
    targetPositionId: pr.id,
    severity: "info",
    venue: pr.venue,
    title: `Sell 50% of ${pr.outcome} shares (${trimShares} shares)`,
    plainSummary: `Locks $${cashBack.toFixed(0)} USDC back into free cash without paying opposing-side spread.`,
    upfrontCostUsd: 0,
    collateralRequiredUsd: 0,
    projectedProtectionUsd: cashBack,
    preventsLiquidation: false,
  });

  const opposingOutcome = pr.outcome === "YES" ? "NO" : "YES";
  const opposingPrice = Math.max(0.05, Math.min(0.95, 1 - pr.markPrice));
  const hedgeShares = Math.max(1, Math.round(pr.shares * 0.4));
  const costUsd = hedgeShares * opposingPrice;
  const onJupiter = pr.venue === "jupiter-prediction";

  remedies.push({
    id: `ctx-pred-hedge-${pr.id}`,
    ruleId: "resolutionCountdownGuard",
    kind: "event_insurance",
    targetPositionId: pr.id,
    severity: "warning",
    venue: pr.venue,
    title: `Buy ${hedgeShares} ${opposingOutcome} shares (${formatCostUsd(costUsd)})`,
    plainSummary: `Counter-hedge at $${opposingPrice.toFixed(2)}/share. Pays $${hedgeShares} if outcome resolves ${opposingOutcome}.${onJupiter ? "" : OFF_JUPITER_NOTE}`,
    upfrontCostUsd: costUsd,
    collateralRequiredUsd: 0,
    projectedProtectionUsd: hedgeShares - costUsd,
    preventsLiquidation: false,
    insuranceEfficiencyRatio: costUsd > 0 ? hedgeShares / costUsd : 0,
    matchedMarket: onJupiter
      ? {
          marketId: pr.marketId,
          question: pr.question,
          outcome: opposingOutcome,
          pricePerShare: opposingPrice,
          shares: hedgeShares,
          maxPayoutUsd: hedgeShares,
        }
      : undefined,
    stressOverlay: {
      kind: "event_insurance",
      targetPredictionId: pr.id,
      targetOutcome: opposingOutcome,
      shares: hedgeShares,
      upfrontCostUsd: costUsd,
    },
  });

  return remedies;
}
