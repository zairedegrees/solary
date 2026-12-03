"use client";

import { formatPrice, formatSignedPct } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";

interface LiquidationMeterProps {
  signedDistancePct: number | null;
  absDistancePct: number | null;
  liquidationPrice?: number;
  markPrice?: number;
  variant?: "compact" | "detailed";
  locale?: AppLocale;
}

/**
 * Swiss vernier Liquidation Safety Meter.
 * Crisp zero-radius mechanical bar mapping distance-to-liquidation across 0%–40%
 * with explicit 15% danger and 25% target graduation ticks.
 */
export function LiquidationMeter({
  signedDistancePct,
  absDistancePct,
  liquidationPrice,
  markPrice,
  variant = "compact",
  locale = "en",
}: LiquidationMeterProps) {
  if (absDistancePct === null || signedDistancePct === null) return null;

  const clamped = Math.max(0, Math.min(40, absDistancePct));
  const fillPct = (clamped / 40) * 100;
  const isDanger = absDistancePct < 15;
  const isCaution = absDistancePct >= 15 && absDistancePct < 25;

  const barColor = isDanger
    ? "bg-[var(--solary-red-vivid)]"
    : isCaution
      ? "bg-[var(--solary-accent)]"
      : "bg-[var(--solary-green-vivid)]";

  const textTone = isDanger
    ? "text-[var(--solary-red)]"
    : isCaution
      ? "text-[var(--solary-accent)]"
      : "text-[var(--solary-green)]";

  if (variant === "compact") {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        <div className="relative h-[4px] w-20 bg-[var(--solary-soft)]">
          <span
            className="absolute inset-y-0 left-[37.5%] w-[1px] bg-[var(--solary-border)]"
            aria-hidden="true"
          />
          <div
            className={`h-full transition-all ${barColor}`}
            style={{ width: `${Math.max(8, fillPct)}%` }}
          />
        </div>
        <span className={`font-mono-num text-[10px] font-bold tracking-[0.04em] ${textTone}`}>
          LIQ {formatSignedPct(signedDistancePct, 1)}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2 border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-tech-label text-[var(--solary-ink-2)]">
          {locale === "fr" ? "MARGE LIQUIDATION" : "LIQUIDATION BUFFER"}
        </span>
        <span className={`font-mono-num text-xs font-bold ${textTone}`}>
          {formatSignedPct(signedDistancePct, 1)} ·{" "}
          {isDanger
            ? locale === "fr"
              ? "CRITIQUE"
              : "DANGER"
            : isCaution
              ? locale === "fr"
                ? "VIGILANCE"
                : "WATCH"
              : locale === "fr"
                ? "SAIN"
                : "HEALTHY"}
        </span>
      </div>

      <div className="relative h-2 w-full bg-[var(--solary-soft)]">
        <span
          className="absolute inset-y-0 left-[37.5%] z-10 w-[1.5px] bg-[var(--solary-surface)]"
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 left-[62.5%] z-10 w-[1.5px] bg-[var(--solary-surface)]"
          aria-hidden="true"
        />
        <div
          className={`h-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.max(6, fillPct)}%` }}
        />
      </div>

      <div className="font-mono-num flex items-center justify-between text-[10px] text-[var(--solary-ink-3)]">
        <span>LIQ {liquidationPrice ? formatPrice(liquidationPrice) : "0%"}</span>
        <span>15%</span>
        <span>25% {locale === "fr" ? "CIBLE" : "TARGET"}</span>
        <span>MARK {markPrice ? formatPrice(markPrice) : "40%+"}</span>
      </div>
    </div>
  );
}
