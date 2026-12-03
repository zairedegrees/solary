"use client";

import {
  Activity,
  ArrowRight,
  ChevronRight,
  Radio,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";

import { LiquidationMeter } from "@/components/charts/LiquidationMeter";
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
          sub: locale === "fr" ? "100% cash / neutre" : "100% cash / neutral",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.var95.label,
        value: `-${formatUsdCompact(v.var95Usd24h)}`,
        sub: `${v.var95PctNw.toFixed(1)}% NW · CVaR -${formatUsdCompact(v.cvar95Usd24h)}`,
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
            ? "$0/d"
            : paying
              ? `-${formatUsdCompact(analytics.netDailyCarryUsd)}/d`
              : earning
                ? `+${formatUsdCompact(Math.abs(analytics.netDailyCarryUsd))}/d`
                : "$0/d",
        sub:
          analytics.perps.length === 0
            ? locale === "fr"
              ? "Aucun levier"
              : "No leverage"
            : paying
              ? `${analytics.weightedCarryAprPct.toFixed(1)}% APR · -${formatUsdCompact(analytics.grossAnnualBleedUsd)}/yr`
              : locale === "fr"
                ? "Funding perçu"
                : "Net funding earned",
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
        sub: `${liq.market} · ${formatPrice(liq.liquidationPrice)}`,
        tone: liq.absDistancePct < 15 ? "red" : liq.absDistancePct < 25 ? "amber" : "green",
      };
    }
    case "freeCash":
      return {
        label: copy.kpi.freeCash.label,
        value: formatUsdCompact(analytics.freeCashUsd),
        sub: `${formatUsdCompact(analytics.stablecoinCashUsd)} stables`,
        tone: "ink",
      };
    case "lockedCapital":
      return {
        label: copy.kpi.lockedCapital.label,
        value: formatUsdCompact(analytics.lockedCapitalUsd),
        sub: locale === "fr" ? "Marge, paris & ordres" : "Margin, bets & orders",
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
      const second = analytics.assetDeltas[1];
      return {
        label: locale === "fr" ? `Delta ${top.asset}` : `Net ${top.asset} delta`,
        value: formatUsdCompact(top.netDeltaUsd, true),
        sub: second
          ? `${formatSignedPct(top.exposurePctOfNetWorth, 0)} NW · ${second.asset} ${formatUsdCompact(second.netDeltaUsd, true)}`
          : `${formatSignedPct(top.exposurePctOfNetWorth, 0)} NW`,
        tone: top.netDeltaUsd >= 0 ? "green" : "red",
      };
    }
    case "feeRunway": {
      const rw = analytics.shortestFeeRunway;
      if (!rw) {
        return {
          label: copy.kpi.feeRunway.label,
          value: "∞",
          sub: locale === "fr" ? "Aucun carry payé" : "No carry bleed",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.feeRunway.label,
        value: `${Math.round(rw.days)}${locale === "fr" ? "j" : "d"}`,
        sub: `${rw.market} flat`,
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
            ? `Incl. -${formatUsdCompact(analytics.predictionExpiredLossUsd)} exp.`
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
          ? "<24h"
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
        value: `${analytics.effectiveLeverage.toFixed(2)}×`,
        sub: `${analytics.marginUtilizationPct.toFixed(0)}% margin`,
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
 * SOLARY SWISS INSTRUMENT — Primary Portfolio View.
 * Full-bleed 1px architectural grid (zero SaaS card-itis, zero pastel pill soup):
 * - Zone 01: Monumental 64px Rolling Net Worth + THE SOLAR HORIZON live risk flight instrument
 * - Zone 02: Crisp Holdings Ledger with vernier Liquidation Meters & live Prediction odds bars
 * - Zone 03: Borderless 1px Telemetry KPI Matrix (incl. 24h VaR 95%)
 * - Zone 04: Live Market Intel Tape filtered to your holdings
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
    for (const item of intelItems) {
      if (picked.length >= 3) break;
      if (!seenIds.has(item.id)) {
        picked.push(item);
        seenIds.add(item.id);
      }
    }
    return picked.slice(0, 3);
  }, [intelItems]);

  const intelMatchCount = useMemo(
    () => intelItems.filter((item) => item.matchesPortfolio).length,
    [intelItems]
  );

  const totalNw = analytics.trueNetWorthUsd || 1;
  const spotPct = Math.round((analytics.spotTotalUsd / totalNw) * 100);
  const perpPct = Math.round((analytics.perpEquityUsd / totalNw) * 100);
  const predPct = Math.max(0, 100 - spotPct - perpPct);

  const topPlan = recommendations[0] ?? null;

  return (
    <div className="divide-y divide-[var(--solary-border)]">
      {/* ====================================================================
          TOP ARCHITECTURAL SPLIT: ZONE 01 (HERO + HORIZON) | ZONE 02 (LEDGER)
         ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* ZONE 01: Monumental Net Worth + The Solar Horizon Instrument */}
        <div className="flex flex-col justify-between bg-[var(--solary-surface-elevated)] lg:col-span-7 lg:border-r lg:border-[var(--solary-border)]">
          <div>
            {/* Monumental Readout Block */}
            <div className="px-5 pt-6 pb-5 sm:px-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                    01
                  </span>
                  <span className="font-tech-label text-[var(--solary-ink-2)]">
                    {copy.home.totalNetWorth}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] tracking-[0.1em] text-[var(--solary-ink-3)] uppercase">
                  {snapshot.wallets.length} WALLET{snapshot.wallets.length > 1 ? "S" : ""} // 100%{" "}
                  {locale === "fr" ? "RÉCONCILIÉ" : "RECONCILED"}
                </span>
              </div>

              {/* Monumental 64px Rolling Display Number */}
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-3">
                <RollingNumber
                  value={displayedNetWorth}
                  formatter={formatUsdExact}
                  className="text-[44px] font-bold leading-[0.94] tracking-[-0.045em] tabular-nums sm:text-[62px]"
                />
                {horizonReadout && (
                  <span className="font-mono-num border border-[var(--solary-accent)] bg-[var(--solary-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--solary-accent)] uppercase">
                    {horizonReadout.assetScope} {formatSignedPct(horizonReadout.shockPct, 0)}
                    {horizonReadout.protectedMode ? " · PROTECTED" : ""}
                  </span>
                )}
              </div>

              {/* Crisp Delta & Sub-telemetry */}
              <div className="font-mono-num mt-3 flex flex-wrap items-center gap-3 text-xs">
                <span
                  className={`font-bold ${
                    isPositive ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                  }`}
                >
                  {isPositive ? "▲" : "▼"} {formatUsdExact(displayedDeltaUsd, true)} (
                  {formatSignedPct(displayedDeltaPct, 2)})
                </span>
                <span className="text-[11px] text-[var(--solary-ink-3)]">
                  {horizonReadout
                    ? horizonReadout.simulatedPriceUsd !== null
                      ? `${horizonReadout.assetScope} @ ${formatPrice(horizonReadout.simulatedPriceUsd)}`
                      : locale === "fr"
                        ? "Choc corrélé simulé"
                        : "Simulated shock"
                    : locale === "fr"
                      ? "PnL ouvert net de frais"
                      : "Open PnL net of fees"}
                </span>
              </div>

              {/* Precision 4px Allocation Strip */}
              <div className="mt-5 space-y-2">
                <div className="flex h-[5px] w-full gap-[2px] bg-[var(--solary-soft)]">
                  {spotPct > 0 && (
                    <div
                      style={{ width: `${spotPct}%` }}
                      className="bg-[var(--solary-ink)] transition-all duration-300"
                    />
                  )}
                  {perpPct > 0 && (
                    <div
                      style={{ width: `${perpPct}%` }}
                      className="bg-[var(--solary-accent)] transition-all duration-300"
                    />
                  )}
                  {predPct > 0 && (
                    <div
                      style={{ width: `${predPct}%` }}
                      className="bg-[var(--solary-green-vivid)] transition-all duration-300"
                    />
                  )}
                </div>
                <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.04em] text-[var(--solary-ink-2)] uppercase">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 bg-[var(--solary-ink)]" />
                    SPOT {formatUsdCompact(analytics.spotTotalUsd)} ({spotPct}%)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 bg-[var(--solary-accent)]" />
                    PERPS {formatUsdCompact(analytics.perpEquityUsd)} ({perpPct}%)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 bg-[var(--solary-green-vivid)]" />
                    {copy.home.predictions.toUpperCase()}{" "}
                    {formatUsdCompact(analytics.predictionMarkValueUsd)} ({predPct}%)
                  </span>
                  {analytics.restingOrdersUsd > 0 && (
                    <span className="flex items-center gap-1.5 text-[var(--solary-ink-3)]">
                      <span className="h-2 w-2 bg-[var(--solary-ink-3)]" />
                      {copy.home.orders.toUpperCase()}{" "}
                      {formatUsdCompact(analytics.restingOrdersUsd)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* THE SOLAR HORIZON — Proprietary Scrubbable Risk Flight Instrument */}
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

          {/* Bottom Strip of Zone 01: Primary Alert + 3 Mechanical Hardware Command Keys */}
          <div>
            {topPlan ? (
              <button
                type="button"
                onClick={() => onOpenProtect(recommendations, 0)}
                className="solary-press flex w-full items-center justify-between gap-3 border-t border-[var(--solary-border)] border-l-4 border-l-[var(--solary-red)] bg-[var(--solary-red-soft)] px-5 py-3 text-left transition-opacity hover:opacity-90"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--solary-red)]" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--solary-ink)]">
                      {topPlan.title}
                    </div>
                    {analytics.bestVenueSwitch && topPlan.kind !== "phoenix_venue_switch" && (
                      <div className="font-mono-num mt-0.5 text-[11px] font-medium text-[var(--solary-green)]">
                        {locale === "fr" ? "AUSSI : ÉCONOMISEZ" : "ALSO: SAVE"}{" "}
                        {formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/MO ON
                        PHOENIX ({analytics.bestVenueSwitch.paybackDays.toFixed(1)}D PAYBACK)
                      </div>
                    )}
                  </div>
                </div>
                <span className="font-mono-num flex shrink-0 items-center gap-1 text-[11px] font-bold tracking-[0.08em] text-[var(--solary-red)] uppercase">
                  <span>{copy.home.review}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2.5 border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-5 py-3 text-xs text-[var(--solary-ink-2)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--solary-green)]" />
                <span>{copy.home.allGreen}</span>
              </div>
            )}

            {/* 3 Mechanical Hardware Action Keys */}
            <div className="grid grid-cols-3 border-t border-[var(--solary-border)]">
              <button
                type="button"
                onClick={() =>
                  recommendations.length > 0 ? onOpenProtect(recommendations, 0) : onGoToPlaybook()
                }
                className="solary-press font-mono-num flex items-center justify-center gap-2 border-r border-[var(--solary-border)] bg-[var(--solary-accent)] px-3 py-3.5 text-[11px] font-bold tracking-[0.08em] text-[var(--solary-on-accent)] uppercase hover:opacity-90"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>{locale === "fr" ? "Protéger" : "Protect"}</span>
                {recommendations.length > 0 && (
                  <span className="bg-black/20 px-1.5 py-0.2 text-[10px]">
                    {recommendations.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onGoToSimulate?.()}
                className="solary-press font-mono-num flex items-center justify-center gap-2 border-r border-[var(--solary-border)] bg-[var(--solary-surface)] px-3 py-3.5 text-[11px] font-bold tracking-[0.08em] text-[var(--solary-ink)] uppercase hover:bg-[var(--solary-soft)]"
              >
                <Activity className="h-3.5 w-3.5 text-[var(--solary-ink-2)]" />
                <span>{copy.nav.simulate}</span>
              </button>

              <button
                type="button"
                onClick={() => onGoToIntel?.()}
                className="solary-press font-mono-num flex items-center justify-center gap-2 bg-[var(--solary-surface)] px-3 py-3.5 text-[11px] font-bold tracking-[0.08em] text-[var(--solary-ink)] uppercase hover:bg-[var(--solary-soft)]"
              >
                <Radio className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
                <span>{copy.nav.intel}</span>
                {intelMatchCount > 0 && (
                  <span className="text-[var(--solary-accent)]">[{intelMatchCount}]</span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ZONE 02: Swiss Holdings Ledger (zero avatars, zero pastel soup) */}
        <section className="flex flex-col border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-5 lg:border-t-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--solary-border)] px-5 py-3">
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                02
              </span>
              <h2 className="font-tech-label text-[var(--solary-ink)]">{copy.home.holdings}</h2>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              {(
                [
                  { id: "all", label: copy.home.filterAll },
                  { id: "perps", label: `${copy.home.filterPerps} ${analytics.perps.length}` },
                  {
                    id: "predictions",
                    label: `${copy.home.filterBets} ${analytics.predictions.length}`,
                  },
                  { id: "spot", label: `${copy.home.filterSpot} ${snapshot.spotAssets.length}` },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`font-mono-num relative py-1 text-[10px] font-bold tracking-[0.08em] uppercase transition-colors ${
                      active
                        ? "text-[var(--solary-ink)]"
                        : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-0 -bottom-1 h-[2px] bg-[var(--solary-accent)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {/* Perps */}
            {(filter === "all" || filter === "perps") &&
              analytics.perps.map((p) => {
                const isLong = p.side === "LONG";
                const pnlUp = p.netPnlUsd >= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPerpDetail(p)}
                    className="solary-press flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--solary-ground)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold tracking-tight">{p.market}</span>
                        <span
                          className={`font-mono-num text-[10px] font-bold uppercase ${
                            isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {isLong ? "▲ LONG" : "▼ SHORT"}{" "}
                          {Number.isFinite(p.effectiveLeverage)
                            ? `${p.effectiveLeverage.toFixed(1)}×`
                            : ""}
                        </span>
                        <span className="font-mono-num text-[10px] tracking-[0.06em] text-[var(--solary-ink-3)] uppercase">
                          · {p.venue === "jupiter" ? "JUPITER" : "PHOENIX"}
                        </span>
                      </div>
                      <div className="font-mono-num mt-0.5 truncate text-[11px] text-[var(--solary-ink-3)]">
                        {formatUsdCompact(p.sizeUsd)} · MARK {formatPrice(p.markPrice)}
                      </div>
                      <LiquidationMeter
                        signedDistancePct={p.signedDistanceToLiqPct}
                        absDistancePct={p.absDistanceToLiqPct}
                        variant="compact"
                        locale={locale}
                      />
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="font-mono-num text-right">
                        <div className="text-sm font-bold">{formatUsdCompact(p.equityUsd)}</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdCompact(p.netPnlUsd, true)} ({formatSignedPct(p.roePct, 1)})
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                    </div>
                  </button>
                );
              })}

            {/* Predictions */}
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
                    className={`solary-press flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[var(--solary-ground)] ${
                      isExpired ? "opacity-65" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono-num shrink-0 px-1.5 py-0.2 text-[9px] font-bold tracking-[0.06em] uppercase ${
                            isExpired
                              ? "bg-[var(--solary-soft)] text-[var(--solary-ink-3)]"
                              : isYes
                                ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                                : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                          }`}
                        >
                          {isExpired ? "EXP" : pr.outcome}
                        </span>
                        <span className="truncate text-sm font-semibold">{pr.question}</span>
                      </div>
                      <div className="font-mono-num mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] tracking-[0.04em] text-[var(--solary-ink-3)] uppercase">
                        <span>{pr.venue === "world" ? "WORLD.XYZ" : "JUPITER"}</span>
                        {isExpired ? (
                          <span className="font-bold text-[var(--solary-red)]">
                            · {copy.home.expired} ($0)
                          </span>
                        ) : (
                          <>
                            <span>· {formatShortDate(pr.resolutionDateIso)}</span>
                            <span className="text-[var(--solary-green)]">
                              · MAX {formatUsdCompact(pr.maxNetProfitUsd, true)}
                            </span>
                          </>
                        )}
                      </div>
                      {!isExpired && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-[3px] w-20 bg-[var(--solary-soft)]">
                            <div
                              className={`h-full ${
                                isYes
                                  ? "bg-[var(--solary-green-vivid)]"
                                  : "bg-[var(--solary-red-vivid)]"
                              }`}
                              style={{ width: `${Math.max(6, probPct)}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-[10px] font-semibold text-[var(--solary-ink-2)]">
                            {probPct}% {pr.outcome}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="font-mono-num text-right">
                        <div className="text-sm font-bold">{formatUsdCompact(pr.markValueUsd)}</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdCompact(pr.truePnlUsd, true)}
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                    </div>
                  </button>
                );
              })}

            {/* Spot & Free Cash */}
            {(filter === "all" || filter === "spot") &&
              snapshot.spotAssets.map((s) => (
                <div
                  key={`${s.walletAddress}-${s.mint}`}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-mono-num flex h-7 w-11 shrink-0 items-center justify-center border border-[var(--solary-border)] bg-[var(--solary-ground)] text-[10px] font-bold">
                      {s.symbol.slice(0, 4)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold">{s.symbol}</div>
                      <div className="font-mono-num text-[10px] tracking-[0.04em] text-[var(--solary-ink-3)] uppercase">
                        {s.isStablecoin ? copy.home.freeCash : copy.home.spotToken} ·{" "}
                        {s.amount.toLocaleString("en-US", { maximumFractionDigits: 3 })}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-right">
                    <div className="text-sm font-bold">{formatUsdCompact(s.valueUsd)}</div>
                    <div className="text-[11px] text-[var(--solary-ink-3)]">
                      {formatPrice(s.priceUsd)}
                    </div>
                  </div>
                </div>
              ))}

            {analytics.perps.length === 0 &&
              analytics.predictions.length === 0 &&
              snapshot.spotAssets.length === 0 && (
                <div className="px-5 py-8 text-center text-xs text-[var(--solary-ink-3)]">
                  {copy.home.noPositions}
                </div>
              )}
          </div>
        </section>
      </div>

      {/* ====================================================================
          ZONE 03: INSTRUMENT TELEMETRY (BORDERLESS 1PX SWISS KPI MATRIX)
         ==================================================================== */}
      <section className="bg-[var(--solary-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
              03
            </span>
            <h2 className="font-tech-label text-[var(--solary-ink)]">{copy.home.yourKpis}</h2>
          </div>
          <button
            type="button"
            onClick={onGoToPlaybook}
            className="font-mono-num text-[10px] font-bold tracking-[0.1em] text-[var(--solary-ink-2)] uppercase hover:text-[var(--solary-accent)]"
          >
            {copy.home.customize} →
          </button>
        </div>

        {enabledKpis.length === 0 ? (
          <p className="px-5 py-6 text-xs text-[var(--solary-ink-3)]">{copy.home.noKpisSelected}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {enabledKpis.map((kpiId, idx) => {
              const k = renderKpiDisplay(kpiId, analytics, locale);
              return (
                <div
                  key={kpiId}
                  className="min-w-0 border-r border-b border-[var(--solary-divider)] px-5 py-4 last:border-r-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-semibold text-[var(--solary-ink-2)]">
                      {k.label}
                    </span>
                    <span className="font-mono-num text-[9px] text-[var(--solary-ink-3)]">
                      K{String(idx + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div
                    className={`mt-2 text-2xl font-bold tracking-[-0.03em] tabular-nums ${TONE_CLASS[k.tone]}`}
                  >
                    {k.value}
                  </div>
                  <div className="font-mono-num mt-1 truncate text-[10px] text-[var(--solary-ink-3)]">
                    {k.sub}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ====================================================================
          ZONE 04: LIVE INTEL TAPE + SECONDARY PLAYBOOK QUEUE
         ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Live Intel Tape */}
        <section
          className={`bg-[var(--solary-surface)] ${
            recommendations.length > 1
              ? "lg:col-span-7 lg:border-r lg:border-[var(--solary-border)]"
              : "lg:col-span-12"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--solary-border)] px-5 py-3">
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                04
              </span>
              <span className="solary-live-dot h-1.5 w-1.5 rounded-full bg-[var(--solary-accent)]" />
              <h2 className="font-tech-label text-[var(--solary-ink)]">
                {copy.home.intelPreviewTitle}
              </h2>
            </div>
            {onGoToIntel && (
              <button
                type="button"
                onClick={onGoToIntel}
                className="font-mono-num inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-bold tracking-[0.1em] text-[var(--solary-ink-2)] uppercase hover:text-[var(--solary-accent)]"
              >
                <span>{copy.home.openFullFeed}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {intelLoading && intelPreview.length === 0 ? (
            <div className="divide-y divide-[var(--solary-divider)]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse bg-[var(--solary-soft)]/50 px-5" />
              ))}
            </div>
          ) : intelPreview.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[var(--solary-ink-3)]">
              {copy.home.intelPreviewEmpty}
            </p>
          ) : (
            <div className="divide-y divide-[var(--solary-divider)]">
              {intelPreview.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onGoToIntel?.()}
                  className="solary-press flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[var(--solary-ground)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-mono-num w-14 shrink-0 border border-[var(--solary-border)] bg-[var(--solary-ground)] py-0.5 text-center text-[9px] font-bold tracking-[0.08em] text-[var(--solary-ink-2)] uppercase">
                      {item.category === "funding"
                        ? "CARRY"
                        : item.category === "prediction"
                          ? "ODDS"
                          : "NEWS"}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--solary-ink)]">
                        {item.title}
                      </div>
                      <div className="font-mono-num mt-0.5 text-[10px] text-[var(--solary-ink-3)]">
                        {item.source}
                        {item.assets[0] ? ` · ${item.assets[0]}` : ""}
                      </div>
                    </div>
                  </div>
                  {item.metricBadge ? (
                    <span className="font-mono-num shrink-0 text-[11px] font-bold text-[var(--solary-accent)]">
                      {item.metricBadge}
                    </span>
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Secondary Playbook Queue */}
        {recommendations.length > 1 && (
          <section className="border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-5 lg:border-t-0">
            <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3">
              <h2 className="font-tech-label text-[var(--solary-ink-2)]">
                {copy.home.otherAlerts} [{recommendations.length - 1}]
              </h2>
              <button
                type="button"
                onClick={onGoToPlaybook}
                className="font-mono-num text-[10px] font-bold tracking-[0.1em] text-[var(--solary-ink-3)] uppercase hover:text-[var(--solary-ink)]"
              >
                {copy.home.editPlaybook} →
              </button>
            </div>
            <div className="divide-y divide-[var(--solary-divider)]">
              {recommendations.slice(1, 4).map((plan, idx) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => onOpenProtect(recommendations, idx + 1)}
                  className="solary-press flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[var(--solary-ground)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{plan.title}</div>
                    <div className="font-mono-num mt-0.5 text-[10px] tracking-[0.06em] text-[var(--solary-ink-3)] uppercase">
                      {plan.venue === "phoenix"
                        ? "PHOENIX PERPS"
                        : plan.venue === "jupiter-prediction"
                          ? "JUPITER PREDICTION"
                          : plan.venue === "world"
                            ? "WORLD.XYZ"
                            : "JUPITER PERPS"}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
