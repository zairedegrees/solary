"use client";

import { ArrowRight, ChevronRight, Shield, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";

import { RollingNumber } from "@/components/charts/RollingNumber";
import {
  SolarHorizonInstrument,
  type HorizonReadout,
} from "@/components/charts/SolarHorizonInstrument";
import {
  formatPrice,
  formatShortDate,
  formatSignedPct,
  formatUsdCompact,
  formatUsdExact,
} from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";
import type {
  AnalyzedPerpPosition,
  AnalyzedPredictionPosition,
  DetailedHedgePlan,
  PortfolioAnalytics,
} from "@/lib/quant";
import type { IntelItem } from "@/types/intel";
import type { KpiId, PortfolioSnapshot } from "@/types/portfolio";

interface PortfolioHomeViewProps {
  snapshot: PortfolioSnapshot;
  analytics: PortfolioAnalytics;
  recommendations: DetailedHedgePlan[];
  enabledKpis: KpiId[];
  intelItems?: IntelItem[];
  intelLoading?: boolean;
  locale?: AppLocale;
  onOpenPerpDetail: (pos: AnalyzedPerpPosition) => void;
  onOpenPredictionDetail: (pos: AnalyzedPredictionPosition) => void;
  onOpenProtect: (plans: DetailedHedgePlan[], initialIndex?: number) => void;
  onGoToPlaybook: () => void;
  onGoToSimulate?: () => void;
  onGoToIntel?: () => void;
}

type PositionFilter = "all" | "perps" | "predictions" | "spot";

function renderKpiDisplay(
  id: KpiId,
  analytics: PortfolioAnalytics,
  locale: AppLocale
): { label: string; value: string; sub: string; tone: "green" | "red" | "amber" | "ink" } {
  const copy = getCopy(locale);
  switch (id) {
    case "var95": {
      const v = analytics.varMetrics;
      if (v.var95Usd24h <= 0.5) {
        return {
          label: copy.kpi.var95.label,
          value: "$0",
          sub: locale === "fr" ? "Aucune exposition volatile" : "No volatile exposure",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.var95.label,
        value: `-${formatUsdCompact(v.var95Usd24h)}`,
        sub:
          locale === "fr"
            ? `${v.var95PctNw.toFixed(1)}% du total · 1 jour sur 20`
            : `${v.var95PctNw.toFixed(1)}% of total · 1-in-20 day`,
        tone: v.var95PctNw >= 15 ? "red" : v.var95PctNw >= 9 ? "amber" : "ink",
      };
    }
    case "dailyBleed": {
      const paying = analytics.netDailyCarryUsd > 0;
      const earning = analytics.netDailyCarryUsd < 0;
      return {
        label: copy.kpi.dailyBleed.label,
        value:
          analytics.perps.length === 0
            ? "$0/day"
            : paying
              ? `-${formatUsdCompact(analytics.netDailyCarryUsd)}/d`
              : earning
                ? `+${formatUsdCompact(Math.abs(analytics.netDailyCarryUsd))}/d`
                : "$0/day",
        sub:
          analytics.perps.length === 0
            ? locale === "fr"
              ? "Aucun frais perp"
              : "No perp fees"
            : paying
              ? `${analytics.weightedCarryAprPct.toFixed(0)}% APR`
              : locale === "fr"
                ? "Funding perçu"
                : "Funding earned",
        tone: analytics.weightedCarryAprPct >= 25 ? "red" : earning ? "green" : "ink",
      };
    }
    case "closestLiq": {
      const liq = analytics.closestLiquidation;
      if (!liq) {
        return {
          label: copy.kpi.closestLiq.label,
          value: locale === "fr" ? "Sûr" : "Safe",
          sub: locale === "fr" ? "Aucun levier" : "No leverage",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.closestLiq.label,
        value: formatSignedPct(liq.signedDistancePct, 1),
        sub: `${liq.market} at ${formatPrice(liq.liquidationPrice)}`,
        tone: liq.absDistancePct < 15 ? "red" : liq.absDistancePct < 25 ? "amber" : "green",
      };
    }
    case "freeCash":
      return {
        label: copy.kpi.freeCash.label,
        value: formatUsdCompact(analytics.freeCashUsd),
        sub: `${formatUsdCompact(analytics.stablecoinCashUsd)} stablecoins`,
        tone: "ink",
      };
    case "lockedCapital":
      return {
        label: copy.kpi.lockedCapital.label,
        value: formatUsdCompact(analytics.lockedCapitalUsd),
        sub: locale === "fr" ? "Marge & paris ouverts" : "Margin & open bets",
        tone: "ink",
      };
    case "netDelta": {
      const top = analytics.assetDeltas[0];
      if (!top) {
        return {
          label: copy.kpi.netDelta.label,
          value: locale === "fr" ? "Neutre" : "Neutral",
          sub: "100% cash",
          tone: "green",
        };
      }
      return {
        label: locale === "fr" ? `Exposition ${top.asset}` : `${top.asset} exposure`,
        value: formatUsdCompact(top.netDeltaUsd, true),
        sub: `${formatSignedPct(top.exposurePctOfNetWorth, 0)} of portfolio`,
        tone: top.netDeltaUsd >= 0 ? "green" : "red",
      };
    }
    case "feeRunway": {
      const rw = analytics.shortestFeeRunway;
      if (!rw) {
        return {
          label: copy.kpi.feeRunway.label,
          value: locale === "fr" ? "Illimité" : "Unlimited",
          sub: locale === "fr" ? "Pas de frais nets" : "No net fee bleed",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.feeRunway.label,
        value: `${Math.round(rw.days)}${locale === "fr" ? "j" : "d"}`,
        sub: rw.market,
        tone: rw.days < 30 ? "red" : rw.days < 90 ? "amber" : "ink",
      };
    }
    case "diversification":
      return {
        label: copy.kpi.diversification.label,
        value: `${analytics.diversificationScore}/100`,
        sub:
          analytics.overlappingAssets.length > 0
            ? `${analytics.overlappingAssets.join(", ")} overlap`
            : locale === "fr"
              ? "Équilibré"
              : "Balanced",
        tone:
          analytics.diversificationScore < 50
            ? "amber"
            : analytics.diversificationScore >= 70
              ? "green"
              : "ink",
      };
    case "predictionTruePnl":
      return {
        label: copy.kpi.predictionTruePnl.label,
        value: formatUsdCompact(analytics.predictionTruePnlUsd, true),
        sub:
          analytics.predictionExpiredLossUsd > 0
            ? `Incl. -${formatUsdCompact(analytics.predictionExpiredLossUsd)} expired`
            : `${analytics.predictionOpenCount} open`,
        tone: analytics.predictionTruePnlUsd >= 0 ? "green" : "red",
      };
    case "nextResolution": {
      const next = analytics.nextResolution;
      if (!next) {
        return {
          label: copy.kpi.nextResolution.label,
          value: "—",
          sub: locale === "fr" ? "Aucun marché" : "No open markets",
          tone: "ink",
        };
      }
      const daysLabel =
        next.daysUntilResolution < 1
          ? "< 24h"
          : `${Math.ceil(next.daysUntilResolution)}${locale === "fr" ? "j" : "d"}`;
      return {
        label: copy.kpi.nextResolution.label,
        value: formatShortDate(next.resolutionDateIso),
        sub: `${daysLabel} · ${formatUsdCompact(next.markValueUsd)}`,
        tone: next.daysUntilResolution <= 3 ? "amber" : "ink",
      };
    }
    case "effectiveLeverage":
      return {
        label: copy.kpi.effectiveLeverage.label,
        value: `${analytics.effectiveLeverage.toFixed(1)}×`,
        sub: `${analytics.marginUtilizationPct.toFixed(0)}% margin used`,
        tone: analytics.effectiveLeverage > 2.5 ? "red" : "ink",
      };
  }
}

const TONE_CLASS: Record<"green" | "red" | "amber" | "ink", string> = {
  green: "text-[var(--solary-green)]",
  red: "text-[var(--solary-red)]",
  amber: "text-[var(--solary-accent)]",
  ink: "text-[var(--solary-ink)]",
};

/**
 * Distilled Solary Portfolio Home — "Less, but better":
 * Keeps the proprietary 1px Swiss architecture + Solar Orange accent + The Solar Horizon,
 * while removing all technical clutter so any user understands their wealth, risk, and
 * single best protection in under 3 seconds.
 */
export function PortfolioHomeView({
  snapshot,
  analytics,
  recommendations,
  enabledKpis,
  intelItems = [],
  intelLoading = false,
  locale = "en",
  onOpenPerpDetail,
  onOpenPredictionDetail,
  onOpenProtect,
  onGoToPlaybook,
  onGoToSimulate,
  onGoToIntel,
}: PortfolioHomeViewProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<PositionFilter>("all");
  const [horizonReadout, setHorizonReadout] = useState<HorizonReadout | null>(null);

  const totalOpenPnlUsd = useMemo(() => {
    const perpPnl = analytics.perps.reduce((s, p) => s + p.netPnlUsd, 0);
    return perpPnl + analytics.predictionTruePnlUsd;
  }, [analytics]);

  const baseValue = Math.max(1, analytics.trueNetWorthUsd - totalOpenPnlUsd);
  const openPnlPct = (totalOpenPnlUsd / baseValue) * 100;

  const displayedNetWorth = horizonReadout
    ? horizonReadout.projectedNetWorthUsd
    : analytics.trueNetWorthUsd;
  const displayedDeltaUsd = horizonReadout ? horizonReadout.deltaUsd : totalOpenPnlUsd;
  const displayedDeltaPct = horizonReadout ? horizonReadout.deltaPct : openPnlPct;
  const isPositive = displayedDeltaUsd >= 0;

  const intelPreview = useMemo(() => {
    if (intelItems.length === 0) return [];
    const picked: IntelItem[] = [];
    const seenIds = new Set<string>();
    const categories: Array<IntelItem["category"]> = ["funding", "prediction", "news"];

    for (const cat of categories) {
      const candidate =
        intelItems.find((i) => i.category === cat && i.matchesPortfolio && !seenIds.has(i.id)) ??
        intelItems.find((i) => i.category === cat && !seenIds.has(i.id));
      if (candidate) {
        picked.push(candidate);
        seenIds.add(candidate.id);
      }
    }
    return picked.slice(0, 3);
  }, [intelItems]);

  const totalNw = analytics.trueNetWorthUsd || 1;
  const spotPct = Math.round((analytics.spotTotalUsd / totalNw) * 100);
  const perpPct = Math.round((analytics.perpEquityUsd / totalNw) * 100);
  const predPct = Math.max(0, 100 - spotPct - perpPct);

  const topPlan = recommendations[0] ?? null;

  return (
    <div className="divide-y divide-[var(--solary-border)]">
      {/* ====================================================================
          PRIMARY SPLIT: WEALTH & HORIZON (LEFT) | CLEAN HOLDINGS (RIGHT)
         ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Calm Monumental Net Worth + The Solar Horizon + 1 Clear Action */}
        <div className="flex flex-col justify-between bg-[var(--solary-surface-elevated)] lg:col-span-7 lg:border-r lg:border-[var(--solary-border)]">
          <div>
            {/* Breathable Net Worth Header */}
            <div className="px-6 pt-8 pb-7 sm:px-8">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--solary-ink-2)]">
                <span className="font-medium">{copy.home.totalNetWorth}</span>
                {horizonReadout ? (
                  <span className="font-mono-num font-semibold text-[var(--solary-accent)]">
                    {horizonReadout.assetScope} {formatSignedPct(horizonReadout.shockPct, 0)}
                    {horizonReadout.protectedMode ? " · Protected" : ""}
                  </span>
                ) : (
                  <span className="text-[var(--solary-ink-3)]">
                    {snapshot.wallets.length} wallet{snapshot.wallets.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>

              <div className="mt-2">
                <RollingNumber
                  value={displayedNetWorth}
                  formatter={formatUsdExact}
                  className="text-[44px] font-bold leading-none tracking-[-0.04em] tabular-nums sm:text-[58px]"
                />
              </div>

              <div className="font-mono-num mt-3 flex flex-wrap items-center gap-2.5 text-sm">
                <span
                  className={`font-semibold ${
                    isPositive ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                  }`}
                >
                  {isPositive ? "+" : ""}
                  {formatUsdExact(displayedDeltaUsd)} ({formatSignedPct(displayedDeltaPct, 2)})
                </span>
                <span className="font-sans text-xs text-[var(--solary-ink-3)]">
                  {horizonReadout
                    ? horizonReadout.simulatedPriceUsd !== null
                      ? `at ${formatPrice(horizonReadout.simulatedPriceUsd)}`
                      : locale === "fr"
                        ? "scénario simulé"
                        : "simulated"
                    : locale === "fr"
                      ? "net de frais"
                      : "net of fees"}
                </span>
              </div>

              {/* Quiet 3px Allocation Line */}
              <div className="mt-6 space-y-2">
                <div className="flex h-[4px] w-full gap-[2px] bg-[var(--solary-soft)]">
                  {spotPct > 0 && (
                    <div style={{ width: `${spotPct}%` }} className="bg-[var(--solary-ink)]" />
                  )}
                  {perpPct > 0 && (
                    <div style={{ width: `${perpPct}%` }} className="bg-[var(--solary-accent)]" />
                  )}
                  {predPct > 0 && (
                    <div
                      style={{ width: `${predPct}%` }}
                      className="bg-[var(--solary-green-vivid)]"
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--solary-ink-2)] tabular-nums">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--solary-ink)]" />
                    Spot &amp; Cash {spotPct}%
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--solary-accent)]" />
                    Perps {perpPct}%
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--solary-green-vivid)]" />
                    {copy.home.predictions} {predPct}%
                  </span>
                </div>
              </div>
            </div>

            {/* THE SOLAR HORIZON (Distilled, human-readable) */}
            <SolarHorizonInstrument
              snapshot={snapshot}
              analytics={analytics}
              recommendations={recommendations}
              locale={locale}
              onReadoutChange={setHorizonReadout}
              onEngageProtection={() =>
                recommendations.length > 0 ? onOpenProtect(recommendations, 0) : onGoToPlaybook()
              }
            />
          </div>

          {/* Single Focused Action Row (eliminates redundant 3-button dock + duplicate banner) */}
          {topPlan ? (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface-elevated)] px-6 py-4 sm:px-8">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--solary-ink)]">
                  {topPlan.title}
                </div>
                <div className="mt-0.5 text-xs text-[var(--solary-ink-2)]">
                  {analytics.bestVenueSwitch && topPlan.kind !== "phoenix_venue_switch"
                    ? locale === "fr"
                      ? `Aussi : économisez ${formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/mois sur Phoenix.`
                      : `Also save ${formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/mo by switching to Phoenix.`
                    : locale === "fr"
                      ? `${recommendations.length} action${recommendations.length > 1 ? "s" : ""} recommandée${recommendations.length > 1 ? "s" : ""} par votre Playbook.`
                      : `${recommendations.length} recommended action${recommendations.length > 1 ? "s" : ""} from your Playbook.`}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {onGoToSimulate && (
                  <button
                    type="button"
                    onClick={onGoToSimulate}
                    className="hidden text-xs font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)] sm:inline"
                  >
                    {copy.nav.simulate}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenProtect(recommendations, 0)}
                  className="solary-press inline-flex items-center gap-2 bg-[var(--solary-accent)] px-5 py-2.5 text-xs font-bold text-[var(--solary-on-accent)] hover:opacity-90"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>{locale === "fr" ? "Protéger" : "Protect"}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 border-t border-[var(--solary-border)] px-6 py-4 text-xs text-[var(--solary-ink-2)] sm:px-8">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--solary-green)]" />
                {copy.home.allGreen}
              </span>
              {onGoToSimulate && (
                <button
                  type="button"
                  onClick={onGoToSimulate}
                  className="font-semibold text-[var(--solary-ink)] hover:text-[var(--solary-accent)]"
                >
                  {copy.nav.simulate} →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Breathable 2-line Holdings List */}
        <section className="flex flex-col border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-5 lg:border-t-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--solary-border)] px-6 py-4">
            <h2 className="text-sm font-bold text-[var(--solary-ink)]">{copy.home.holdings}</h2>

            <div className="flex items-center gap-3.5 text-xs">
              {(
                [
                  { id: "all", label: copy.home.filterAll },
                  { id: "perps", label: copy.home.filterPerps },
                  { id: "predictions", label: copy.home.filterBets },
                  { id: "spot", label: copy.home.filterSpot },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`relative py-0.5 text-xs transition-colors ${
                      active
                        ? "font-semibold text-[var(--solary-ink)]"
                        : "font-medium text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <motion.span
                        layoutId="holdings-filter-tab"
                        transition={{ type: "spring", stiffness: 520, damping: 38 }}
                        className="absolute inset-x-0 -bottom-1 h-[2px] bg-[var(--solary-accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {/* Perps: strict 2 lines per row */}
            {(filter === "all" || filter === "perps") &&
              analytics.perps.map((p) => {
                const isLong = p.side === "LONG";
                const pnlUp = p.netPnlUsd >= 0;
                const liqDanger = p.absDistanceToLiqPct !== null && p.absDistanceToLiqPct < 15;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPerpDetail(p)}
                    className="solary-press flex w-full items-center justify-between gap-3 px-6 py-4 text-left hover:bg-[var(--solary-ground)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{p.market}</span>
                        <span
                          className={`font-mono-num text-xs font-semibold ${
                            isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {isLong ? copy.home.long : copy.home.short}{" "}
                          {Number.isFinite(p.effectiveLeverage)
                            ? `${p.effectiveLeverage.toFixed(1)}×`
                            : ""}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--solary-ink-3)] tabular-nums">
                        {p.venue === "jupiter" ? "Jupiter" : "Phoenix"}
                        {p.signedDistanceToLiqPct !== null && (
                          <span
                            className={liqDanger ? " font-semibold text-[var(--solary-red)]" : ""}
                          >
                            {" "}
                            · Liq {formatSignedPct(p.signedDistanceToLiqPct, 1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="font-mono-num text-right">
                        <div className="text-sm font-semibold">{formatUsdCompact(p.equityUsd)}</div>
                        <div
                          className={`text-xs ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdCompact(p.netPnlUsd, true)} ({formatSignedPct(p.roePct, 1)})
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[var(--solary-ink-3)]" />
                    </div>
                  </button>
                );
              })}

            {/* Predictions: strict 2 lines per row */}
            {(filter === "all" || filter === "predictions") &&
              analytics.predictions.map((pr) => {
                const isExpired = pr.status !== "open";
                const isYes = pr.outcome === "YES";
                const pnlUp = pr.truePnlUsd >= 0;
                const probPct = Math.round(Math.max(0, Math.min(1, pr.markPrice)) * 100);
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => onOpenPredictionDetail(pr)}
                    className={`solary-press flex w-full items-center justify-between gap-3 px-6 py-4 text-left hover:bg-[var(--solary-ground)] ${
                      isExpired ? "opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{pr.question}</div>
                      <div className="mt-0.5 text-xs text-[var(--solary-ink-3)] tabular-nums">
                        {isExpired ? (
                          <span className="text-[var(--solary-red)]">{copy.home.expired} · $0</span>
                        ) : (
                          <>
                            <span
                              className={`font-semibold ${
                                isYes ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                              }`}
                            >
                              {pr.outcome} {probPct}%
                            </span>
                            {" · "}
                            {formatShortDate(pr.resolutionDateIso)}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="font-mono-num text-right">
                        <div className="text-sm font-semibold">
                          {formatUsdCompact(pr.markValueUsd)}
                        </div>
                        <div
                          className={`text-xs ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdCompact(pr.truePnlUsd, true)}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[var(--solary-ink-3)]" />
                    </div>
                  </button>
                );
              })}

            {/* Spot & Cash: strict 2 lines per row */}
            {(filter === "all" || filter === "spot") &&
              snapshot.spotAssets.map((s) => (
                <div
                  key={`${s.walletAddress}-${s.mint}`}
                  className="flex items-center justify-between gap-3 px-6 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{s.symbol}</div>
                    <div className="text-xs text-[var(--solary-ink-3)] tabular-nums">
                      {s.isStablecoin ? copy.home.freeCash : copy.home.spotToken} ·{" "}
                      {s.amount.toLocaleString("en-US", { maximumFractionDigits: 3 })}
                    </div>
                  </div>
                  <div className="font-mono-num text-right">
                    <div className="text-sm font-semibold">{formatUsdCompact(s.valueUsd)}</div>
                    <div className="text-xs text-[var(--solary-ink-3)]">
                      {formatPrice(s.priceUsd)}
                    </div>
                  </div>
                </div>
              ))}

            {analytics.perps.length === 0 &&
              analytics.predictions.length === 0 &&
              snapshot.spotAssets.length === 0 && (
                <div className="px-6 py-10 text-center text-xs text-[var(--solary-ink-3)]">
                  {copy.home.noPositions}
                </div>
              )}
          </div>
        </section>
      </div>

      {/* ====================================================================
          KEY METRICS STRIP (Calm, breathable 1px cells — zero K01 codes)
         ==================================================================== */}
      <section className="bg-[var(--solary-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-6 py-3.5 sm:px-8">
          <h2 className="text-sm font-bold text-[var(--solary-ink)]">{copy.home.yourKpis}</h2>
          <button
            type="button"
            onClick={onGoToPlaybook}
            className="text-xs font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-accent)]"
          >
            {copy.home.customize} →
          </button>
        </div>

        {enabledKpis.length === 0 ? (
          <p className="px-6 py-6 text-xs text-[var(--solary-ink-3)]">{copy.home.noKpisSelected}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {enabledKpis.map((kpiId) => {
              const k = renderKpiDisplay(kpiId, analytics, locale);
              return (
                <div
                  key={kpiId}
                  className="min-w-0 border-r border-b border-[var(--solary-divider)] px-6 py-5 last:border-r-0"
                >
                  <div className="truncate text-xs text-[var(--solary-ink-2)]">{k.label}</div>
                  <div
                    className={`mt-1.5 text-2xl font-bold tracking-[-0.03em] tabular-nums ${TONE_CLASS[k.tone]}`}
                  >
                    {k.value}
                  </div>
                  <div className="mt-1 truncate text-xs text-[var(--solary-ink-3)] tabular-nums">
                    {k.sub}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ====================================================================
          QUIET LIVE INTEL PREVIEW (3 clean lines, zero category box noise)
         ==================================================================== */}
      <section className="bg-[var(--solary-surface)]">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--solary-border)] px-6 py-3.5 sm:px-8">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--solary-accent)]" />
            <h2 className="text-sm font-bold text-[var(--solary-ink)]">
              {copy.home.intelPreviewTitle}
            </h2>
          </div>
          {onGoToIntel && (
            <button
              type="button"
              onClick={onGoToIntel}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-accent)]"
            >
              <span>{copy.home.openFullFeed}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {intelLoading && intelPreview.length === 0 ? (
          <div className="divide-y divide-[var(--solary-divider)]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse bg-[var(--solary-soft)]/40" />
            ))}
          </div>
        ) : intelPreview.length === 0 ? (
          <p className="px-6 py-6 text-xs text-[var(--solary-ink-3)]">
            {copy.home.intelPreviewEmpty}
          </p>
        ) : (
          <div className="divide-y divide-[var(--solary-divider)]">
            {intelPreview.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onGoToIntel?.()}
                className="solary-press flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left hover:bg-[var(--solary-ground)] sm:px-8"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[var(--solary-ink)]">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--solary-ink-3)]">{item.source}</div>
                </div>
                {item.metricBadge ? (
                  <span className="font-mono-num shrink-0 text-xs font-semibold text-[var(--solary-accent)]">
                    {item.metricBadge}
                  </span>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--solary-ink-3)]" />
                )}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
