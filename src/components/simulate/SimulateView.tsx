"use client";

import { AlertTriangle, Calendar, RotateCcw, Shield } from "lucide-react";
import { useMemo, useState } from "react";

import { RollingNumber } from "@/components/charts/RollingNumber";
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

const SHOCK_PRESETS = [-30, -15, 0, 15, 30] as const;

/**
 * Swiss Instrument Deep Stress-Test & Resolution Calendar view.
 * Full-bleed 1px grid split:
 * - Left (7 cols): Projected Rolling Net Worth, 24h VaR 95% Distribution, Braun price sliders + presets & binary YES/NO switches
 * - Right (5 cols): Per-position simulated perp liquidations & chronological Resolution Calendar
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
        <span className="font-tech-label text-[var(--solary-ink-2)]">
          {copy.simulate.binaryOutcomesTitle} [{openPredictions.length}]
        </span>
        <span className="font-mono-num text-[10px] text-[var(--solary-ink-3)] uppercase">
          {locale === "fr" ? "FORCER OUI / NON" : "FORCE YES / NO"}
        </span>
      </div>

      <div className="divide-y divide-[var(--solary-divider)] border border-[var(--solary-border)] bg-[var(--solary-ground)]/40">
        {openPredictions.slice(0, 6).map((pr) => {
          const current = predOverrides[pr.id] ?? "mark";
          return (
            <div
              key={pr.id}
              className="flex items-center justify-between gap-3 px-3.5 py-3 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold text-[var(--solary-ink)]">{pr.question}</div>
                <div className="font-mono-num text-[10px] text-[var(--solary-ink-3)]">
                  {pr.outcome} · {formatUsdCompact(pr.markValueUsd)} ·{" "}
                  {formatShortDate(pr.resolutionDateIso)}
                </div>
              </div>
              <div className="inline-flex shrink-0 border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[10px] font-bold">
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
                      className={`font-mono-num border-r border-[var(--solary-border)] px-2 py-1 last:border-r-0 transition-colors ${
                        active ? activeStyle : "text-[var(--solary-ink-2)]"
                      }`}
                    >
                      {opt === "mark" ? "LIVE" : opt}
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
    <div className="space-y-4">
      <div className="font-tech-label text-[var(--solary-ink-2)]">
        {copy.simulate.priceShocksTitle}
      </div>
      {trackedAssets.map(([asset, markPrice]) => {
        const val = shocks[asset] ?? 0;
        const simPrice = markPrice * (1 + val / 100);
        return (
          <div
            key={asset}
            className="space-y-3 border border-[var(--solary-border)] bg-[var(--solary-ground)]/50 p-4"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold tracking-tight">
                {locale === "fr" ? `CHOC ${asset}` : `${asset} SHOCK`}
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
            <div className="grid grid-cols-5 border border-[var(--solary-border)] bg-[var(--solary-surface)]">
              {SHOCK_PRESETS.map((preset) => {
                const active = val === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setShocks((prev) => ({ ...prev, [asset]: preset }))}
                    className={`solary-press font-mono-num border-r border-[var(--solary-border)] py-1.5 text-[10px] font-bold last:border-r-0 ${
                      active
                        ? "bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                        : "text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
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
        <div className="space-y-2.5 border border-[var(--solary-border)] bg-[var(--solary-ground)]/50 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold">{copy.simulate.timeDecayTitle}</span>
            <span className="font-mono-num font-bold text-[var(--solary-accent)]">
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
    <div className="grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Projected Outcome + Controls */}
      <div className="divide-y divide-[var(--solary-border)] bg-[var(--solary-surface-elevated)] lg:col-span-7 lg:border-r lg:border-[var(--solary-border)]">
        {/* Projected Hero Readout */}
        <section className="space-y-4 px-5 py-6 sm:px-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                01
              </span>
              <span className="font-tech-label text-[var(--solary-ink-2)]">
                {copy.simulate.projectedNetWorth}
              </span>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="solary-press font-mono-num flex items-center gap-1 border border-[var(--solary-border)] bg-[var(--solary-ground)] px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] text-[var(--solary-ink-2)] uppercase hover:text-[var(--solary-ink)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{copy.simulate.reset}</span>
            </button>
          </div>

          <div>
            <RollingNumber
              value={activeResult.projectedNetWorthUsd}
              formatter={formatUsdExact}
              className="text-[42px] font-bold leading-none tracking-[-0.045em] tabular-nums sm:text-[54px]"
            />
            <div className="font-mono-num mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-bold ${
                  isUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                }`}
              >
                {isUp ? "▲" : "▼"} {formatUsdExact(activeResult.deltaUsd, true)} (
                {formatSignedPct(activeResult.deltaPct, 1)})
              </span>
              <span className="text-[11px] text-[var(--solary-ink-3)] uppercase">
                vs {copy.simulate.baseline}
              </span>
            </div>
          </div>

          <VarDistributionChart varMetrics={analytics.varMetrics} locale={locale} />

          {activeResult.liquidatedMarkets.length > 0 ? (
            <div className="flex items-center gap-2 border-l-4 border-[var(--solary-red)] bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-bold text-[var(--solary-red)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>LIQUIDATION TRIGGERED: {activeResult.liquidatedMarkets.join(", ")}</span>
            </div>
          ) : hasPerps ? (
            <div className="font-mono-num text-[11px] font-semibold text-[var(--solary-green)] uppercase">
              ● {copy.simulate.allPerpsSafe}
            </div>
          ) : null}

          {primaryOverlayPlan && (
            <div className="flex items-center justify-between gap-3 border-t border-[var(--solary-divider)] pt-4">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--solary-ink)]">
                  Compare: {primaryOverlayPlan.title}
                </div>
                <div
                  className={`font-mono-num text-xs ${
                    hedgeDeltaSaved > 0
                      ? "font-bold text-[var(--solary-green)]"
                      : "text-[var(--solary-ink-2)]"
                  }`}
                >
                  Scenario delta: {formatUsdExact(hedgeDeltaSaved, true)}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compareWithHedge}
                aria-label="Compare with protection"
                onClick={() => setCompareWithHedge((v) => !v)}
                className={`solary-press font-mono-num flex shrink-0 items-center gap-2 border px-3 py-1.5 text-[10px] font-bold tracking-[0.08em] uppercase ${
                  compareWithHedge
                    ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                    : "border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    compareWithHedge ? "bg-white" : "bg-[var(--solary-ink-3)]"
                  }`}
                />
                <span>{compareWithHedge ? "ON" : "OFF"}</span>
              </button>
            </div>
          )}
        </section>

        {/* Scenario Controls */}
        <section className="space-y-5 bg-[var(--solary-surface)] px-5 py-6 sm:px-7">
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
              className="solary-press font-mono-num flex w-full items-center justify-center gap-2 bg-[var(--solary-accent)] py-3.5 text-xs font-bold tracking-[0.1em] text-[var(--solary-on-accent)] uppercase hover:opacity-90"
            >
              <Shield className="h-4 w-4" />
              <span>{copy.simulate.protectFromShock}</span>
            </button>
          )}
        </section>
      </div>

      {/* Right: Simulated Perp Outcomes + Chronological Resolution Calendar */}
      <div className="divide-y divide-[var(--solary-border)] border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-5 lg:border-t-0">
        {activeResult.perpOutcomes.length > 0 && (
          <section>
            <div className="flex items-center gap-2 border-b border-[var(--solary-border)] px-5 py-3">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                02
              </span>
              <h2 className="font-tech-label text-[var(--solary-ink)]">
                {locale === "fr" ? "Résultats Perps Simulés" : "Simulated Perp Outcomes"}
              </h2>
            </div>
            <div className="font-mono-num divide-y divide-[var(--solary-divider)] text-xs">
              {activeResult.perpOutcomes.map((o) => (
                <div key={o.positionId} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <div className="font-sans text-sm font-bold text-[var(--solary-ink)]">
                      {o.market}
                    </div>
                    <div className="text-[11px] text-[var(--solary-ink-3)]">
                      MARK {formatPrice(o.simulatedMarkPrice)} · LIQ{" "}
                      {formatPrice(o.simulatedLiqPrice)}
                    </div>
                  </div>
                  <div className="text-right">
                    {o.liquidated ? (
                      <span className="bg-[var(--solary-red)] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                        LIQUIDATED
                      </span>
                    ) : (
                      <span className="font-bold text-[var(--solary-ink)]">
                        {formatUsdCompact(o.simulatedEquityUsd)} EQ
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3">
            <h2 className="font-tech-label flex items-center gap-1.5 text-[var(--solary-ink)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
              <span>{copy.simulate.resolutionCalendarTitle}</span>
            </h2>
            <span className="font-mono-num text-[10px] font-bold text-[var(--solary-ink-3)] uppercase">
              [{openPredictions.length}]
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
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--solary-ink)]">
                      {pr.question}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[10px] text-[var(--solary-ink-3)] uppercase">
                      {formatShortDate(pr.resolutionDateIso)} · {pr.outcome} · STAKE{" "}
                      {formatUsdCompact(pr.costBasisUsd)}
                    </div>
                  </div>
                  <div className="font-mono-num shrink-0 text-right">
                    <div className="font-bold text-[var(--solary-green)]">
                      {formatUsdCompact(pr.maxNetProfitUsd, true)} NET
                    </div>
                    <div className="text-[10px] text-[var(--solary-ink-3)]">
                      {Math.round(pr.markPrice * 100)}% IMPLIED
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
