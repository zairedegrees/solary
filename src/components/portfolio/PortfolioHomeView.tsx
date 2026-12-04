"use client";

import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Gauge,
  PieChart,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState } from "react";

import { AllocationDonut } from "@/components/charts/AllocationDonut";
import { RollingNumber } from "@/components/charts/RollingNumber";
import {
  SolarHorizonInstrument,
  type HorizonReadout,
} from "@/components/charts/SolarHorizonInstrument";
import { AssetAvatar } from "@/components/ui/AssetAvatar";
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

interface AggregatedSpotRow {
  key: string;
  symbol: string;
  isStablecoin: boolean;
  isUnpriced: boolean;
  amount: number;
  valueUsd: number;
  priceUsd: number;
  walletCount: number;
  weightPct: number;
}

function getKpiIcon(id: KpiId) {
  switch (id) {
    case "var95":
      return AlertTriangle;
    case "dailyBleed":
      return Flame;
    case "closestLiq":
      return Gauge;
    case "freeCash":
      return Wallet;
    case "lockedCapital":
      return Shield;
    case "netDelta":
      return TrendingUp;
    case "feeRunway":
      return Clock;
    case "diversification":
      return PieChart;
    case "predictionTruePnl":
      return Activity;
    case "nextResolution":
      return Clock;
    case "effectiveLeverage":
      return Gauge;
  }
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
          sub: locale === "fr" ? "Aucune exposition volatile" : "No volatile exposure",
          tone: "green",
        };
      }
      return {
        label: copy.kpi.var95.label,
        value: `-${formatUsdCompact(v.var95Usd24h)}`,
        sub:
          locale === "fr"
            ? `${v.var95PctNw.toFixed(1)}% · 1j/20`
            : `${v.var95PctNw.toFixed(1)}% · 1-in-20d`,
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
            ? `$0${copy.home.perDay}`
            : paying
              ? `-${formatUsdCompact(analytics.netDailyCarryUsd)}${copy.home.perDay}`
              : earning
                ? `+${formatUsdCompact(Math.abs(analytics.netDailyCarryUsd))}${copy.home.perDay}`
                : `$0${copy.home.perDay}`,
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
        sub: copy.home.marketAt(liq.market, formatPrice(liq.liquidationPrice)),
        tone: liq.absDistancePct < 15 ? "red" : liq.absDistancePct < 25 ? "amber" : "green",
      };
    }
    case "freeCash":
      return {
        label: copy.kpi.freeCash.label,
        value: formatUsdCompact(analytics.freeCashUsd),
        sub: copy.home.stablecoins(formatUsdCompact(analytics.stablecoinCashUsd)),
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
      if (analytics.trueNetWorthUsd < 1) {
        return {
          label: copy.kpi.netDelta.label,
          value: "—",
          sub: copy.home.noHoldings,
          tone: "ink",
        };
      }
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
        sub: copy.home.ofPortfolio(formatSignedPct(top.exposurePctOfNetWorth, 0)),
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
      if (analytics.trueNetWorthUsd < 1) {
        return {
          label: copy.kpi.diversification.label,
          value: "—",
          sub: locale === "fr" ? "Aucun actif" : "No holdings",
          tone: "ink",
        };
      }
      return {
        label: copy.kpi.diversification.label,
        value: `${analytics.diversificationScore}/100`,
        sub:
          analytics.overlappingAssets.length > 0
            ? copy.home.overlap(analytics.overlappingAssets.join(", "))
            : analytics.diversificationScore < 50
              ? locale === "fr"
                ? "Concentré"
                : "Concentrated"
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
            ? copy.home.inclExpired(formatUsdCompact(analytics.predictionExpiredLossUsd))
            : copy.home.openCount(analytics.predictionOpenCount),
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
        sub: copy.home.marginUsed(analytics.marginUtilizationPct.toFixed(0)),
        tone: analytics.effectiveLeverage > 2.5 ? "red" : "ink",
      };
  }
}

const TONE_VALUE_CLASS: Record<"green" | "red" | "amber" | "ink", string> = {
  green: "text-[var(--solary-green)]",
  red: "text-[var(--solary-red)]",
  amber: "text-[var(--solary-accent)]",
  ink: "text-[var(--solary-ink)]",
};

