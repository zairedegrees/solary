"use client";

import { AlertTriangle, Calendar, RotateCcw, Shield } from "lucide-react";
import { useMemo, useState } from "react";

import { VarDistributionChart } from "@/components/charts/VarDistributionChart";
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

/**
 * Interactive Stress-Test & Resolution Calendar view:
 * - Price shock sliders showing BOTH % and exact simulated USD prices
 * - Flat-market carry bleed time horizon slider (+0d to +30d)
 * - Tactile YES / NO / Mark switches for every open prediction market (placed first for 0-perp wallets!)
 * - Live Before/After comparison toggle with Solary's top hedge overlay
 * - Chronological Resolution Calendar showing Stake, Payout, and Max Net Profit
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
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--solary-ink-2)]">
          {copy.simulate.binaryOutcomesTitle} ({openPredictions.length})
        </span>
        <span className="text-[11px] text-[var(--solary-ink-3)]">
          {locale === "fr" ? "OUI ou NON" : "Tap YES or NO"}
        </span>
      </div>

      <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-border)]">
        {openPredictions.slice(0, 6).map((pr) => {
          const current = predOverrides[pr.id] ?? "mark";
          return (
            <div
              key={pr.id}
              className="flex items-center justify-between gap-3 px-3.5 py-3 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--solary-ink)]">{pr.question}</div>
                <div className="text-[11px] text-[var(--solary-ink-3)] tabular-nums">
                  Holding {pr.outcome} · {formatUsdCompact(pr.markValueUsd)} ·{" "}
                  {formatShortDate(pr.resolutionDateIso)}
                </div>
              </div>
              <div className="inline-flex shrink-0 rounded-lg bg-[var(--solary-soft)] p-0.5 text-[11px] font-semibold">
                {(["mark", "YES", "NO"] as const).map((opt) => {
                  const active = current === opt;
                  const activeStyle =
                    opt === "YES"
                      ? "bg-[var(--solary-green)] text-white"
                      : opt === "NO"
                        ? "bg-[var(--solary-red)] text-white"
                        : "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]";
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
                      className={`rounded-md px-2 py-1 transition-colors ${
                        active ? activeStyle : "text-[var(--solary-ink-2)]"
                      }`}
                    >
                      {opt === "mark" ? "Live" : opt}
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

  const SHOCK_PRESETS = [-30, -15, 0, 15, 30] as const;

  const priceSlidersBlock = trackedAssets.length > 0 && (
    <div className="space-y-4">
      <div className="text-xs font-bold uppercase tracking-wider text-[var(--solary-ink-2)]">
        {copy.simulate.priceShocksTitle}
      </div>
      {trackedAssets.map(([asset, markPrice]) => {
        const val = shocks[asset] ?? 0;
        const simPrice = markPrice * (1 + val / 100);
        return (
          <div
            key={asset}
            className="space-y-2.5 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)]/60 p-3.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--solary-ink)]">
                {locale === "fr" ? `Choc ${asset}` : `If ${asset} moves`}
              </span>
              <span
                className={`font-mono-num font-bold ${
                  val > 0
                    ? "text-[var(--solary-green)]"
                    : val < 0
                      ? "text-[var(--solary-red)]"
                      : "text-[var(--solary-ink-2)]"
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
              aria-label={`${asset} price shock`}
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
                    className={`solary-press font-mono-num rounded-lg py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                        : "bg-[var(--solary-surface)] text-[var(--solary-ink-2)] border border-[var(--solary-divider)] hover:text-[var(--solary-ink)]"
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
        <div className="space-y-2 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)]/60 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--solary-ink)]">
              {copy.simulate.timeDecayTitle}
            </span>
            <span className="font-mono-num font-bold text-[var(--solary-amber)]">
              +{daysForward} {copy.simulate.flatMarket}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={daysForward}
            aria-label="Flat-market days forward"
            onChange={(e) => setDaysForward(Number(e.target.value))}
            className="solary-slider"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Left: Projected Outcome + Controls */}
      <div className="space-y-5 lg:col-span-7">
        {/* Projected Hero */}
        <section className="solary-hero-card space-y-4 rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--solary-ink-2)]">
              {copy.simulate.projectedNetWorth}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="solary-press flex items-center gap-1 rounded-full bg-[var(--solary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{copy.simulate.reset}</span>
            </button>
          </div>

          <div>
            <div className="font-mono-num text-[38px] font-bold leading-none tracking-[-0.04em] sm:text-[42px]">
              {formatUsdExact(activeResult.projectedNetWorthUsd)}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span
                className={`font-mono-num inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isUp
                    ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                    : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                }`}
              >
                {isUp ? "▲" : "▼"} {formatUsdExact(activeResult.deltaUsd, true)} (
                {formatSignedPct(activeResult.deltaPct, 1)})
              </span>
              <span className="text-xs text-[var(--solary-ink-3)]">
                vs {copy.simulate.baseline.toLowerCase()}
              </span>
            </div>
          </div>

          {/* Visual 24h Value at Risk (VaR 95% + CVaR) distribution curve */}
          <VarDistributionChart varMetrics={analytics.varMetrics} locale={locale} />

          {activeResult.liquidatedMarkets.length > 0 ? (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--solary-red)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Liquidation triggered on: {activeResult.liquidatedMarkets.join(", ")}</span>
            </div>
          ) : hasPerps ? (
            <div className="text-xs font-medium text-[var(--solary-green)]">
              No perp liquidations triggered in this scenario.
            </div>
          ) : null}

          {primaryOverlayPlan && (
            <div className="flex items-center justify-between gap-3 border-t border-[var(--solary-divider)] pt-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--solary-ink)]">
                  Compare with: {primaryOverlayPlan.title}
                </div>
                <div
                  className={`text-xs tabular-nums ${
                    hedgeDeltaSaved > 0
                      ? "font-medium text-[var(--solary-green)]"
                      : hedgeDeltaSaved < 0
                        ? "text-[var(--solary-ink-2)]"
                        : "text-[var(--solary-ink-3)]"
                  }`}
                >
                  Scenario impact: {formatUsdExact(hedgeDeltaSaved, true)}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compareWithHedge}
                aria-label="Compare with protection"
                onClick={() => setCompareWithHedge((v) => !v)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  compareWithHedge ? "bg-[var(--solary-green)]" : "bg-[var(--solary-border)]"
                }`}
              >
                <span
                  className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform ${
                    compareWithHedge ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}
        </section>

        {/* Scenario Controls (Prediction-first when 0 perps!) */}
        <section className="solary-card space-y-5 rounded-3xl p-5">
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
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90"
            >
              <Shield className="h-4 w-4 text-[#F59E0B]" />
              <span>{copy.simulate.protectFromShock}</span>
            </button>
          )}
        </section>
      </div>

      {/* Right: Per-Position Perp Stress Breakdown + Resolution Calendar */}
      <div className="space-y-5 lg:col-span-5">
        {activeResult.perpOutcomes.length > 0 && (
          <section className="solary-card rounded-3xl p-5">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--solary-ink-2)]">
              {locale === "fr" ? "Résultats Perps Simulés" : "Simulated Perp Outcomes"}
            </h2>
            <div className="font-mono-num divide-y divide-[var(--solary-divider)] text-xs">
              {activeResult.perpOutcomes.map((o) => (
                <div
                  key={o.positionId}
                  className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="font-sans font-bold text-[var(--solary-ink)]">{o.market}</div>
                    <div className="text-[11px] text-[var(--solary-ink-3)]">
                      Mark {formatPrice(o.simulatedMarkPrice)} · Liq{" "}
                      {formatPrice(o.simulatedLiqPrice)}
                    </div>
                  </div>
                  <div className="text-right">
                    {o.liquidated ? (
                      <span className="rounded-full bg-[var(--solary-red-soft)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--solary-red)]">
                        LIQUIDATED
                      </span>
                    ) : (
                      <span className="font-bold text-[var(--solary-ink)]">
                        {formatUsdCompact(o.simulatedEquityUsd)} eq.
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Resolution Calendar */}
        <section className="solary-card rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--solary-ink-2)]">
              <Calendar className="h-3.5 w-3.5" />
              <span>{copy.simulate.resolutionCalendarTitle}</span>
            </h2>
            <span className="font-mono-num rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--solary-ink-2)]">
              {openPredictions.length} {locale === "fr" ? "à venir" : "upcoming"}
            </span>
          </div>

          {openPredictions.length === 0 ? (
            <p className="text-xs text-[var(--solary-ink-3)]">
              No upcoming prediction market resolutions on this wallet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--solary-divider)] text-xs">
              {openPredictions.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--solary-ink)]">
                      {pr.question}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-[var(--solary-ink-3)]">
                      {formatShortDate(pr.resolutionDateIso)} · {pr.outcome} · Stake{" "}
                      {formatUsdCompact(pr.costBasisUsd)}
                    </div>
                  </div>
                  <div className="font-mono-num shrink-0 text-right">
                    <div className="font-bold text-[var(--solary-green)]">
                      {formatUsdCompact(pr.maxNetProfitUsd, true)} net
                    </div>
                    <div className="text-[11px] text-[var(--solary-ink-3)]">
                      {Math.round(pr.markPrice * 100)}% implied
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
