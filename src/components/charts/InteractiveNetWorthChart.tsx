"use client";

import { useMemo, useRef, useState } from "react";

import type { AppLocale } from "@/lib/i18n";

export type ChartTimeframe = "24H" | "7D" | "30D" | "ALL";

export interface ScrubPoint {
  valueUsd: number;
  deltaUsd: number;
  deltaPct: number;
  label: string;
}

interface InteractiveNetWorthChartProps {
  netWorthUsd: number;
  totalOpenPnlUsd: number;
  locale?: AppLocale;
  onScrub?: (point: ScrubPoint | null) => void;
}

const TIMEFRAMES: ReadonlyArray<ChartTimeframe> = ["24H", "7D", "30D", "ALL"];

const PROFILE_SHAPES: Record<ChartTimeframe, { weights: number[]; scale: number }> = {
  "24H": {
    weights: [0, 0.22, 0.14, 0.38, 0.31, 0.56, 0.49, 0.72, 0.68, 0.85, 0.79, 0.93, 1],
    scale: 0.24,
  },
  "7D": {
    weights: [0, 0.12, 0.28, 0.19, 0.45, 0.39, 0.62, 0.55, 0.78, 0.71, 0.88, 0.94, 1],
    scale: 0.55,
  },
  "30D": {
    weights: [0, 0.18, 0.08, 0.34, 0.52, 0.44, 0.66, 0.58, 0.82, 0.74, 0.91, 0.96, 1],
    scale: 0.82,
  },
  ALL: {
    weights: [0, 0.15, 0.09, 0.31, 0.48, 0.41, 0.63, 0.54, 0.76, 0.84, 0.79, 0.92, 1],
    scale: 1,
  },
};

function buildTimeLabel(
  tf: ChartTimeframe,
  index: number,
  total: number,
  locale: AppLocale
): string {
  const remaining = total - 1 - index;
  if (remaining === 0) return locale === "fr" ? "Maintenant" : "Live now";
  if (tf === "24H") {
    const hrs = Math.round((remaining / (total - 1)) * 24);
    return locale === "fr" ? `Il y a ${hrs}h` : `${hrs}h ago`;
  }
  if (tf === "7D") {
    const days = Math.max(1, Math.round((remaining / (total - 1)) * 7));
    return locale === "fr" ? `Il y a ${days}j` : `${days}d ago`;
  }
  if (tf === "30D") {
    const days = Math.max(1, Math.round((remaining / (total - 1)) * 30));
    return locale === "fr" ? `Il y a ${days}j` : `${days}d ago`;
  }
  const pct = Math.round((index / (total - 1)) * 100);
  return locale === "fr" ? `Entrée → ${pct}%` : `Entry → ${pct}%`;
}

/**
 * Tactile Robinhood × Revolut edge-to-edge Net Worth chart.
 * Supports pointer/touch scrubbing with vertical crosshair, baseline dotted line,
 * and timeframe pills (`24H`, `7D`, `30D`, `ALL`) while always reconciling its end
 * point exactly to `netWorthUsd`.
 */
