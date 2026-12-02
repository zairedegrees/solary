"use client";

import {
  ArrowRight,
  ChevronRight,
  Flame,
  Newspaper,
  Radio,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";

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
  onGoToIntel?: () => void;
}

type PositionFilter = "all" | "perps" | "predictions" | "spot";

function buildReconciledCurve(netWorth: number, totalOpenPnl: number): number[] {
  // POURQUOI: La trajectoire part exactement du coût/base (NetWorth - OpenPnL) et se termine
  // exactement sur `netWorth` afin d'éviter toute divergence chiffrée entre Hero et courbe.
  const baseline = Math.max(0, netWorth - totalOpenPnl);
  const diff = netWorth - baseline;
  const weights = [0, 0.18, 0.12, 0.44, 0.62, 0.56, 0.84, 1];
  return weights.map((w) => Math.max(0, baseline + diff * w));
}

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
            ? "$0/day"
            : paying
              ? `-${formatUsdCompact(analytics.netDailyCarryUsd)}/d`
              : earning
                ? `+${formatUsdCompact(Math.abs(analytics.netDailyCarryUsd))}/d`
                : "$0/day",
        sub:
          analytics.perps.length === 0
            ? locale === "fr"
              ? "Aucun levier perp"
              : "No perp leverage"
            : paying
              ? `${analytics.weightedCarryAprPct.toFixed(1)}% APR · -${formatUsdCompact(analytics.grossAnnualBleedUsd)}/yr`
              : locale === "fr"
                ? "Funding net perçu"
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
          sub: locale === "fr" ? "Aucun levier ouvert" : "No open leverage",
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
        label: locale === "fr" ? `Delta net ${top.asset}` : `Net ${top.asset} delta`,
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
          value: locale === "fr" ? "Illimité" : "Unlimited",
          sub: locale === "fr" ? "Aucun carry payé" : "No carry bleed",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.feeRunway.label,
        value: `${Math.round(rw.days)}${locale === "fr" ? "j" : "d"}`,
        sub: locale === "fr" ? `${rw.market} à prix plat` : `${rw.market} at flat price`,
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
              ? "Exposition équilibrée"
              : "Balanced exposure",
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
            ? `Incl. -${formatUsdCompact(analytics.predictionExpiredLossUsd)} ${locale === "fr" ? "expirés" : "expired"}`
            : locale === "fr"
              ? `${analytics.predictionOpenCount} marchés ouverts`
              : `${analytics.predictionOpenCount} open markets`,
        tone: analytics.predictionTruePnlUsd >= 0 ? "green" : "red",
      };
    case "nextResolution": {
      const next = analytics.nextResolution;
      if (!next) {
        return {
          label: copy.kpi.nextResolution.label,
          value: locale === "fr" ? "Aucune" : "None",
          sub: locale === "fr" ? "Aucun marché ouvert" : "No open markets",
          tone: "ink",
        };
      }
      const daysLabel =
        next.daysUntilResolution < 1
          ? "< 24h"
          : locale === "fr"
            ? `${Math.ceil(next.daysUntilResolution)}j restants`
            : `${Math.ceil(next.daysUntilResolution)}d left`;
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
        sub:
          locale === "fr"
            ? `${analytics.marginUtilizationPct.toFixed(0)}% marge utilisée`
            : `${analytics.marginUtilizationPct.toFixed(0)}% margin used`,
        tone: analytics.effectiveLeverage > 2.5 ? "red" : "ink",
      };
  }
}

const TONE_CLASS: Record<"green" | "red" | "amber" | "ink", string> = {
  green: "text-[var(--solary-green)]",
  red: "text-[var(--solary-red)]",
  amber: "text-[var(--solary-amber)]",
  ink: "text-[var(--solary-ink)]",
};

