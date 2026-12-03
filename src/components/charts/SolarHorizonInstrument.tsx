"use client";

import { useMemo, useRef, useState } from "react";

import { formatPrice, formatSignedPct, formatUsdCompact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
import { runStressTest, type DetailedHedgePlan, type PortfolioAnalytics } from "@/lib/quant";
import type { PortfolioSnapshot } from "@/types/portfolio";

export interface HorizonReadout {
  shockPct: number;
  assetScope: string;
  simulatedPriceUsd: number | null;
  projectedNetWorthUsd: number;
  deltaUsd: number;
  deltaPct: number;
  liquidatedMarkets: string[];
  protectedMode: boolean;
  savedByHedgeUsd: number;
}

interface SolarHorizonInstrumentProps {
  snapshot: PortfolioSnapshot;
  analytics: PortfolioAnalytics;
  recommendations: DetailedHedgePlan[];
  locale?: AppLocale;
  onReadoutChange?: (readout: HorizonReadout | null) => void;
  onEngageProtection?: () => void;
}

interface HorizonPoint {
  shockPct: number;
  baseNw: number;
  baseDeltaUsd: number;
  baseDeltaPct: number;
  baseLiqs: string[];
  protNw: number;
  protDeltaUsd: number;
  protDeltaPct: number;
  protLiqs: string[];
}

const MIN_SHOCK = -30;
const MAX_SHOCK = 30;
const AXIS_LABELS = [-30, -15, 0, 15, 30] as const;

/**
 * Distilled SOLAR HORIZON — Human-readable interactive risk curve.
 * Answers one simple question in 2 seconds: "What happens to my portfolio if price drops or rises?"
 * Drag or tap anywhere from -30% to +30%, toggle "With protection" to see liquidation cliffs vanish.
 */
export function SolarHorizonInstrument({
  snapshot,
  analytics,
  recommendations,
  locale = "en",
  onReadoutChange,
  onEngageProtection,
}: SolarHorizonInstrumentProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const scopeOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of analytics.perps) {
      if (p.markPrice > 0) map.set(p.asset, p.markPrice);
    }
    for (const s of snapshot.spotAssets) {
      if (!s.isStablecoin && s.priceUsd > 0) {
        const sym =
          s.symbol.toUpperCase() === "JITOSOL" || s.symbol.toUpperCase() === "MSOL"
            ? "SOL"
            : s.symbol.toUpperCase();
        if (!map.has(sym)) map.set(sym, s.priceUsd);
      }
    }
    return { assets: [...map.entries()].slice(0, 2), priceMap: map };
  }, [analytics.perps, snapshot.spotAssets]);

  const defaultScope = scopeOptions.assets[0]?.[0] ?? "ALL";
  const [selectedScope, setSelectedScope] = useState<string>(defaultScope);
  const effectiveScope =
    selectedScope === "ALL" || scopeOptions.priceMap.has(selectedScope)
      ? selectedScope
      : defaultScope;

  const primaryOverlayPlan = useMemo(
    () => recommendations.find((r) => Boolean(r.stressOverlay)) ?? null,
    [recommendations]
  );

  const [showProtected, setShowProtected] = useState(false);
  const [hoverShock, setHoverShock] = useState<number | null>(null);
  const [lockedShock, setLockedShock] = useState<number | null>(null);

  const activeShock = hoverShock ?? lockedShock ?? 0;

  const curve = useMemo<HorizonPoint[]>(() => {
    const pts: HorizonPoint[] = [];
    const assetKeys =
      effectiveScope === "ALL"
        ? scopeOptions.assets.map(([k]) => k)
        : effectiveScope
          ? [effectiveScope]
          : [];

    for (let shock = MIN_SHOCK; shock <= MAX_SHOCK; shock += 1) {
      const priceShocksPct: Record<string, number> = {};
      for (const key of assetKeys) {
        priceShocksPct[key] = shock;
      }
      const base = runStressTest(snapshot, analytics, { priceShocksPct });
      const prot = primaryOverlayPlan?.stressOverlay
        ? runStressTest(snapshot, analytics, {
            priceShocksPct,
            hedgeOverlay: primaryOverlayPlan.stressOverlay,
          })
        : base;

      pts.push({
        shockPct: shock,
        baseNw: base.projectedNetWorthUsd,
        baseDeltaUsd: base.deltaUsd,
        baseDeltaPct: base.deltaPct,
        baseLiqs: base.liquidatedMarkets,
        protNw: prot.projectedNetWorthUsd,
        protDeltaUsd: prot.deltaUsd,
        protDeltaPct: prot.deltaPct,
        protLiqs: prot.liquidatedMarkets,
      });
    }
    return pts;
  }, [snapshot, analytics, effectiveScope, scopeOptions.assets, primaryOverlayPlan]);

  // Show only the single nearest liquidation trigger on the horizon so the chart stays ultra-clean
  const primaryLiq = useMemo(() => {
    const candidates = analytics.perps
      .filter((p) => {
        if (p.signedDistanceToLiqPct === null) return false;
        if (effectiveScope !== "ALL" && p.asset !== effectiveScope) return false;
        return p.signedDistanceToLiqPct >= MIN_SHOCK && p.signedDistanceToLiqPct <= MAX_SHOCK;
      })
      .sort((a, b) => (a.absDistanceToLiqPct ?? 999) - (b.absDistanceToLiqPct ?? 999));

    const closest = candidates[0];
    if (!closest || closest.signedDistanceToLiqPct === null) return null;
    return {
      market: closest.market,
      shockPct: closest.signedDistanceToLiqPct,
      liqPrice: closest.liquidationPrice,
    };
  }, [analytics.perps, effectiveScope]);

  const geometry = useMemo(() => {
    const w = 640;
    const h = 152;
    const padX = 14;
    const padTop = 26;
    const padBottom = 26;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBottom;

    const allVals = curve.flatMap((p) => (showProtected ? [p.baseNw, p.protNw] : [p.baseNw]));
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const span = max - min || Math.max(100, analytics.trueNetWorthUsd * 0.1);

    const toX = (shock: number) => padX + ((shock - MIN_SHOCK) / (MAX_SHOCK - MIN_SHOCK)) * plotW;
    const toY = (nw: number) => padTop + plotH - ((nw - min) / span) * plotH;

    const baseCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.baseNw) }));
    const protCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.protNw) }));

    const toPath = (coords: Array<{ x: number; y: number }>) =>
      coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

    const baseLine = toPath(baseCoords);
    const protLine = toPath(protCoords);
    const baseArea = `${baseLine} L${toX(MAX_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} L${toX(MIN_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} Z`;
    const deltaBand = `${protLine} ${[...baseCoords]
      .reverse()
      .map((c) => `L${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ")} Z`;

    return {
      w,
      h,
      padX,
      padTop,
      padBottom,
      toX,
      toY,
      baseLine,
      protLine,
      baseArea,
      deltaBand,
      zeroX: toX(0),
      liveY: toY(analytics.trueNetWorthUsd),
    };
  }, [curve, showProtected, analytics.trueNetWorthUsd]);

  const activePoint = curve[activeShock - MIN_SHOCK] ?? curve[30]!;
  const activeNw = showProtected ? activePoint.protNw : activePoint.baseNw;
  const activeDeltaUsd = showProtected ? activePoint.protDeltaUsd : activePoint.baseDeltaUsd;
  const activeLiqs = showProtected ? activePoint.protLiqs : activePoint.baseLiqs;
  const savedByHedgeUsd = activePoint.protNw - activePoint.baseNw;
  const hasBreach = activeLiqs.length > 0;

  const baseAssetPrice =
    effectiveScope !== "ALL" ? (scopeOptions.priceMap.get(effectiveScope) ?? null) : null;
  const simulatedPriceUsd =
    baseAssetPrice !== null ? baseAssetPrice * (1 + activeShock / 100) : null;

  const emitReadout = (shock: number | null, prot: boolean) => {
    if (shock === null) {
      onReadoutChange?.(null);
      return;
    }
    const pt = curve[shock - MIN_SHOCK];
    if (!pt) return;
    onReadoutChange?.({
      shockPct: shock,
      assetScope: effectiveScope,
      simulatedPriceUsd: baseAssetPrice !== null ? baseAssetPrice * (1 + shock / 100) : null,
      projectedNetWorthUsd: prot ? pt.protNw : pt.baseNw,
      deltaUsd: prot ? pt.protDeltaUsd : pt.baseDeltaUsd,
      deltaPct: prot ? pt.protDeltaPct : pt.baseDeltaPct,
      liquidatedMarkets: prot ? pt.protLiqs : pt.baseLiqs,
      protectedMode: prot,
      savedByHedgeUsd: pt.protNw - pt.baseNw,
    });
  };

  const clientXToShock = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(MIN_SHOCK + norm * (MAX_SHOCK - MIN_SHOCK));
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "mouse" || e.buttons > 0) {
      const shock = clientXToShock(e.clientX);
      setHoverShock(shock);
      emitReadout(shock, showProtected);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const shock = clientXToShock(e.clientX);
    setHoverShock(shock);
    setLockedShock(shock === 0 ? null : shock);
    emitReadout(shock === 0 ? null : shock, showProtected);
  };

  const handlePointerLeave = () => {
    setHoverShock(null);
    emitReadout(lockedShock, showProtected);
  };

  const handleToggleProtected = () => {
    const next = !showProtected;
    setShowProtected(next);
    if (hoverShock !== null || lockedShock !== null) {
      emitReadout(activeShock, next);
    }
  };

  const handleReset = () => {
    setHoverShock(null);
    setLockedShock(null);
    onReadoutChange?.(null);
  };

  const reticleX = geometry.toX(activeShock);
  const reticleY = geometry.toY(activeNw);

  const heading =
    effectiveScope === "ALL"
      ? locale === "fr"
        ? "Et si le marché bouge ?"
        : "What if the market moves?"
      : locale === "fr"
        ? `Et si ${effectiveScope} bouge ?`
        : `What if ${effectiveScope} moves?`;

  return (
    <div className="border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-6 py-5 sm:px-8">
      {/* Simple Human Header + Single Protection Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-[var(--solary-ink)]">{heading}</span>
          {scopeOptions.assets.length > 1 && (
            <div className="inline-flex items-center gap-1 text-xs">
              {scopeOptions.assets.map(([sym]) => {
                const active = effectiveScope === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      setSelectedScope(sym);
                      handleReset();
                    }}
                    className={`font-mono-num px-2 py-0.5 text-[11px] transition-colors ${
                      active
                        ? "bg-[var(--solary-ink)] font-semibold text-[var(--solary-on-ink)]"
                        : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lockedShock !== null && (
            <button
              type="button"
              onClick={handleReset}
              className="font-mono-num text-[11px] font-medium text-[var(--solary-ink-3)] underline hover:text-[var(--solary-ink)]"
            >
              {locale === "fr" ? "Revenir à aujourd'hui" : "Back to today"}
            </button>
          )}

          {primaryOverlayPlan && (
            <button
              type="button"
              role="switch"
              aria-checked={showProtected}
              aria-label={showProtected ? "Protected ON" : "Overlay hedge"}
              onClick={handleToggleProtected}
              className={`solary-press flex items-center gap-2 border px-3 py-1.5 text-xs font-semibold transition-colors ${
                showProtected
                  ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                  : "border-[var(--solary-border)] bg-[var(--solary-surface-elevated)] text-[var(--solary-ink)] hover:border-[var(--solary-ink)]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  showProtected ? "bg-white" : "bg-[var(--solary-accent)]"
                }`}
              />
              <span>
                {showProtected
                  ? locale === "fr"
                    ? "Protection activée"
                    : "With protection"
                  : locale === "fr"
                    ? "Voir avec protection"
                    : "Preview protection"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Ultra-Clean Scrubbable SVG Curve (zero grid noise, 1 clear liquidation callout) */}
      <div className="relative mt-3 select-none touch-pan-y">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geometry.w} ${geometry.h}`}
          className="block h-[152px] w-full cursor-ew-resize overflow-visible"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          role="img"
          aria-label="Solar Horizon interactive risk curve"
        >
          <defs>
            <linearGradient id="solaryCalmFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-ink)" stopOpacity="0.06" />
              <stop offset="100%" stopColor="var(--solary-ink)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle center "Today" line & baseline */}
          <line
            x1={geometry.zeroX}
            y1={geometry.padTop}
            x2={geometry.zeroX}
            y2={geometry.h - geometry.padBottom}
            stroke="var(--solary-border)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Clean horizontal axis ticks */}
          {AXIS_LABELS.map((tick) => {
            const x = geometry.toX(tick);
            const isZero = tick === 0;
            return (
              <text
                key={tick}
                x={x}
                y={geometry.h - 6}
                textAnchor={tick === -30 ? "start" : tick === 30 ? "end" : "middle"}
                fontSize="10.5"
                fontFamily="var(--font-solary-mono), monospace"
                fontWeight={isZero ? "600" : "400"}
                fill={isZero ? "var(--solary-ink)" : "var(--solary-ink-3)"}
              >
                {isZero
                  ? locale === "fr"
                    ? "Aujourd'hui"
                    : "Today"
                  : tick > 0
                    ? `+${tick}%`
                    : `${tick}%`}
              </text>
            );
          })}

          {/* Single clearest Liquidation Cliff Marker */}
          {primaryLiq && (
            <g>
              <line
                x1={geometry.toX(primaryLiq.shockPct)}
                y1={18}
                x2={geometry.toX(primaryLiq.shockPct)}
                y2={geometry.h - geometry.padBottom}
                stroke="var(--solary-red-vivid)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <text
                x={geometry.toX(primaryLiq.shockPct)}
                y={12}
                textAnchor={primaryLiq.shockPct < -18 ? "start" : "middle"}
                fontSize="10"
                fontFamily="var(--font-solary-mono), monospace"
                fontWeight="600"
                fill="var(--solary-red)"
              >
                {primaryLiq.market} liq {formatSignedPct(primaryLiq.shockPct, 1)}
              </text>
            </g>
          )}

          {/* Unhedged curve */}
          <path d={geometry.baseArea} fill="url(#solaryCalmFill)" />
          <path
            d={geometry.baseLine}
            fill="none"
            stroke={showProtected ? "var(--solary-ink-3)" : "var(--solary-ink)"}
            strokeWidth={showProtected ? "1.6" : "2.4"}
            strokeDasharray={showProtected ? "4 4" : undefined}
            strokeLinejoin="round"
          />

          {/* Protected Solar Orange overlay */}
          {showProtected && primaryOverlayPlan && (
            <>
              <path d={geometry.deltaBand} fill="var(--solary-accent)" fillOpacity="0.13" />
              <path
                d={geometry.protLine}
                fill="none"
                stroke="var(--solary-accent)"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Interactive Reticle */}
          <line
            x1={reticleX}
            y1={geometry.padTop - 2}
            x2={reticleX}
            y2={geometry.h - geometry.padBottom}
            stroke={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            strokeWidth="1.5"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="7.5"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            fillOpacity="0.18"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="4"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            stroke="var(--solary-surface)"
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* Single Plain-English Status Line */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--solary-ink-2)]">
          {activeShock === 0 ? (
            locale === "fr" ? (
              "Glissez sur la courbe pour simuler une hausse ou une baisse."
            ) : (
              "Drag across the curve to preview a drop or rally."
            )
          ) : (
            <span className="font-mono-num">
              <strong className="text-[var(--solary-ink)]">
                {effectiveScope} {formatSignedPct(activeShock, 0)}
              </strong>
              {simulatedPriceUsd !== null ? ` (${formatPrice(simulatedPriceUsd)})` : ""} →{" "}
              <strong
                className={
                  activeDeltaUsd >= 0 ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                }
              >
                {formatUsdCompact(activeDeltaUsd, true)}
              </strong>
              {showProtected && savedByHedgeUsd > 5 && (
                <span className="ml-2 font-semibold text-[var(--solary-accent)]">
                  · {locale === "fr" ? "Sauvé" : "Saved"} +{formatUsdCompact(savedByHedgeUsd)}
                </span>
              )}
            </span>
          )}
        </span>

        {hasBreach && (
          <button
            type="button"
            onClick={onEngageProtection}
            className="solary-press font-semibold text-[var(--solary-red)] underline"
          >
            {activeLiqs.join(", ")}{" "}
            {locale === "fr" ? "liquidé — Protéger →" : "liquidated — Protect →"}
          </button>
        )}
      </div>
    </div>
  );
}
