"use client";

import { formatUsdCompact } from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";

interface AllocationDonutProps {
  spotUsd: number;
  perpUsd: number;
  predictionUsd: number;
  locale?: AppLocale;
}

/**
 * Clean Neo-Bank Portfolio Allocation Donut Ring (Finary / Revolut Wealth style).
 * Responsive proportions ensure the legend never crushes at compact desktop widths (768px–1280px).
 */
export function AllocationDonut({
  spotUsd,
  perpUsd,
  predictionUsd,
  locale = "en",
}: AllocationDonutProps) {
  const total = Math.max(1, spotUsd + perpUsd + predictionUsd);
  const spotPct = Math.round((spotUsd / total) * 100);
  const perpPct = Math.round((perpUsd / total) * 100);
  const predPct = predictionUsd > 0 ? Math.max(0, 100 - spotPct - perpPct) : 0;

  const rawSegments = [
    {
      id: "spot",
      label: getCopy(locale).home.spotAndCash,
      usd: spotUsd,
      pct: spotPct,
      color: "var(--solary-ink)",
    },
    {
      id: "perps",
      label: "Perps",
      usd: perpUsd,
      pct: perpPct,
      color: "var(--solary-accent)",
    },
    {
      id: "predictions",
      label: locale === "fr" ? "Prédictions" : "Predictions",
      usd: predictionUsd,
      pct: predPct,
      color: "var(--solary-green-vivid)",
    },
  ];

  const activeSegments = rawSegments.filter((s) => s.usd > 0.5);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const gapPx = activeSegments.length > 1 ? 5 : 0;

  let offsetAcc = 0;

  return (
    <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
      <div className="relative h-[96px] w-[96px] shrink-0">
        <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="var(--solary-soft)"
            strokeWidth="9"
          />
          {activeSegments.map((seg) => {
            const frac = seg.usd / total;
            const dash = Math.max(2, frac * circumference - gapPx);
            const dashOffset = -offsetAcc;
            offsetAcc += frac * circumference;
            return (
              <circle
                key={seg.id}
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-medium text-[var(--solary-ink-3)]">
            {locale === "fr" ? "Classes" : "Assets"}
          </span>
          <span className="font-display text-base font-bold tracking-tight text-[var(--solary-ink)] tabular-nums">
            {activeSegments.length}
          </span>
        </div>
      </div>

      <div className="min-w-[140px] flex-1 space-y-2">
        {rawSegments.map((seg) => (
          <div key={seg.id} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate font-medium text-[var(--solary-ink-2)]">{seg.label}</span>
            </div>
            <div className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
              <span className="font-display font-semibold text-[var(--solary-ink)]">
                {formatUsdCompact(seg.usd)}
              </span>
              <span className="w-7 text-right text-[11px] text-[var(--solary-ink-3)]">
                {seg.pct}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