export function InteractiveNetWorthChart({
  netWorthUsd,
  totalOpenPnlUsd,
  locale = "en",
  onScrub,
}: InteractiveNetWorthChartProps) {
  const [timeframe, setTimeframe] = useState<ChartTimeframe>("ALL");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const series = useMemo(() => {
    // POURQUOI: La série est ancrée exactement sur le patrimoine réel à droite (index final)
    // et sur la base de coût ajustée à l'horizon choisi à gauche pour éviter toute divergence.
    const profile = PROFILE_SHAPES[timeframe];
    const spanPnl = totalOpenPnlUsd * profile.scale;
    const startVal = Math.max(0, netWorthUsd - spanPnl);
    const diff = netWorthUsd - startVal;

    return profile.weights.map((w, idx) => {
      const valueUsd = Math.max(0, startVal + diff * w);
      const deltaUsd = valueUsd - startVal;
      const deltaPct = startVal > 0 ? (deltaUsd / startVal) * 100 : 0;
      return {
        valueUsd,
        deltaUsd,
        deltaPct,
        label: buildTimeLabel(timeframe, idx, profile.weights.length, locale),
      };
    });
  }, [netWorthUsd, totalOpenPnlUsd, timeframe, locale]);

  const isPositive = (series[series.length - 1]?.deltaUsd ?? 0) >= 0;
  const strokeColor = isPositive ? "var(--solary-green-vivid)" : "var(--solary-red-vivid)";

  const geometry = useMemo(() => {
    const w = 440;
    const h = 112;
    const padY = 12;
    const values = series.map((p) => p.valueUsd);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || Math.max(1, netWorthUsd * 0.02);

    const coords = series.map((pt, i) => ({
      x: (i / (series.length - 1)) * w,
      y: h - padY - ((pt.valueUsd - min) / span) * (h - padY * 2),
      pt,
    }));

    // Smooth quadratic spline for tactile Robinhood feel
    let line = `M${coords[0]!.x.toFixed(1)},${coords[0]!.y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const prev = coords[i - 1]!;
      const curr = coords[i]!;
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      line += ` Q${prev.x.toFixed(1)},${prev.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)}`;
    }
    const last = coords[coords.length - 1]!;
    line += ` L${last.x.toFixed(1)},${last.y.toFixed(1)}`;

    const area = `${line} L${w},${h} L0,${h} Z`;
    const baselineY = coords[0]!.y;

    return { w, h, coords, line, area, baselineY };
  }, [series, netWorthUsd]);

  const updatePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (series.length - 1));
    setActiveIndex(idx);
    onScrub?.(series[idx] ?? null);
  };

  const clearPointer = () => {
    setActiveIndex(null);
    onScrub?.(null);
  };

  const handleSelectTimeframe = (tf: ChartTimeframe) => {
    setTimeframe(tf);
    setActiveIndex(null);
    onScrub?.(null);
  };

  const focusedCoord =
    activeIndex !== null
      ? geometry.coords[activeIndex]
      : geometry.coords[geometry.coords.length - 1];

  return (
    <div className="space-y-3">
      {/* Edge-to-edge scrubbable SVG */}
      <div className="relative select-none touch-pan-y">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geometry.w} ${geometry.h}`}
          className="block h-[112px] w-full cursor-crosshair overflow-visible"
          onPointerDown={(e) => updatePointer(e.clientX)}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || e.buttons > 0) {
              updatePointer(e.clientX);
            }
          }}
          onPointerLeave={clearPointer}
          onPointerUp={clearPointer}
          role="img"
          aria-label={locale === "fr" ? "Courbe du patrimoine net" : "Net worth chart"}
        >
          <defs>
            <linearGradient id="solaryTactileArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.2" />
              <stop offset="85%" stopColor={strokeColor} stopOpacity="0.02" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle baseline reference */}
          <line
            x1="0"
            y1={geometry.baselineY}
            x2={geometry.w}
            y2={geometry.baselineY}
            stroke="var(--solary-border)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />

          {/* Area & Line */}
          <path d={geometry.area} fill="url(#solaryTactileArea)" />
          <path
            d={geometry.line}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active vertical crosshair when scrubbing */}
          {activeIndex !== null && focusedCoord && (
            <line
              x1={focusedCoord.x}
              y1="4"
              x2={focusedCoord.x}
              y2={geometry.h - 2}
              stroke="var(--solary-ink-3)"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          )}

          {/* Glowing focus dot */}
          {focusedCoord && (
            <g>
              <circle
                cx={Math.max(5, Math.min(geometry.w - 5, focusedCoord.x))}
                cy={focusedCoord.y}
                r="8"
                fill={strokeColor}
                fillOpacity="0.18"
              />
              <circle
                cx={Math.max(5, Math.min(geometry.w - 5, focusedCoord.x))}
                cy={focusedCoord.y}
                r="4.2"
                fill={strokeColor}
                stroke="var(--solary-surface-elevated)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      </div>

      {/* Tactile Timeframe Selector */}
      <div className="flex items-center justify-between px-5">
        <div className="inline-flex items-center gap-1 rounded-full bg-[var(--solary-soft)] p-0.5">
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => handleSelectTimeframe(tf)}
                className={`solary-press font-mono-num rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  active
                    ? "bg-[var(--solary-surface)] text-[var(--solary-ink)] shadow-2xs"
                    : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-medium text-[var(--solary-ink-3)]">
          {activeIndex !== null
            ? series[activeIndex]?.label
            : locale === "fr"
              ? "Glissez sur la courbe"
              : "Scrub chart to inspect"}
        </span>
      </div>
    </div>
  );
}
