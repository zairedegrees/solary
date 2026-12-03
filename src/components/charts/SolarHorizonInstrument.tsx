"use client";

import { ShieldAlert } from "lucide-react";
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
const TICK_MARKS = [-30, -20, -10, 0, 10, 20, 30] as const;

/**
 * THE SOLAR HORIZON — Solary's proprietary Swiss risk flight-instrument.
 *
 * Unifies live stress-testing (-30% to +30%), exact Perp liquidation cliffs, 24h 95% VaR
 * tail shading, and a physical Braun-style `[BASE / PROTECTED]` toggle into one 60fps
 * scrubbable surface directly inside the primary Portfolio view.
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

  // Discover real directional crypto assets in the portfolio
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
    const assets = [...map.entries()].slice(0, 3);
    return { assets, priceMap: map };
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
  const isInspecting = hoverShock !== null || lockedShock !== null;

  // Pre-compute 61 exact stress points (-30% to +30%) with the real quant engine (<1.5ms)
  const curve = useMemo<HorizonPoint[]>(() => {
    // POURQUOI: Pré-calcul exact de toute la courbe -30%..+30% avec le vrai moteur
    // `runStressTest` afin que le scrubbing tactile/souris tourne à 60fps sans recalcul bloquant.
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

  // Exact liquidation trigger markers within [-30%, +30%]
  const liqMarkers = useMemo(() => {
    return analytics.perps
      .filter((p) => {
        if (p.signedDistanceToLiqPct === null) return false;
        if (effectiveScope !== "ALL" && p.asset !== effectiveScope) return false;
        return p.signedDistanceToLiqPct >= MIN_SHOCK && p.signedDistanceToLiqPct <= MAX_SHOCK;
      })
      .map((p) => ({
        id: p.id,
        market: p.market,
        shockPct: p.signedDistanceToLiqPct!,
        liqPrice: p.liquidationPrice,
      }));
  }, [analytics.perps, effectiveScope]);

  // Approximate shock % where 24h VaR 95% drawdown lands on the negative side
  const varShockPct = useMemo(() => {
    const varTargetNw = Math.max(0, analytics.trueNetWorthUsd - analytics.varMetrics.var95Usd24h);
    if (analytics.varMetrics.var95Usd24h <= 1) return null;
    for (let shock = 0; shock >= MIN_SHOCK; shock -= 1) {
      const pt = curve[shock - MIN_SHOCK];
      if (pt && pt.baseNw <= varTargetNw) return shock;
    }
    return -12;
  }, [analytics.trueNetWorthUsd, analytics.varMetrics.var95Usd24h, curve]);

  const geometry = useMemo(() => {
    const w = 680;
    const h = 168;
    const padX = 12;
    const padTop = 26;
    const padBottom = 24;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBottom;

    const allVals = curve.flatMap((p) => (showProtected ? [p.baseNw, p.protNw] : [p.baseNw]));
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const span = max - min || Math.max(100, analytics.trueNetWorthUsd * 0.1);

    const toX = (shock: number) => padX + ((shock - MIN_SHOCK) / (MAX_SHOCK - MIN_SHOCK)) * plotW;
    const toY = (nw: number) => padTop + plotH - ((nw - min) / span) * plotH;

    const baseCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.baseNw), p }));
    const protCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.protNw), p }));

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
  const activeDeltaPct = showProtected ? activePoint.protDeltaPct : activePoint.baseDeltaPct;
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
    if (isInspecting) {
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

  return (
    <div className="border-t border-[var(--solary-border)] bg-[var(--solary-surface)]">
      {/* Instrument Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--solary-divider)] px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-tech-label text-[var(--solary-ink-2)]">
            SOLAR HORIZON // {locale === "fr" ? "CHOC" : "SHOCK"} -30%..+30%
          </span>

          {/* Scope selector (SOL / BTC / ALL) */}
          <div className="inline-flex border border-[var(--solary-border)] bg-[var(--solary-ground)]">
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
                  className={`font-mono-num px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    active
                      ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                      : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                  }`}
                >
                  {sym}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setSelectedScope("ALL");
                handleReset();
              }}
              className={`font-mono-num px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                effectiveScope === "ALL"
                  ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                  : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
              }`}
            >
              ALL
            </button>
          </div>
        </div>

        {/* Braun-style Mechanical [BASE / PROTECTED] Hardware Switch */}
        <div className="flex items-center gap-2">
          {lockedShock !== null && (
            <button
              type="button"
              onClick={handleReset}
              className="font-mono-num border border-[var(--solary-border)] bg-[var(--solary-ground)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
            >
              LIVE 0%
            </button>
          )}

          {primaryOverlayPlan && (
            <button
              type="button"
              role="switch"
              aria-checked={showProtected}
              onClick={handleToggleProtected}
              className={`solary-press font-mono-num flex items-center gap-2 border px-2.5 py-1 text-[10px] font-bold tracking-[0.08em] uppercase transition-colors ${
                showProtected
                  ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                  : "border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)] hover:border-[var(--solary-ink)] hover:text-[var(--solary-ink)]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  showProtected ? "bg-white" : "bg-[var(--solary-ink-3)]"
                }`}
              />
              <span>
                {showProtected
                  ? locale === "fr"
                    ? "PROTÉGÉ ON"
                    : "PROTECTED ON"
                  : locale === "fr"
                    ? "SIMULER HEDGE"
                    : "OVERLAY HEDGE"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Scrubbable SVG Canvas */}
      <div className="relative select-none touch-pan-y px-2 pt-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geometry.w} ${geometry.h}`}
          className="block h-[168px] w-full cursor-ew-resize overflow-visible"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          role="img"
          aria-label={
            locale === "fr"
              ? "Instrument Solar Horizon : courbe de risque et liquidation"
              : "Solar Horizon interactive risk and liquidation curve"
          }
        >
          <defs>
            <pattern
              id="solaryVarHatch"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="var(--solary-red-vivid)"
                strokeWidth="1.2"
                strokeOpacity="0.28"
              />
            </pattern>
            <linearGradient id="solaryBaseFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-ink)" stopOpacity="0.08" />
              <stop offset="100%" stopColor="var(--solary-ink)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle Swiss vertical coordinate grid */}
          {TICK_MARKS.map((tick) => {
            const x = geometry.toX(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={x}
                  y1={geometry.padTop}
                  x2={x}
                  y2={geometry.h - geometry.padBottom}
                  stroke={isZero ? "var(--solary-ink-3)" : "var(--solary-divider)"}
                  strokeWidth={isZero ? "1.1" : "1"}
                  strokeDasharray={isZero ? "2 2" : undefined}
                />
                <text
                  x={x}
                  y={geometry.h - 7}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="var(--font-solary-mono), monospace"
                  fontWeight={isZero ? "700" : "500"}
                  fill={isZero ? "var(--solary-ink)" : "var(--solary-ink-3)"}
                >
                  {tick === 0 ? "LIVE 0%" : tick > 0 ? `+${tick}%` : `${tick}%`}
                </text>
              </g>
            );
          })}

          {/* Baseline Net Worth horizontal reference */}
          <line
            x1={geometry.padX}
            y1={geometry.liveY}
            x2={geometry.w - geometry.padX}
            y2={geometry.liveY}
            stroke="var(--solary-border)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {/* 24h VaR 95% Hatched Risk Tail Band */}
          {varShockPct !== null && (
            <g>
              <rect
                x={geometry.padX}
                y={geometry.padTop}
                width={Math.max(4, geometry.toX(varShockPct) - geometry.padX)}
                height={geometry.h - geometry.padTop - geometry.padBottom}
                fill="url(#solaryVarHatch)"
              />
              <line
                x1={geometry.toX(varShockPct)}
                y1={geometry.padTop}
                x2={geometry.toX(varShockPct)}
                y2={geometry.h - geometry.padBottom}
                stroke="var(--solary-red-vivid)"
                strokeWidth="1"
                strokeOpacity="0.55"
              />
              <text
                x={geometry.padX + 4}
                y={geometry.padTop + 11}
                fontSize="8.5"
                fontFamily="var(--font-solary-mono), monospace"
                fontWeight="700"
                fill="var(--solary-red)"
              >
                VAR 95% · -{formatUsdCompact(analytics.varMetrics.var95Usd24h)}
              </text>
            </g>
          )}

          {/* Exact Perp Liquidation Cliff Markers */}
          {liqMarkers.map((m) => {
            const mx = geometry.toX(m.shockPct);
            const anchor = m.shockPct < -18 ? "start" : m.shockPct > 18 ? "end" : "middle";
            return (
              <g key={m.id}>
                <line
                  x1={mx}
                  y1={14}
                  x2={mx}
                  y2={geometry.h - geometry.padBottom}
                  stroke="var(--solary-red-vivid)"
                  strokeWidth="1.25"
                  strokeDasharray="2 2"
                />
                <polygon
                  points={`${mx - 3.5},14 ${mx + 3.5},14 ${mx},19`}
                  fill="var(--solary-red-vivid)"
                />
                <text
                  x={anchor === "start" ? mx + 5 : anchor === "end" ? mx - 5 : mx}
                  y={10}
                  textAnchor={anchor}
                  fontSize="8.5"
                  fontFamily="var(--font-solary-mono), monospace"
                  fontWeight="700"
                  fill="var(--solary-red)"
                >
                  LIQ {m.market} {formatSignedPct(m.shockPct, 1)}
                </text>
              </g>
            );
          })}

          {/* Base Unhedged Fill & Line */}
          <path d={geometry.baseArea} fill="url(#solaryBaseFill)" />
          <path
            d={geometry.baseLine}
            fill="none"
            stroke={showProtected ? "var(--solary-ink-3)" : "var(--solary-ink)"}
            strokeWidth={showProtected ? "1.6" : "2.2"}
            strokeDasharray={showProtected ? "4 3" : undefined}
            strokeLinejoin="round"
          />

          {/* Protected Overlay Band + Solar Orange Curve */}
          {showProtected && primaryOverlayPlan && (
            <>
              <path d={geometry.deltaBand} fill="var(--solary-accent)" fillOpacity="0.14" />
              <path
                d={geometry.protLine}
                fill="none"
                stroke="var(--solary-accent)"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Active Reticle Crosshair & Precision Node */}
          <line
            x1={reticleX}
            y1={geometry.padTop - 4}
            x2={reticleX}
            y2={geometry.h - geometry.padBottom}
            stroke={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            strokeWidth="1.5"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="7"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            fillOpacity="0.2"
          />
          <circle
            cx={reticleX}
            cy={reticleY}
            r="3.8"
            fill={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
            stroke="var(--solary-surface)"
            strokeWidth="1.8"
          />
        </svg>
      </div>

      {/* Live Telemetry Footer Bar inside Instrument */}
      <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] bg-[var(--solary-ground)]/60 px-5 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[var(--solary-ink)]">
            {effectiveScope} {formatSignedPct(activeShock, 0)}
            {simulatedPriceUsd !== null ? ` (${formatPrice(simulatedPriceUsd)})` : ""}
          </span>
          <span
            className={`font-semibold ${
              activeDeltaUsd > 0
                ? "text-[var(--solary-green)]"
                : activeDeltaUsd < 0
                  ? "text-[var(--solary-red)]"
                  : "text-[var(--solary-ink-2)]"
            }`}
          >
            {activeShock === 0
              ? locale === "fr"
                ? "Glissez ou cliquez pour simuler"
                : "Drag or tap horizon to stress-test"
              : `${formatUsdCompact(activeDeltaUsd, true)} (${formatSignedPct(activeDeltaPct, 1)})`}
          </span>
          {showProtected && Math.abs(savedByHedgeUsd) >= 1 && (
            <span className="bg-[var(--solary-accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--solary-accent)]">
              HEDGE DELTA {formatUsdCompact(savedByHedgeUsd, true)}
            </span>
          )}
        </div>

        {hasBreach ? (
          <button
            type="button"
            onClick={onEngageProtection}
            className="solary-press inline-flex items-center gap-1.5 bg-[var(--solary-red)] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] text-white uppercase"
          >
            <ShieldAlert className="h-3 w-3" />
            <span>
              LIQ BREACH: {activeLiqs.join(", ")} · {locale === "fr" ? "PROTÉGER →" : "PROTECT →"}
            </span>
          </button>
        ) : (
          <span className="text-[10px] tracking-[0.08em] text-[var(--solary-ink-3)] uppercase">
            {isInspecting
              ? locale === "fr"
                ? "AUCUNE LIQUIDATION À CE NIVEAU"
                : "PERPS INTACT AT THIS LEVEL"
              : locale === "fr"
                ? "COURBE QUANT TEMPS RÉEL"
                : "LIVE QUANT STRESS CURVE"}
          </span>
        )}
      </div>
    </div>
  );
}
