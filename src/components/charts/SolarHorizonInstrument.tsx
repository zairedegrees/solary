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
 * Consumer FinTech SOLAR HORIZON — Seamless interactive portfolio risk curve.
 * Drag or hover across -30%..+30% to see live Net Worth impact and toggle "Preview protection"
 * with a clean iOS pill switch to watch liquidation cliffs flatten.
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
    const h = 166;
    const padX = 12;
    const padTop = 30;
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
    const protArea = `${protLine} L${toX(MAX_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} L${toX(MIN_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} Z`;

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
      protArea,
      zeroX: toX(0),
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
        ? "Simulation marché"
        : "Market scenario"
      : locale === "fr"
        ? `Et si ${effectiveScope} bouge ?`
        : `What if ${effectiveScope} moves?`;

  return (
    <div className="mt-6 border-t border-[var(--solary-divider)] pt-5">
      {/* Clean FinTech Chart Header + Rounded Pill Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-[var(--solary-ink-2)]">{heading}</span>
          {scopeOptions.assets.length > 1 && (
            <div className="inline-flex items-center rounded-full bg-[var(--solary-soft)] p-0.5">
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
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all ${
                      active
                        ? "bg-[var(--solary-surface)] text-[var(--solary-ink)] shadow-2xs"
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
              className="rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--solary-ink-3)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {locale === "fr" ? "Réinitialiser" : "Reset"}
            </button>
          )}

          {primaryOverlayPlan && (
            <button
              type="button"
              role="switch"
              aria-checked={showProtected}
              aria-label={showProtected ? "Protected ON" : "Overlay hedge"}
              onClick={handleToggleProtected}
              className={`solary-press inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                showProtected
                  ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-white shadow-xs"
                  : "border-[var(--solary-border)] bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
              }`}
            >
              <span
                className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                  showProtected ? "bg-white/30" : "bg-[var(--solary-border)]"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                    showProtected ? "translate-x-3" : "translate-x-0.5"
                  }`}
                />
              </span>
              <span>
                {showProtected
                  ? locale === "fr"
                    ? "Avec protection"
                    : "With protection"
                  : locale === "fr"
                    ? "Simuler protection"
                    : "Preview protection"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Smooth FinTech Gradient Area Curve */}
      <div className="relative mt-3 select-none touch-pan-y">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geometry.w} ${geometry.h}`}
          className="block h-[164px] w-full cursor-ew-resize overflow-visible"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          role="img"
          aria-label="Solar Horizon interactive risk curve"
        >
          <defs>
            <linearGradient id="solaryCobaltArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="solaryBaseArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle center Today guide */}
          <line
            x1={geometry.zeroX}
            y1={geometry.padTop}
            x2={geometry.zeroX}
            y2={geometry.h - geometry.padBottom}
            stroke="var(--solary-border)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {/* Clean Axis Labels */}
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
                fontFamily="var(--font-solary-sans), sans-serif"
                fontWeight={isZero ? "600" : "500"}
                fill={isZero ? "var(--solary-ink-2)" : "var(--solary-ink-3)"}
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

          {/* Crisp Liquidation Cliff Indicator */}
          {primaryLiq && (
            <g>
              <line
                x1={geometry.toX(primaryLiq.shockPct)}
                y1={22}
                x2={geometry.toX(primaryLiq.shockPct)}
                y2={geometry.h - geometry.padBottom}
                stroke="var(--solary-red-vivid)"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />
              <text
                x={geometry.toX(primaryLiq.shockPct)}
                y={14}
                textAnchor={primaryLiq.shockPct < -18 ? "start" : "middle"}
                fontSize="10.5"
                fontFamily="var(--font-solary-sans), sans-serif"
                fontWeight="600"
                fill="var(--solary-red)"
              >
                {primaryLiq.market} liq {formatSignedPct(primaryLiq.shockPct, 1)}
              </text>
            </g>
          )}

          {/* Unhedged curve */}
          {!showProtected && <path d={geometry.baseArea} fill="url(#solaryBaseArea)" />}
          <path
            d={geometry.baseLine}
            fill="none"
            stroke={showProtected ? "var(--solary-ink-3)" : "var(--solary-accent)"}
            strokeWidth={showProtected ? "1.6" : "2.6"}
            strokeDasharray={showProtected ? "4 4" : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Protected Cobalt Blue curve overlay */}
          {showProtected && primaryOverlayPlan && (
            <>
              <path d={geometry.protArea} fill="url(#solaryCobaltArea)" />
              <path
                d={geometry.protLine}
                fill="none"
                stroke="var(--solary-accent)"
                strokeWidth="2.8"
                strokeLinecap="round"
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
            strokeOpacity="0.6"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="9"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            fillOpacity="0.16"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="4.5"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            stroke="var(--solary-surface)"
            strokeWidth="2.2"
          />
        </svg>
      </div>

      {/* Plain-English Bottom Status Bar */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--solary-ink-3)]">
          {activeShock === 0 ? (
            locale === "fr" ? (
              "Glissez sur la courbe pour simuler une hausse ou une baisse."
            ) : (
              "Drag across the curve to preview a drop or rally."
            )
          ) : (
            <span className="tabular-nums text-[var(--solary-ink-2)]">
              <strong className="font-semibold text-[var(--solary-ink)]">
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
                <span className="ml-2 rounded-full bg-[var(--solary-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-accent)]">
                  {locale === "fr" ? "Sauvé" : "Saved"} +{formatUsdCompact(savedByHedgeUsd)}
                </span>
              )}
            </span>
          )}
        </span>

        {hasBreach && (
          <button
            type="button"
            onClick={onEngageProtection}
            className="solary-press rounded-full bg-[var(--solary-red-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--solary-red)] hover:opacity-90"
          >
            {activeLiqs.join(", ")}{" "}
            {locale === "fr" ? "liquidé · Protéger →" : "liquidated · Protect →"}
          </button>
        )}
      </div>
    </div>
  );
}
