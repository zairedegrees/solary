"use client";

import { AlertTriangle, Calendar, CheckCircle2, RotateCcw, Shield } from "lucide-react";
import { useMemo, useState } from "react";

import { RollingNumber } from "@/components/charts/RollingNumber";
import { VarDistributionChart } from "@/components/charts/VarDistributionChart";
import { AssetAvatar } from "@/components/ui/AssetAvatar";
import {
  formatPrice,
  formatShortDate,
  formatSignedPct,
  formatUsdCompact,
  formatUsdExact,
} from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";
import {
  runStressTest,
  type DetailedHedgePlan,
  type PortfolioAnalytics,
  type PredictionOutcomeOverride,
} from "@/lib/quant";
import type { PortfolioSnapshot } from "@/types/portfolio";

interface SimulateViewProps {
  snapshot: PortfolioSnapshot;
  analytics: PortfolioAnalytics;
  recommendations: DetailedHedgePlan[];
  locale?: AppLocale;
  onOpenProtect: (plans: DetailedHedgePlan[], initialIndex?: number) => void;
}

const SHOCK_PRESETS = [-30, -15, 0, 15, 30] as const;

/**
 * Neo-Bank FinTech Stress-Test & Resolution Calendar view:
 * Breathable 2-column Bento layout with live RollingNumber projection, Recharts VaR 95% card,
 * tactile rounded shock sliders, binary YES/NO pills, and AssetAvatar outcomes.
 */
