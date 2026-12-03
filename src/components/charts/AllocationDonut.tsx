"use client";

import { formatUsdCompact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";

interface AllocationDonutProps {
  spotUsd: number;
  perpUsd: number;
  predictionUsd: number;
  locale?: AppLocale;
}

/**
 * Clean Neo-Bank Portfolio Allocation Donut Ring (Finary / Revolut Wealth style).
 * Visually separates Spot & Cash, Perps Margin Equity, and Prediction Markets at a glance.
 */
export function AllocationDonut({
  spotUsd,
  perpUsd,
  predictionUsd,
  locale = "en",
}: AllocationDonutProps) {
  const total = Math.max(1, spotUsd + perpUsd + predictionUsd);
  const rawSegments = [
    {
      id: "spot",
      label: locale === "fr" ? "Spot & Cash" : "Spot & Cash",
      usd: spotUsd,
      pct: Math.round((spotUsd / total) * 100),
      color: "var(--solary-ink)",
    },
    {
      id: "perps",
      label: "Perps",
      usd: perpUsd,
      pct: Math.round((perpUsd / total) * 100),
      color: "var(--solary-accent)",
    },
    {
      id: "predictions",
      label: locale === "fr" ? "Prédictions" : "Predictions",
      usd: predictionUsd,
      pct: Math.max(
        0,
        100 - Math.round((spotUsd / total) * 100) - Math.round((perpUsd / total) * 100)
      ),
      color: "var(--solary-green-vivid)",
    },
  ];

  const activeSegments = rawSegments.filter((s) => s.usd > 0.5);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const gapPx = activeSegments.length > 1 ? 5 : 0;

  let offsetAcc = 0;

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-[108px] w-[108px] shrink-0">
        <svg viewBox="0 0 108 108" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="54"
            cy="54"
            r={radius}
            fill="none"
            stroke="var(--solary-soft)"
            strokeWidth="10"
          />
          {activeSegments.map((seg) => {
            const frac = seg.usd / total;
            const dash = Math.max(2, frac * circumference - gapPx);
            const dashOffset = -offsetAcc;
            offsetAcc += frac * circumference;
            return (
              <circle
                key={seg.id}
                cx="54"
                cy="54"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="10"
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
          <span className="text-base font-bold tracking-tight text-[var(--solary-ink)] tabular-nums">
            {activeSegments.length}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {rawSegments.map((seg) => (
          <div key={seg.id} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate font-medium text-[var(--solary-ink-2)]">{seg.label}</span>
            </div>
            <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
              <span className="font-semibold text-[var(--solary-ink)]">
                {formatUsdCompact(seg.usd)}
              </span>
              <span className="w-8 text-right text-[11px] text-[var(--solary-ink-3)]">
                {seg.pct}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