const TONE_ICON_CLASS: Record<"green" | "red" | "amber" | "ink", string> = {
  green: "text-[var(--solary-green)]",
  red: "text-[var(--solary-red)]",
  amber: "text-[var(--solary-accent)]",
  ink: "text-[var(--solary-ink-3)]",
};

/**
 * Revolut × Mercury × Finary Consumer FinTech Home:
 * - Authentic official token & protocol avatars (`/public/tokens/*`)
 * - Zero fake sparklines: displays real Entry->Mark, real implied odds bars, and real portfolio weights
 * - Aggregates duplicate Spot tokens across wallets and collapses expired $0 bets cleanly
 * - Sticky right column (Allocation Donut + Live Intel) eliminates bottom-scroll dead whitespace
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
  const [showExpired, setShowExpired] = useState(false);
  const [showClaimable, setShowClaimable] = useState(false);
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
  const isPositive = displayedDeltaUsd > -0.005;

  const openPredictions = useMemo(
    () => analytics.predictions.filter((pr) => pr.status === "open"),
    [analytics.predictions]
  );

  const claimablePredictions = useMemo(
    () => analytics.predictions.filter((pr) => pr.status === "claimable"),
    [analytics.predictions]
  );

  const claimableTotalUsd = useMemo(
    () => claimablePredictions.reduce((sum, pr) => sum + pr.markValueUsd, 0),
    [claimablePredictions]
  );

  const expiredPredictions = useMemo(
    () => analytics.predictions.filter((pr) => pr.status !== "open" && pr.status !== "claimable"),
    [analytics.predictions]
  );

  const expiredTotalLossUsd = useMemo(
    () => expiredPredictions.reduce((sum, pr) => sum + pr.truePnlUsd, 0),
    [expiredPredictions]
  );

  // POURQUOI: Agréger les tokens Spot identiques sur plusieurs wallets (ex: 2 wallets avec SOL)
  // évite les doublons visuels et affiche le poids réel dans le portefeuille.
  const aggregatedSpot = useMemo<AggregatedSpotRow[]>(() => {
    const map = new Map<string, AggregatedSpotRow & { wallets: Set<string> }>();
    const totalNw = Math.max(1, analytics.trueNetWorthUsd);

    for (const s of snapshot.spotAssets) {
      const key = s.mint || s.symbol.toUpperCase();
      const existing = map.get(key);
      if (existing) {
        existing.amount += s.amount;
        existing.valueUsd += s.valueUsd;
        existing.wallets.add(s.walletAddress);
        existing.walletCount = existing.wallets.size;
        existing.weightPct = (existing.valueUsd / totalNw) * 100;
      } else {
        map.set(key, {
          key,
          symbol: s.symbol,
          isStablecoin: s.isStablecoin,
          isUnpriced: s.isUnpriced === true,
          amount: s.amount,
          valueUsd: s.valueUsd,
          priceUsd: s.priceUsd,
          walletCount: 1,
          weightPct: (s.valueUsd / totalNw) * 100,
          wallets: new Set([s.walletAddress]),
        });
      }
    }

    return [...map.values()]
      .map(({ wallets: _w, ...row }) => row)
      .sort((a, b) => b.valueUsd - a.valueUsd);
  }, [snapshot.spotAssets, analytics.trueNetWorthUsd]);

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

  const topPlan = recommendations[0] ?? null;
  const closestLiq = analytics.closestLiquidation;
  const liqBufferFillPct = closestLiq
    ? Math.max(10, Math.min(100, (closestLiq.absDistancePct / 30) * 100))
    : 100;

  return (
    <div className="space-y-4">
      {/* ====================================================================
          TOP BENTO ROW: HERO BALANCE + CURVE (LEFT) | OBSIDIAN METAL CARD (RIGHT)
         ==================================================================== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Hero Wealth Card + Solar Horizon */}
        <section className="solary-bento min-w-0 p-5 sm:p-6 lg:col-span-7 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-[var(--solary-ink-2)]">
                  {copy.home.totalNetWorth}
                </span>
                {horizonReadout ? (
                  <span className="rounded-full bg-[var(--solary-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-accent)] tabular-nums">
                    {horizonReadout.assetScope} {formatSignedPct(horizonReadout.shockPct, 0)}
                    {horizonReadout.protectedMode ? ` · ${copy.home.protectedTag}` : ""}
                  </span>
                ) : (
                  <span className="rounded-full bg-[var(--solary-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--solary-ink-2)]">
                    {copy.home.walletsCount(snapshot.wallets.length)}
                  </span>
                )}
              </div>

              <div className="mt-1.5">
                <RollingNumber
                  value={displayedNetWorth}
                  formatter={formatUsdExact}
                  className="text-[34px] font-bold leading-[1.04] tracking-[-0.04em] text-[var(--solary-ink)] tabular-nums sm:text-[42px] xl:text-[50px]"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <span
                  className={`font-display inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                    isPositive
                      ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                      : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                  }`}
                >
                  <span>
                    {formatUsdExact(displayedDeltaUsd, true)} (
                    {formatSignedPct(displayedDeltaPct, 2)})
                  </span>
                </span>
                <span className="text-xs text-[var(--solary-ink-3)]">
                  {horizonReadout
                    ? horizonReadout.simulatedPriceUsd !== null
                      ? copy.home.atPrice(formatPrice(horizonReadout.simulatedPriceUsd))
                      : locale === "fr"
                        ? "scénario simulé"
                        : "simulated scenario"
                    : locale === "fr"
                      ? "net de frais"
                      : "net of fees"}
                </span>
              </div>
            </div>

            {/* Tactile Pill Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {recommendations.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenProtect(recommendations, 0)}
                  className="solary-press font-display inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-ink)] px-4 py-2 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>{locale === "fr" ? "Protéger" : "Protect"}</span>
                </button>
              )}
              {onGoToSimulate && (
                <button
                  type="button"
                  onClick={onGoToSimulate}
                  className="solary-press font-display inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-soft)] px-4 py-2 text-xs font-semibold text-[var(--solary-ink)] hover:opacity-85"
                >
                  <Activity className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
                  <span>{copy.nav.simulate}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onGoToPlaybook}
                aria-label={copy.nav.playbook}
                className="solary-press font-display inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{copy.nav.playbook}</span>
              </button>
            </div>
          </div>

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
        </section>

        {/* Right: Revolut Metal Obsidian "Risk Guard" Card */}
        <aside className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[22px] bg-[linear-gradient(155deg,#131C31_0%,#0B1120_52%,#070B14_100%)] p-5 text-white ring-1 ring-white/10 shadow-[0_18px_42px_-20px_rgba(11,17,32,0.65)] sm:p-6 lg:col-span-5 xl:col-span-4">
          <div
            className="pointer-events-none absolute -top-24 -right-24 h-60 w-60 rounded-full bg-[#3B82F6]/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10">
                  {topPlan ? (
                    <Shield className="h-4 w-4 text-[#60A5FA]" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-[#34D399]" />
                  )}
                </span>
                <span className="font-display text-xs font-semibold tracking-wide text-slate-200">
                  {locale === "fr" ? "Protection Solary" : "Solary Risk Guard"}
                </span>
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  topPlan
                    ? "bg-red-500/20 text-red-300 ring-1 ring-red-400/20"
                    : "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/20"
                }`}
              >
                {topPlan
                  ? locale === "fr"
                    ? `${recommendations.length} alerte${recommendations.length > 1 ? "s" : ""}`
                    : `${recommendations.length} alert${recommendations.length > 1 ? "s" : ""}`
                  : locale === "fr"
                    ? "Sain"
                    : "Healthy"}
              </span>
            </div>

            {/* Visual Safety Buffer Meter inside Metal Card */}
            <div className="space-y-2.5 rounded-2xl bg-white/[0.045] p-4 ring-1 ring-white/10">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  {closestLiq
                    ? locale === "fr"
                      ? `Marge ${closestLiq.market}`
                      : `${closestLiq.market} liq buffer`
                    : locale === "fr"
                      ? "Exposition 24h (VaR 95%)"
                      : "24h Risk (VaR 95%)"}
                </span>
                <span
                  className={`font-display text-lg font-bold tracking-tight tabular-nums ${
                    closestLiq && closestLiq.absDistancePct < 15
                      ? "text-red-400"
                      : "text-emerald-400"
                  }`}
                >
                  {closestLiq
                    ? formatSignedPct(closestLiq.signedDistancePct, 1)
                    : analytics.varMetrics.var95Usd24h > 0.5
                      ? `-${formatUsdCompact(analytics.varMetrics.var95Usd24h)}`
                      : "$0"}
                </span>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    closestLiq && closestLiq.absDistancePct < 15
                      ? "bg-gradient-to-r from-red-500 to-rose-400"
                      : "bg-gradient-to-r from-emerald-500 to-teal-400"
                  }`}
                  style={{ width: `${liqBufferFillPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span>
                  {closestLiq
                    ? `Liq ${formatPrice(closestLiq.liquidationPrice)}`
                    : copy.home.noLeveragedPerps}
                </span>
                <span>
                  {copy.home.var24h}{" "}
                  <strong className="font-semibold text-slate-200">
                    {formatUsdCompact(-analytics.varMetrics.var95Usd24h)}
                  </strong>
                </span>
              </div>
            </div>

            {topPlan ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[#93C5FD]">
                  {locale === "fr" ? "Action prioritaire" : "Recommended action"}
                </div>
                <h2 className="font-display text-[17px] font-bold leading-snug tracking-[-0.02em] text-white">
                  {topPlan.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  {analytics.bestVenueSwitch && topPlan.kind !== "phoenix_venue_switch"
                    ? locale === "fr"
                      ? `Économisez aussi ${formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/mois en basculant sur Phoenix.`
                      : `Also save ${formatUsdCompact(analytics.bestVenueSwitch.monthlySavingsUsd)}/mo by moving carry to Phoenix.`
                    : topPlan.plainSummary}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <h2 className="font-display text-[17px] font-bold leading-snug tracking-[-0.02em] text-white">
                  {copy.home.allGreen}
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  {locale === "fr"
                    ? "Toutes vos règles Playbook sont respectées. Simulez un choc de marché à tout moment."
                    : "All Playbook guardrails are green. Run a market shock anytime in Simulate."}
                </p>
              </div>
            )}
          </div>

          <div className="relative z-10 mt-6">
            {topPlan ? (
              <button
                type="button"
                onClick={() => onOpenProtect(recommendations, 0)}
                className="solary-press font-display flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold text-[#0B1120] shadow-sm hover:bg-slate-100"
              >
                <span>{locale === "fr" ? "Protéger le portefeuille" : "Protect portfolio"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (onGoToSimulate ? onGoToSimulate() : onGoToPlaybook())}
                className="solary-press font-display flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold text-[#0B1120] hover:bg-slate-100"
              >
                <span>{locale === "fr" ? "Lancer un stress-test" : "Run stress-test"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* ====================================================================
          UNIFIED KEY METRICS BAR (Zero broken dividers or orphan holes across 375px–1440px)
         ==================================================================== */}
      {enabledKpis.length > 0 && (
        <section className="solary-bento overflow-hidden">
          <div
            className={`grid grid-cols-2 gap-px bg-[var(--solary-divider)] ${
              enabledKpis.length <= 2
                ? "md:grid-cols-2"
                : enabledKpis.length === 3
                  ? "md:grid-cols-3"
                  : enabledKpis.length === 4
                    ? "md:grid-cols-4"
                    : enabledKpis.length === 6
                      ? "md:grid-cols-3"
                      : "md:grid-cols-5"
            }`}
          >
            {enabledKpis.map((kpiId, idx) => {
              const k = renderKpiDisplay(kpiId, analytics, locale);
              const Icon = getKpiIcon(kpiId);
              const isLast = idx === enabledKpis.length - 1;
              const spanOddMobile = isLast && enabledKpis.length % 2 === 1;
              return (
                <div
                  key={kpiId}
                  className={`group relative flex min-w-0 flex-col justify-between bg-[var(--solary-surface)] px-4 py-3.5 sm:px-5 ${
                    spanOddMobile ? "col-span-2 md:col-span-1" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-medium text-[var(--solary-ink-2)]">
                      {k.label}
                    </span>
                    {isLast ? (
                      <button
                        type="button"
                        onClick={onGoToPlaybook}
                        aria-label={copy.home.customize}
                        title={copy.home.customize}
                        className="rounded-full p-1 text-[var(--solary-ink-3)] transition-colors hover:bg-[var(--solary-soft)] hover:text-[var(--solary-accent)]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${TONE_ICON_CLASS[k.tone]}`} />
                    )}
                  </div>
                  <div
                    className={`font-display mt-1 text-[19px] font-bold tracking-[-0.03em] tabular-nums xl:text-[20px] ${TONE_VALUE_CLASS[k.tone]}`}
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
        </section>
      )}

      {/* ====================================================================
          BOTTOM BENTO SPLIT: CLEAN ACTIVE HOLDINGS (LEFT) | ALLOCATION + INTEL (RIGHT)
         ==================================================================== */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Active Holdings with Official Token Logos & Real Micro-Data */}
        <section className="solary-bento min-w-0 overflow-hidden lg:col-span-7 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--solary-divider)] px-5 py-3.5 sm:px-6">
            <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--solary-ink)]">
              {copy.home.holdings}
            </h2>

            <div className="inline-flex items-center rounded-full bg-[var(--solary-soft)] p-0.5">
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
                    className={`font-display relative rounded-full px-3 py-1 text-xs transition-colors ${
                      active
                        ? "font-semibold text-[var(--solary-ink)]"
                        : "font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="holdings-filter-tab"
                        transition={{ type: "spring", stiffness: 500, damping: 36 }}
                        className="absolute inset-0 rounded-full bg-[var(--solary-surface)] shadow-2xs"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="py-1.5">
            {/* Active Perps */}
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
                    className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-[var(--solary-ground)] sm:px-4"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <AssetAvatar symbol={p.asset} kind="perp" venue={p.venue} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold tracking-[-0.01em] text-[var(--solary-ink)]">
                            {p.market}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              isLong
                                ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                                : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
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
                    </div>

                    <div className="flex shrink-0 items-center gap-5">
                      {/* Real Entry -> Mark reference on Desktop (zero fake sparkline) */}
                      <div className="hidden text-right text-xs text-[var(--solary-ink-3)] tabular-nums sm:block">
                        <div>{formatPrice(p.markPrice)}</div>
                        <div className="text-[11px]">
                          {locale === "fr" ? "Entrée" : "Entry"} {formatPrice(p.entryPrice)}
                        </div>
                      </div>
                      <div className="min-w-[84px] text-right tabular-nums">
                        <div className="font-display text-sm font-bold text-[var(--solary-ink)]">
                          {formatUsdCompact(p.equityUsd)}
                        </div>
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

            {/* Active Open Predictions */}
            {(filter === "all" || filter === "predictions") &&
              openPredictions.map((pr) => {
                const isYes = pr.outcome === "YES";
                const pnlUp = pr.truePnlUsd >= 0;
                const probPct = Math.round(Math.max(0, Math.min(1, pr.markPrice)) * 100);
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => onOpenPredictionDetail(pr)}
                    className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-[var(--solary-ground)] sm:px-4"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <AssetAvatar
                        symbol="PRED"
                        kind="prediction"
                        question={pr.question}
                        venue={pr.venue}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-display truncate text-sm font-bold tracking-[-0.01em] text-[var(--solary-ink)]">
                          {pr.question}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--solary-ink-3)] tabular-nums">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              isYes
                                ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                                : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                            }`}
                          >
                            {pr.outcome} {probPct}%
                          </span>
                          <span>{formatShortDate(pr.resolutionDateIso)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-5">
                      {/* Real On-Chain Implied Odds Bar on Desktop */}
                      <div className="hidden w-16 flex-col items-end gap-1 sm:flex">
                        <span className="text-[11px] font-medium text-[var(--solary-ink-3)] tabular-nums">
                          {copy.home.oddsPct(probPct)}
                        </span>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--solary-soft)]">
                          <div
                            className={`h-full rounded-full ${
                              isYes
                                ? "bg-[var(--solary-green-vivid)]"
                                : "bg-[var(--solary-red-vivid)]"
                            }`}
                            style={{ width: `${Math.max(8, probPct)}%` }}
                          />
                        </div>
                      </div>
                      <div className="min-w-[84px] text-right tabular-nums">
                        <div className="font-display text-sm font-bold text-[var(--solary-ink)]">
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

            {(filter === "all" || filter === "predictions") && claimablePredictions.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowClaimable((prev) => !prev)}
                  aria-expanded={showClaimable}
                  className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left text-xs text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-ground)] sm:px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--solary-green-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-green)] tabular-nums">
                      {claimablePredictions.length}
                    </span>
                    <span className="font-medium">
                      {locale === "fr"
                        ? `ticket${claimablePredictions.length > 1 ? "s" : ""} à réclamer (inclus dans le patrimoine net)`
                        : `claimable ticket${claimablePredictions.length > 1 ? "s" : ""} (included in Net Worth)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[var(--solary-green)]">
                      {formatUsdCompact(claimableTotalUsd)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--solary-ink-3)] transition-transform ${
                        showClaimable ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {showClaimable && (
                  <div className="mt-1 space-y-0.5 pb-1">
                    {claimablePredictions.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => onOpenPredictionDetail(pr)}
                        className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--solary-ground)] sm:px-4"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <AssetAvatar
                            symbol="PRED"
                            kind="prediction"
                            question={pr.question}
                            venue={pr.venue}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-[var(--solary-ink)]">
                              {pr.question}
                            </div>
                            <span className="mt-0.5 inline-block rounded-full bg-[var(--solary-green-soft)] px-2 py-0.2 text-[10px] font-semibold text-[var(--solary-green)]">
                              {copy.home.claimable}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <div className="text-right">
                            <div className="text-xs font-semibold text-[var(--solary-ink)]">
                              {formatUsdCompact(pr.markValueUsd)}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                pr.truePnlUsd >= 0
                                  ? "text-[var(--solary-green)]"
                                  : "text-[var(--solary-red)]"
                              }`}
                            >
                              {formatUsdCompact(pr.truePnlUsd, true)}
                            </div>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Aggregated Spot & Cash (Zero duplicate wallets, real portfolio weight %) */}
            {(filter === "all" || filter === "spot") &&
              aggregatedSpot.map((s) => (
                <div
                  key={s.key}
                  className="mx-2 flex items-center justify-between gap-3 rounded-2xl px-3 py-3 sm:px-4"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <AssetAvatar symbol={s.symbol} kind="spot" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold tracking-[-0.01em] text-[var(--solary-ink)]">
                          {s.symbol}
                        </span>
                        {s.walletCount > 1 && (
                          <span className="rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-ink-3)]">
                            {copy.home.walletsCount(s.walletCount)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--solary-ink-3)] tabular-nums">
                        {s.isStablecoin ? copy.home.freeCash : copy.home.spotToken} ·{" "}
                        {s.amount.toLocaleString("en-US", { maximumFractionDigits: 3 })}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-5">
                    {/* Real Portfolio Allocation Share on Desktop (zero fake sparkline on stablecoins!) */}
                    <span className="hidden rounded-full bg-[var(--solary-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--solary-ink-2)] tabular-nums sm:inline">
                      {s.isUnpriced
                        ? "—"
                        : s.weightPct >= 0.1
                          ? `${s.weightPct.toFixed(1)}%`
                          : "<0.1%"}
                    </span>
                    <div className="min-w-[84px] text-right tabular-nums">
                      <div className="font-display text-sm font-bold text-[var(--solary-ink)]">
                        {s.isUnpriced ? "—" : formatUsdCompact(s.valueUsd)}
                      </div>
                      <div className="text-xs text-[var(--solary-ink-3)]">
                        {s.isUnpriced ? copy.home.unpriced : formatPrice(s.priceUsd)}
                      </div>
                    </div>
                    <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </div>
                </div>
              ))}

            {/* Collapsible Expired $0.00 Tickets Drawer Row (eliminates vertical wall of dead bets!) */}
            {(filter === "all" || filter === "predictions") && expiredPredictions.length > 0 && (
              <div className="mt-1 border-t border-[var(--solary-divider)] pt-1.5">
                <button
                  type="button"
                  onClick={() => setShowExpired((prev) => !prev)}
                  className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left text-xs text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-ground)] sm:px-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-ink-2)] tabular-nums">
                      {expiredPredictions.length}
                    </span>
                    <span className="font-medium">
                      {locale === "fr"
                        ? `position${expiredPredictions.length > 1 ? "s" : ""} expirée${expiredPredictions.length > 1 ? "s" : ""} (incluses dans le PnL)`
                        : `expired position${expiredPredictions.length > 1 ? "s" : ""} (included in True PnL)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[var(--solary-red)]">
                      {formatUsdCompact(expiredTotalLossUsd, true)}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--solary-ink-3)] transition-transform ${
                        showExpired ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {showExpired && (
                  <div className="mt-1 space-y-0.5 pb-1">
                    {expiredPredictions.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => onOpenPredictionDetail(pr)}
                        className="mx-2 flex w-[calc(100%-1rem)] items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left opacity-70 transition-colors hover:bg-[var(--solary-ground)] hover:opacity-100 sm:px-4"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <AssetAvatar
                            symbol="PRED"
                            kind="prediction"
                            question={pr.question}
                            venue={pr.venue}
                            muted
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-[var(--solary-ink)]">
                              {pr.question}
                            </div>
                            <span className="mt-0.5 inline-block rounded-full bg-[var(--solary-red-soft)] px-2 py-0.2 text-[10px] font-semibold text-[var(--solary-red)]">
                              {copy.home.expired} · $0
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <div className="text-right">
                            <div className="text-xs font-semibold text-[var(--solary-ink-2)]">
                              $0.00
                            </div>
                            <div className="text-[11px] font-medium text-[var(--solary-red)]">
                              {formatUsdCompact(pr.truePnlUsd, true)}
                            </div>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {analytics.perps.length === 0 &&
              analytics.predictions.length === 0 &&
              aggregatedSpot.length === 0 && (
                <div className="px-6 py-12 text-center text-xs text-[var(--solary-ink-3)]">
                  {copy.home.noPositions}
                </div>
              )}
          </div>
        </section>

        {/* Right: Allocation Donut Card + Live Market Intel Card (natural flow prevents short-viewport sticky crop) */}
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-5 lg:grid-cols-1 xl:col-span-4">
          <section className="solary-bento p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--solary-ink)]">
                {locale === "fr" ? "Répartition" : "Allocation"}
              </h2>
              <span className="font-display text-xs font-semibold text-[var(--solary-ink-3)] tabular-nums">
                {formatUsdCompact(analytics.trueNetWorthUsd)}
              </span>
            </div>
            <AllocationDonut
              spotUsd={analytics.spotTotalUsd}
              perpUsd={analytics.perpEquityUsd}
              predictionUsd={analytics.predictionMarkValueUsd}
              locale={locale}
            />
          </section>

          <section className="solary-bento overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--solary-divider)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--solary-accent)]" />
                <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--solary-ink)]">
                  {copy.home.intelPreviewTitle}
                </h2>
              </div>
              {onGoToIntel && (
                <button
                  type="button"
                  onClick={onGoToIntel}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--solary-accent)] hover:opacity-80"
                >
                  <span>{copy.home.openFullFeed}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {intelLoading && intelPreview.length === 0 ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-[var(--solary-soft)]" />
                ))}
              </div>
            ) : intelPreview.length === 0 ? (
              <p className="px-5 py-6 text-xs text-[var(--solary-ink-3)]">
                {copy.home.intelPreviewEmpty}
              </p>
            ) : (
              <div className="py-1.5">
                {intelPreview.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onGoToIntel?.()}
                    className="mx-2 flex w-[calc(100%-1rem)] items-start justify-between gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-[var(--solary-ground)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-[13px] font-medium leading-snug text-[var(--solary-ink)]">
                        {item.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-[var(--solary-ink-3)]">
                          {item.source}
                        </span>
                        {item.metricBadge && (
                          <span className="rounded-full bg-[var(--solary-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-accent)] tabular-nums">
                            {item.metricBadge}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--solary-ink-3)]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