export function SimulateView({
  snapshot,
  analytics,
  recommendations,
  locale = "en",
  onOpenProtect,
}: SimulateViewProps) {
  const copy = getCopy(locale);

  const trackedAssets = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of analytics.perps) {
      if (p.markPrice > 0) map.set(p.asset, p.markPrice);
    }
    for (const s of snapshot.spotAssets) {
      if (!s.isStablecoin && s.priceUsd > 0) {
        const key =
          s.symbol.toUpperCase() === "JITOSOL" || s.symbol.toUpperCase() === "MSOL"
            ? "SOL"
            : s.symbol.toUpperCase();
        if (!map.has(key)) map.set(key, s.priceUsd);
      }
    }
    return [...map.entries()].slice(0, 3);
  }, [analytics.perps, snapshot.spotAssets]);

  const openPredictions = useMemo(
    () =>
      analytics.predictions
        .filter((p) => p.status === "open")
        .sort((a, b) => (a.daysUntilResolution ?? 999) - (b.daysUntilResolution ?? 999)),
    [analytics.predictions]
  );

  const primaryAsset = trackedAssets[0]?.[0] ?? "SOL";
  const hasPerps = analytics.perps.length > 0;

  const [shocks, setShocks] = useState<Record<string, number>>(() =>
    hasPerps ? { [primaryAsset]: -15 } : {}
  );
  const [predOverrides, setPredOverrides] = useState<Record<string, PredictionOutcomeOverride>>({});
  const [daysForward, setDaysForward] = useState(0);
  const [compareWithHedge, setCompareWithHedge] = useState(false);

  const primaryOverlayPlan = useMemo(
    () => recommendations.find((r) => Boolean(r.stressOverlay)) ?? null,
    [recommendations]
  );

  const baseResult = useMemo(
    () =>
      runStressTest(snapshot, analytics, {
        priceShocksPct: shocks,
        predictionOverrides: predOverrides,
        daysForward,
      }),
    [snapshot, analytics, shocks, predOverrides, daysForward]
  );

  const hedgedResult = useMemo(() => {
    if (!primaryOverlayPlan?.stressOverlay) return baseResult;
    return runStressTest(snapshot, analytics, {
      priceShocksPct: shocks,
      predictionOverrides: predOverrides,
      daysForward,
      hedgeOverlay: primaryOverlayPlan.stressOverlay,
    });
  }, [snapshot, analytics, shocks, predOverrides, daysForward, primaryOverlayPlan, baseResult]);

  const activeResult = compareWithHedge && primaryOverlayPlan ? hedgedResult : baseResult;
  const isUp = activeResult.deltaUsd >= 0;
  const hedgeDeltaSaved = hedgedResult.projectedNetWorthUsd - baseResult.projectedNetWorthUsd;

  const handleReset = () => {
    setShocks({});
    setPredOverrides({});
    setDaysForward(0);
    setCompareWithHedge(false);
  };

  const binaryTogglesBlock = openPredictions.length > 0 && (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--solary-ink)]">
          {copy.simulate.binaryOutcomesTitle}
        </span>
        <span className="text-xs text-[var(--solary-ink-3)]">
          {locale === "fr" ? "Forcer YES / NO" : "Force YES / NO"}
        </span>
      </div>

      <div className="divide-y divide-[var(--solary-divider)] overflow-hidden rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/50">
        {openPredictions.slice(0, 6).map((pr) => {
          const current = predOverrides[pr.id] ?? "mark";
          return (
            <div key={pr.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--solary-ink)]">{pr.question}</div>
                <div className="mt-0.5 text-[11px] text-[var(--solary-ink-3)] tabular-nums">
                  {pr.outcome} · {formatUsdCompact(pr.markValueUsd)} ·{" "}
                  {formatShortDate(pr.resolutionDateIso)}
                </div>
              </div>
              <div className="inline-flex shrink-0 items-center rounded-full bg-[var(--solary-soft)] p-0.5 text-[11px] font-semibold">
                {(["mark", "YES", "NO"] as const).map((opt) => {
                  const active = current === opt;
                  const activeStyle =
                    opt === "YES"
                      ? "bg-[var(--solary-green)] text-white shadow-2xs"
                      : opt === "NO"
                        ? "bg-[var(--solary-red)] text-white shadow-2xs"
                        : "bg-[var(--solary-surface)] text-[var(--solary-ink)] shadow-2xs";
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setPredOverrides((prev) => ({
                          ...prev,
                          [pr.id]: opt,
                        }))
                      }
                      className={`rounded-full px-2.5 py-1 transition-all ${
                        active ? activeStyle : "text-[var(--solary-ink-2)]"
                      }`}
                    >
                      {opt === "mark" ? copy.simulate.liveOption : opt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const priceSlidersBlock = trackedAssets.length > 0 && (
    <div className="space-y-3.5">
      <div className="text-sm font-semibold text-[var(--solary-ink)]">
        {copy.simulate.priceShocksTitle}
      </div>
      {trackedAssets.map(([asset, markPrice]) => {
        const val = shocks[asset] ?? 0;
        const simPrice = markPrice * (1 + val / 100);
        return (
          <div
            key={asset}
            className="space-y-3.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/60 p-4"
          >
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <AssetAvatar symbol={asset} size="sm" />
                <span className="text-sm font-semibold text-[var(--solary-ink)]">{asset}</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                  val > 0
                    ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                    : val < 0
                      ? "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                      : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                }`}
              >
                {formatSignedPct(val, 0)} ({formatPrice(simPrice)})
              </span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={1}
              value={val}
              aria-label={copy.simulate.priceShockAria(asset)}
              onChange={(e) => setShocks((prev) => ({ ...prev, [asset]: Number(e.target.value) }))}
              className="solary-slider"
            />
            <div className="grid grid-cols-5 gap-1.5">
              {SHOCK_PRESETS.map((preset) => {
                const active = val === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setShocks((prev) => ({ ...prev, [asset]: preset }))}
                    className={`solary-press rounded-full py-1.5 text-xs font-semibold tabular-nums transition-all ${
                      active
                        ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                        : "bg-[var(--solary-surface)] text-[var(--solary-ink-2)] ring-1 ring-[var(--solary-border)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {preset > 0 ? `+${preset}%` : `${preset}%`}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {hasPerps && (
        <div className="space-y-2.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/60 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--solary-ink)]">
              {copy.simulate.timeDecayTitle}
            </span>
            <span className="rounded-full bg-[var(--solary-accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--solary-accent)] tabular-nums">
              +{daysForward} {copy.simulate.flatMarket}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={daysForward}
            aria-label={copy.simulate.daysForwardAria}
            onChange={(e) => setDaysForward(Number(e.target.value))}
            className="solary-slider"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left (7 cols): Projected Balance + Recharts VaR + Scenario Controls */}
      <div className="space-y-5 lg:col-span-7">
        <section className="solary-bento space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--solary-ink-2)]">
              {copy.simulate.projectedNetWorth}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="solary-press inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{copy.simulate.reset}</span>
            </button>
          </div>

          <div>
            <RollingNumber
              value={activeResult.projectedNetWorthUsd}
              formatter={formatUsdExact}
              className="text-[40px] font-bold leading-none tracking-[-0.035em] tabular-nums sm:text-[50px]"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 font-semibold tabular-nums ${
                  isUp
                    ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                    : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                }`}
              >
                {formatUsdExact(activeResult.deltaUsd, true)} (
                {formatSignedPct(activeResult.deltaPct, 1)})
              </span>
              <span className="text-[var(--solary-ink-3)]">vs {copy.simulate.baseline}</span>
            </div>
          </div>

          <VarDistributionChart varMetrics={analytics.varMetrics} locale={locale} />

          {activeResult.liquidatedMarkets.length > 0 ? (
            <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--solary-red-soft)] px-4 py-3 text-xs font-semibold text-[var(--solary-red)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {copy.simulate.liquidationTriggered(activeResult.liquidatedMarkets.join(", "))}
              </span>
            </div>
          ) : hasPerps ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-green-soft)] px-3 py-1 text-xs font-semibold text-[var(--solary-green)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{copy.simulate.allPerpsSafe}</span>
            </div>
          ) : null}

          {primaryOverlayPlan && (
            <div className="flex items-center justify-between gap-3 border-t border-[var(--solary-divider)] pt-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--solary-ink)]">
                  {copy.simulate.compare(primaryOverlayPlan.title)}
                </div>
                <div
                  className={`mt-0.5 text-xs tabular-nums ${
                    hedgeDeltaSaved > 0
                      ? "font-semibold text-[var(--solary-green)]"
                      : "text-[var(--solary-ink-3)]"
                  }`}
                >
                  {copy.simulate.scenarioDelta(formatUsdExact(hedgeDeltaSaved, true))}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compareWithHedge}
                aria-label={copy.simulate.compareAria}
                onClick={() => setCompareWithHedge((v) => !v)}
                className={`solary-press relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  compareWithHedge ? "bg-[var(--solary-accent)]" : "bg-[var(--solary-soft)]"
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full bg-white shadow-xs transition-transform ${
                    compareWithHedge ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}
        </section>

        {/* Scenario Controls Card */}
        <section className="solary-bento space-y-5 p-5 sm:p-6">
          {!hasPerps ? (
            <>
              {binaryTogglesBlock}
              {priceSlidersBlock}
            </>
          ) : (
            <>
              {priceSlidersBlock}
              {binaryTogglesBlock}
            </>
          )}

          {recommendations.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenProtect(recommendations, 0)}
              className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-accent)] py-3.5 text-xs font-semibold text-white shadow-xs hover:opacity-90"
            >
              <Shield className="h-4 w-4" />
              <span>{copy.simulate.protectFromShock}</span>
            </button>
          )}
        </section>
      </div>

      {/* Right (5 cols): Simulated Perp Outcomes + Resolution Calendar */}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
        {activeResult.perpOutcomes.length > 0 && (
          <section className="solary-bento overflow-hidden">
            <div className="border-b border-[var(--solary-divider)] px-5 py-4">
              <h2 className="text-[15px] font-bold tracking-tight text-[var(--solary-ink)]">
                {locale === "fr" ? "Résultats Perps simulés" : "Simulated Perp Outcomes"}
              </h2>
            </div>
            <div className="divide-y divide-[var(--solary-divider)] text-xs">
              {activeResult.perpOutcomes.map((o) => (
                <div
                  key={o.positionId}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <AssetAvatar symbol={o.market} kind="perp" size="sm" />
                    <div>
                      <div className="text-sm font-semibold text-[var(--solary-ink)]">
                        {o.market}
                      </div>
                      <div className="text-[11px] text-[var(--solary-ink-3)] tabular-nums">
                        {copy.home.markLabel} {formatPrice(o.simulatedMarkPrice)} · Liq{" "}
                        {formatPrice(o.simulatedLiqPrice)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    {o.liquidated ? (
                      <span className="rounded-full bg-[var(--solary-red)] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        {copy.simulate.liquidated}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-[var(--solary-ink)]">
                        {formatUsdCompact(o.simulatedEquityUsd)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="solary-bento overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-[var(--solary-ink)]">
              <Calendar className="h-4 w-4 text-[var(--solary-accent)]" />
              <span>{copy.simulate.resolutionCalendarTitle}</span>
            </h2>
            <span className="rounded-full bg-[var(--solary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--solary-ink-2)] tabular-nums">
              {openPredictions.length}
            </span>
          </div>

          {openPredictions.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[var(--solary-ink-3)]">
              {copy.simulate.noDatedResolutions}
            </p>
          ) : (
            <div className="divide-y divide-[var(--solary-divider)] text-xs">
              {openPredictions.map((pr) => (
                <div key={pr.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <AssetAvatar
                      symbol="PRED"
                      kind="prediction"
                      question={pr.question}
                      venue={pr.venue}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--solary-ink)]">
                        {pr.question}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--solary-ink-3)] tabular-nums">
                        {formatShortDate(pr.resolutionDateIso)} · {pr.outcome} ·{" "}
                        {copy.simulate.stake} {formatUsdCompact(pr.costBasisUsd)}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="font-semibold text-[var(--solary-green)]">
                      {formatUsdCompact(pr.maxNetProfitUsd, true)}
                    </div>
                    <div className="text-[11px] text-[var(--solary-ink-3)]">
                      {copy.home.oddsPct(Math.round(pr.markPrice * 100))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
