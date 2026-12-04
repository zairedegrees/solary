"use client";

import { useMemo, useRef, useState } from "react";

import { formatPrice, formatSignedPct, formatUsdCompact } from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";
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
 * Revolut-grade interactive SOLAR HORIZON portfolio risk curve:
 * - Whisper-thin horizontal price scale gridlines with right-aligned USD ticks
 * - Floating obsidian tooltip pill when hovering or scrubbing
 * - Rounded soft-red liquidation cliff tag pinned directly to the drop threshold
 * - Clean iOS pill switch to overlay portfolio protection in real time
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
  const copy = getCopy(locale).home;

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

  const isScrubbing = hoverShock !== null || lockedShock !== null;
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
    const h = 168;
    const padLeft = 12;
    const padRight = 54;
    const padTop = 30;
    const padBottom = 26;
    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;

    const allVals = curve.flatMap((p) => (showProtected ? [p.baseNw, p.protNw] : [p.baseNw]));
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const padding = Math.max(80, (rawMax - rawMin) * 0.08);
    const min = rawMin - padding;
    const max = rawMax + padding;
    const span = max - min || 1;

    const toX = (shock: number) =>
      padLeft + ((shock - MIN_SHOCK) / (MAX_SHOCK - MIN_SHOCK)) * plotW;
    const toY = (nw: number) => padTop + plotH - ((nw - min) / span) * plotH;

    const baseCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.baseNw) }));
    const protCoords = curve.map((p) => ({ x: toX(p.shockPct), y: toY(p.protNw) }));

    const toPath = (coords: Array<{ x: number; y: number }>) =>
      coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

    const baseLine = toPath(baseCoords);
    const protLine = toPath(protCoords);
    const baseArea = `${baseLine} L${toX(MAX_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} L${toX(MIN_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} Z`;
    const protArea = `${protLine} L${toX(MAX_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} L${toX(MIN_SHOCK).toFixed(1)},${(h - padBottom).toFixed(1)} Z`;

    const yTicks =
      toY(rawMin) - toY(rawMax) >= 24
        ? [rawMax, (rawMax + rawMin) / 2, rawMin]
        : [(rawMax + rawMin) / 2];

    return {
      w,
      h,
      padLeft,
      padRight,
      padTop,
      padBottom,
      toX,
      toY,
      baseLine,
      protLine,
      baseArea,
      protArea,
      zeroX: toX(0),
      yTicks,
    };
  }, [curve, showProtected]);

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
    const plotLeftFrac = geometry.padLeft / geometry.w;
    const plotWidthFrac = (geometry.w - geometry.padLeft - geometry.padRight) / geometry.w;
    const relX = (clientX - rect.left) / rect.width;
    const norm = Math.max(0, Math.min(1, (relX - plotLeftFrac) / plotWidthFrac));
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
  const tooltipLeftPct = Math.max(12, Math.min(82, (reticleX / geometry.w) * 100));

  const heading =
    effectiveScope === "ALL"
      ? locale === "fr"
        ? "Simulation marché"
        : "Market scenario"
      : locale === "fr"
        ? `Et si ${effectiveScope} bouge ?`
        : `What if ${effectiveScope} moves?`;

  const liqX = primaryLiq ? geometry.toX(primaryLiq.shockPct) : 0;
  const liqPillW = 104;
  const liqPillX = primaryLiq
    ? Math.max(
        geometry.padLeft,
        Math.min(geometry.w - geometry.padRight - liqPillW, liqX - liqPillW / 2)
      )
    : 0;

  return (
    <div className="mt-5 border-t border-[var(--solary-divider)] pt-4">
      {/* Clean Chart Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-display text-xs font-semibold text-[var(--solary-ink-2)]">
            {heading}
          </span>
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
                    className={`font-display rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all ${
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
              aria-label={showProtected ? copy.horizonProtectedAria : copy.horizonOverlayAria}
              onClick={handleToggleProtected}
              className={`solary-press inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                showProtected
                  ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-white"
                  : "border-[var(--solary-border)] bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
              }`}
            >
              <span
                className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                  showProtected ? "bg-white/30" : "bg-[var(--solary-ink-3)]/35"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-white shadow-2xs transition-transform ${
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

      {/* Smooth Revolut-Grade Gradient Area Curve + Floating Pill Tooltip */}
      <div className="relative mt-2.5 select-none touch-pan-y">
        <input
          type="range"
          min={MIN_SHOCK}
          max={MAX_SHOCK}
          step={1}
          value={activeShock}
          onChange={(e) => {
            const shock = Number(e.target.value);
            setHoverShock(null);
            setLockedShock(shock === 0 ? null : shock);
            emitReadout(shock === 0 ? null : shock, showProtected);
          }}
          aria-label={heading}
          aria-valuetext={`${effectiveScope} ${formatSignedPct(activeShock, 0)} · ${formatUsdCompact(activeNw)}`}
          className="peer sr-only"
        />
        {isScrubbing && (
          <div
            style={{ left: `${tooltipLeftPct}%` }}
            className="pointer-events-none absolute -top-1 z-20 -translate-x-1/2 rounded-full bg-[#0F172A] px-3 py-1 text-[11px] font-semibold whitespace-nowrap text-white shadow-md tabular-nums"
          >
            <span>
              {effectiveScope} {formatSignedPct(activeShock, 0)}
            </span>
            <span className="mx-1.5 opacity-45">·</span>
            <span>{formatUsdCompact(activeNw)}</span>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${geometry.w} ${geometry.h}`}
          className="block aspect-[640/168] max-h-[176px] min-h-[120px] w-full cursor-ew-resize rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--solary-accent)]"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          role="img"
          aria-label={copy.horizonCurveAria}
        >
          <defs>
            <linearGradient id="solaryCobaltArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="solaryBaseArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Whisper-thin horizontal price scale gridlines + right USD labels */}
          {geometry.yTicks.map((val, idx) => {
            const y = geometry.toY(val);
            return (
              <g key={idx}>
                <line
                  x1={geometry.padLeft}
                  y1={y}
                  x2={geometry.w - geometry.padRight}
                  y2={y}
                  stroke="var(--solary-divider)"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <text
                  x={geometry.w - 2}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="var(--font-solary-display), sans-serif"
                  fontWeight="500"
                  fill="var(--solary-ink-3)"
                >
                  {formatUsdCompact(val)}
                </text>
              </g>
            );
          })}

          {/* Subtle Today guide */}
          <line
            x1={geometry.zeroX}
            y1={geometry.padTop}
            x2={geometry.zeroX}
            y2={geometry.h - geometry.padBottom}
            stroke="var(--solary-border)"
            strokeWidth="1"
            strokeDasharray="2 4"
          />

          {/* Clean X-Axis Labels */}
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

          {/* Soft Rounded Liquidation Pill Tag */}
          {primaryLiq && (
            <g>
              <line
                x1={liqX}
                y1={23}
                x2={liqX}
                y2={geometry.h - geometry.padBottom}
                stroke="var(--solary-red-vivid)"
                strokeOpacity="0.65"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <rect
                x={liqPillX}
                y={3}
                width={liqPillW}
                height={18}
                rx={9}
                fill="var(--solary-red-soft)"
              />
              <text
                x={liqPillX + liqPillW / 2}
                y={15}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="var(--font-solary-display), sans-serif"
                fontWeight="600"
                fill="var(--solary-red)"
              >
                Liq {formatSignedPct(primaryLiq.shockPct, 1)}
              </text>
            </g>
          )}

          {/* Unhedged curve */}
          {!showProtected && <path d={geometry.baseArea} fill="url(#solaryBaseArea)" />}
          <path
            d={geometry.baseLine}
            fill="none"
            stroke={showProtected ? "var(--solary-ink-3)" : "var(--solary-accent)"}
            strokeOpacity={showProtected ? "0.7" : "1"}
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

          {/* Active Reticle (vertical hairline only appears while actively scrubbing!) */}
          {isScrubbing && (
            <line
              x1={reticleX}
              y1={geometry.padTop - 2}
              x2={reticleX}
              y2={geometry.h - geometry.padBottom}
              stroke={hasBreach ? "var(--solary-red-vivid)" : "var(--solary-accent)"}
              strokeWidth="1.25"
              strokeOpacity="0.55"
            />
          )}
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
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--solary-ink-3)]">
          {activeShock === 0 ? (
            locale === "fr" ? (
              "Glissez sur la courbe pour simuler une hausse ou une baisse."
            ) : (
              "Drag across the curve to preview a drop or rally."
            )
          ) : (
            <span className="tabular-nums text-[var(--solary-ink-2)]">
              <strong className="font-display font-semibold text-[var(--solary-ink)]">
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