/**
 * Primary Portfolio Home screen:
 * Wealth-first hero with exact Net Worth reconciliation, 100% allocation bar,
 * annualized fee/risk verdict, modular Playbook KPIs, and clean scannable positions list.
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
  onGoToIntel,
}: PortfolioHomeViewProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<PositionFilter>("all");

  // POURQUOI: Sélectionne un aperçu équilibré (max 3 signaux : funding / prédiction / actu)
  // en priorisant les actifs présents dans le portefeuille pour garder Home épuré.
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

  const totalOpenPnlUsd = useMemo(() => {
    const perpPnl = analytics.perps.reduce((s, p) => s + p.netPnlUsd, 0);
    return perpPnl + analytics.predictionTruePnlUsd;
  }, [analytics]);

  const baseValue = Math.max(1, analytics.trueNetWorthUsd - totalOpenPnlUsd);
  const openPnlPct = (totalOpenPnlUsd / baseValue) * 100;
  const isPositive = totalOpenPnlUsd >= 0;

  const curvePoints = useMemo(
    () => buildReconciledCurve(analytics.trueNetWorthUsd, totalOpenPnlUsd),
    [analytics.trueNetWorthUsd, totalOpenPnlUsd]
  );

  const svgPath = useMemo(() => {
    const w = 420;
    const h = 92;
    const padY = 10;
    const min = Math.min(...curvePoints);
    const max = Math.max(...curvePoints);
    const span = max - min || 1;
    const pts = curvePoints.map((v, i) => [
      (i / (curvePoints.length - 1)) * w,
      h - padY - ((v - min) / span) * (h - padY * 2),
    ]);
    const line = pts
      .map((pt, i) => `${i === 0 ? "M" : "L"}${pt[0]!.toFixed(1)},${pt[1]!.toFixed(1)}`)
      .join(" ");
    const area = `${line} L${w},${h} L0,${h} Z`;
    const last = pts[pts.length - 1]!;
    return { line, area, lastX: last[0]!, lastY: last[1]! };
  }, [curvePoints]);

  const totalNw = analytics.trueNetWorthUsd || 1;
  const spotPct = Math.round((analytics.spotTotalUsd / totalNw) * 100);
  const perpPct = Math.round((analytics.perpEquityUsd / totalNw) * 100);
  const predPct = Math.max(0, 100 - spotPct - perpPct);

  const topPlan = recommendations[0] ?? null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Hero Net Worth + Verdict + Modular KPIs */}
      <div className="space-y-5 lg:col-span-7">
        {/* Wealth Hero Card */}
        <section className="overflow-hidden rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] pt-6 pb-5">
          <div className="px-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--solary-ink-2)]">
                {copy.home.totalNetWorth}
              </span>
              <span className="text-[11px] font-medium text-[var(--solary-ink-3)] tabular-nums">
                {snapshot.wallets.length} wallet{snapshot.wallets.length > 1 ? "s" : ""} · 100%{" "}
                {locale === "fr" ? "réconcilié" : "reconciled"}
              </span>
            </div>

            <div className="mt-1.5 text-[36px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[42px]">
              {formatUsdExact(analytics.trueNetWorthUsd)}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm tabular-nums">
              <span
                className={`font-semibold ${
                  isPositive ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                }`}
              >
                {isPositive ? "▲" : "▼"} {formatUsdExact(totalOpenPnlUsd, true)} (
                {formatSignedPct(openPnlPct, 2)})
              </span>
              <span className="text-xs text-[var(--solary-ink-3)]">Open PnL net of fees</span>
            </div>
          </div>

          {/* Edge-to-Edge Reconciled Curve */}
          <div className="mt-3">
            <svg viewBox="0 0 420 92" className="block h-[92px] w-full">
              <defs>
                <linearGradient id="solaryCurveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={isPositive ? "#00A854" : "#E5322D"}
                    stopOpacity="0.14"
                  />
                  <stop
                    offset="100%"
                    stopColor={isPositive ? "#00A854" : "#E5322D"}
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>
              <path d={svgPath.area} fill="url(#solaryCurveGrad)" />
              <path
                d={svgPath.line}
                fill="none"
                stroke={isPositive ? "#00A854" : "#E5322D"}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={Math.min(414, svgPath.lastX)}
                cy={svgPath.lastY}
                r="4"
                fill={isPositive ? "#00A854" : "#E5322D"}
                stroke="var(--solary-surface)"
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* 100% Reconciled Allocation Bar */}
          <div className="mt-3 space-y-2 border-t border-[var(--solary-divider)] px-5 pt-4">
            <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--solary-soft)]">
              {spotPct > 0 && (
                <div style={{ width: `${spotPct}%` }} className="bg-[var(--solary-ink)]" />
              )}
              {perpPct > 0 && (
                <div style={{ width: `${perpPct}%` }} className="bg-[var(--solary-amber-vivid)]" />
              )}
              {predPct > 0 && (
                <div style={{ width: `${predPct}%` }} className="bg-[var(--solary-green-vivid)]" />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--solary-ink-2)] tabular-nums">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--solary-ink)]" />
                Spot &amp; Cash {formatUsdCompact(analytics.spotTotalUsd)}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--solary-amber-vivid)]" />
                Perps {formatUsdCompact(analytics.perpEquityUsd)}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--solary-green-vivid)]" />
                Predictions {formatUsdCompact(analytics.predictionMarkValueUsd)}
              </span>
              {analytics.restingOrdersUsd > 0 && (
                <span className="flex items-center gap-1.5 text-[var(--solary-ink-2)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--solary-ink-3)]" />
                  Orders {formatUsdCompact(analytics.restingOrdersUsd)}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Single High-Signal Verdict Row (Annualized bleed or Phoenix savings or Top Playbook alert) */}
        {topPlan ? (
          <button
            type="button"
            onClick={() => onOpenProtect(recommendations, 0)}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-opacity hover:opacity-90 ${
              topPlan.severity === "critical"
                ? "border-[var(--solary-red)]/15 bg-[var(--solary-red-soft)]"
                : "border-[var(--solary-amber)]/20 bg-[var(--solary-amber-soft)]"
            }`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldAlert
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  topPlan.severity === "critical"
                    ? "text-[var(--solary-red)]"
                    : "text-[var(--solary-amber)]"
                }`}
              />
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm font-semibold leading-snug text-[var(--solary-ink)]">
                  {topPlan.title}
                </div>
                {analytics.bestVenueSwitch && topPlan.kind !== "phoenix_venue_switch" && (
                  <div className="text-xs leading-snug text-[var(--solary-green)]">
                    Also: save {formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/mo on
                    Phoenix ({analytics.bestVenueSwitch.paybackDays.toFixed(1)}d payback)
                  </div>
                )}
              </div>
            </div>
            <span
              className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${
                topPlan.severity === "critical"
                  ? "text-[var(--solary-red)]"
                  : "text-[var(--solary-amber)]"
              }`}
            >
              <span>{copy.home.review}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-surface)] px-4 py-3 text-xs text-[var(--solary-ink-2)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--solary-green)]" />
            <span>{copy.home.allGreen}</span>
          </div>
        )}

        {/* Modular KPI Strip (Driven live by Playbook checkboxes) */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--solary-ink-2)]">
              {copy.home.yourKpis}
            </h2>
            <button
              type="button"
              onClick={onGoToPlaybook}
              className="text-xs font-medium text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
            >
              {copy.home.customize}
            </button>
          </div>

          {enabledKpis.length === 0 ? (
            <p className="text-xs text-[var(--solary-ink-3)]">{copy.home.noKpisSelected}</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
              {enabledKpis.map((kpiId) => {
                const k = renderKpiDisplay(kpiId, analytics, locale);
                return (
                  <div key={kpiId} className="min-w-0">
                    <div className="text-xs text-[var(--solary-ink-3)]">{k.label}</div>
                    <div
                      className={`mt-0.5 text-xl font-bold tracking-tight tabular-nums ${TONE_CLASS[k.tone]}`}
                    >
                      {k.value}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--solary-ink-3)] tabular-nums">
                      {k.sub}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Sleek Portfolio-Aware Live Intel Preview Card (links to full Intel tab) */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-3.5 w-3.5 text-[var(--solary-amber-vivid)]" />
              <h2 className="text-xs font-semibold text-[var(--solary-ink-2)]">
                {copy.home.intelPreviewTitle}
              </h2>
            </div>
            {onGoToIntel && (
              <button
                type="button"
                onClick={onGoToIntel}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
              >
                <span>{copy.home.openFullFeed}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {intelLoading && intelPreview.length === 0 ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-xl bg-[var(--solary-soft)]" />
              ))}
            </div>
          ) : intelPreview.length === 0 ? (
            <p className="text-xs text-[var(--solary-ink-3)]">{copy.home.intelPreviewEmpty}</p>
          ) : (
            <div className="divide-y divide-[var(--solary-divider)]">
              {intelPreview.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onGoToIntel?.()}
                  className="flex w-full items-start justify-between gap-3 py-2.5 text-left first:pt-0 last:pb-0 hover:opacity-85"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 shrink-0">
                      {item.category === "funding" ? (
                        <TrendingUp className="h-3.5 w-3.5 text-[var(--solary-amber)]" />
                      ) : item.category === "prediction" ? (
                        <Flame className="h-3.5 w-3.5 text-[var(--solary-green)]" />
                      ) : (
                        <Newspaper className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="line-clamp-1 text-xs font-semibold text-[var(--solary-ink)]">
                        {item.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--solary-ink-3)]">
                        <span>{item.source}</span>
                        {item.assets[0] && (
                          <span className="rounded bg-[var(--solary-soft)] px-1 py-0.2 font-semibold text-[var(--solary-ink-2)]">
                            {item.assets[0]}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {item.metricBadge ? (
                    <span className="shrink-0 rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-ink-2)] tabular-nums">
                      {item.metricBadge}
                    </span>
                  ) : (
                    <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Unified Positions + Secondary Playbook Actions */}
      <div className="space-y-5 lg:col-span-5">
        {/* Positions Card (Perps + Predictions + Spot & Cash so every dollar is visible) */}
        <section className="overflow-hidden rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--solary-divider)] px-5 py-4">
            <h2 className="text-sm font-semibold">{copy.home.holdings}</h2>
            <div className="inline-flex rounded-full bg-[var(--solary-soft)] p-0.5 text-[11px] font-medium">
              {(
                [
                  { id: "all", label: copy.home.filterAll },
                  { id: "perps", label: `${copy.home.filterPerps} (${analytics.perps.length})` },
                  {
                    id: "predictions",
                    label: `${copy.home.filterBets} (${analytics.predictions.length})`,
                  },
                  { id: "spot", label: `${copy.home.filterSpot} (${snapshot.spotAssets.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-full px-2.5 py-1 transition-colors ${
                    filter === tab.id
                      ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                      : "text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {/* Perps */}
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
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[var(--solary-ground)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          isLong
                            ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                            : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                        }`}
                      >
                        {p.asset}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold">{p.market}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                            }`}
                          >
                            {isLong ? "Long" : "Short"}{" "}
                            {Number.isFinite(p.effectiveLeverage)
                              ? `${p.effectiveLeverage.toFixed(1)}×`
                              : ""}
                          </span>
                        </div>
                        {/* POURQUOI: Wrap au lieu de truncate pour ne jamais couper la distance de liquidation sur mobile 390px */}
                        <div className="flex flex-wrap items-center gap-x-1 text-xs text-[var(--solary-ink-2)] tabular-nums">
                          <span>
                            {p.venue === "jupiter" ? "Jupiter" : "Phoenix"} ·{" "}
                            {formatUsdCompact(p.sizeUsd)}
                          </span>
                          {p.signedDistanceToLiqPct !== null && (
                            <span
                              className={
                                liqDanger
                                  ? "font-semibold text-[var(--solary-red)]"
                                  : "text-[var(--solary-ink-3)]"
                              }
                            >
                              · Liq {formatSignedPct(p.signedDistanceToLiqPct, 1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold">{formatUsdCompact(p.equityUsd)}</div>
                        <div
                          className={`text-xs font-medium ${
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

            {/* Predictions */}
            {(filter === "all" || filter === "predictions") &&
              analytics.predictions.map((pr) => {
                const isExpired = pr.status !== "open";
                const isYes = pr.outcome === "YES";
                const pnlUp = pr.truePnlUsd >= 0;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => onOpenPredictionDetail(pr)}
                    className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[var(--solary-ground)] ${
                      isExpired ? "opacity-75" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          isExpired
                            ? "bg-[var(--solary-soft)] text-[var(--solary-ink-3)]"
                            : isYes
                              ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                              : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                        }`}
                      >
                        {pr.outcome}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{pr.question}</div>
                        <div className="truncate text-xs text-[var(--solary-ink-3)] tabular-nums">
                          {pr.venue === "world" ? "World.xyz" : "Jupiter"} ·{" "}
                          {isExpired
                            ? "Expired · Settled $0"
                            : `Resolves ${formatShortDate(pr.resolutionDateIso)}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-semibold">
                          {formatUsdCompact(pr.markValueUsd)}
                        </div>
                        <div
                          className={`text-xs font-medium ${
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

            {/* Spot & Free Cash */}
            {(filter === "all" || filter === "spot") &&
              snapshot.spotAssets.map((s) => (
                <div
                  key={`${s.walletAddress}-${s.mint}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[11px] font-bold text-[var(--solary-ink)]">
                      {s.symbol.slice(0, 4)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{s.symbol}</div>
                      <div className="text-xs text-[var(--solary-ink-3)] tabular-nums">
                        {s.isStablecoin ? "Available cash" : "Spot"} ·{" "}
                        {s.amount.toLocaleString("en-US", { maximumFractionDigits: 3 })}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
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
                <div className="px-5 py-8 text-center text-xs text-[var(--solary-ink-3)]">
                  No open balances or positions found for this wallet.
                </div>
              )}
          </div>
        </section>

        {/* Secondary Playbook Alerts (if >1 triggered) */}
        {recommendations.length > 1 && (
          <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-5">
            <h2 className="mb-3 text-xs font-semibold text-[var(--solary-ink-2)]">
              More Playbook Suggestions ({recommendations.length - 1})
            </h2>
            <div className="divide-y divide-[var(--solary-divider)]">
              {recommendations.slice(1, 4).map((plan, idx) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => onOpenProtect(recommendations, idx + 1)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left first:pt-0 last:pb-0 hover:opacity-80"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{plan.title}</div>
                    <div className="truncate text-xs text-[var(--solary-ink-3)]">
                      {plan.venue === "phoenix"
                        ? "Phoenix Perps"
                        : plan.venue === "jupiter-prediction"
                          ? "Jupiter Prediction"
                          : plan.venue === "world"
                            ? "World.xyz"
                            : "Jupiter Perps"}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--solary-ink-3)]" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
