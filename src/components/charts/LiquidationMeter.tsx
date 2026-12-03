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
 * Tactile horizontal Liquidation Safety Meter.
 * Maps distance-to-liquidation onto a 0%–40% scale with clear danger (<15%),
 * caution (15%–25%), and safe (>=25%) zones so perp traders read survival margin in <0.5s.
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
      ? "bg-[var(--solary-amber-vivid)]"
      : "bg-[var(--solary-green-vivid)]";

  const textTone = isDanger
    ? "text-[var(--solary-red)]"
    : isCaution
      ? "text-[var(--solary-amber)]"
      : "text-[var(--solary-green)]";

  if (variant === "compact") {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        <div className="relative h-1.5 w-20 overflow-hidden rounded-full bg-[var(--solary-soft)]">
          {/* 15% warning threshold tick (15 / 40 = 37.5%) */}
          <span
            className="absolute inset-y-0 left-[37.5%] w-[1px] bg-[var(--solary-border)]"
            aria-hidden="true"
          />
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${Math.max(8, fillPct)}%` }}
          />
        </div>
        <span className={`font-mono-num text-[11px] font-semibold ${textTone}`}>
          Liq {formatSignedPct(signedDistancePct, 1)}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)] p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--solary-ink-2)]">
          {locale === "fr" ? "Marge avant liquidation" : "Liquidation Buffer"}
        </span>
        <span className={`font-mono-num font-bold ${textTone}`}>
          {formatSignedPct(signedDistancePct, 1)}{" "}
          <span className="font-sans text-[11px] font-medium">
            (
            {isDanger
              ? locale === "fr"
                ? "Zone critique"
                : "Danger zone"
              : isCaution
                ? locale === "fr"
                  ? "Vigilance"
                  : "Watch closely"
                : locale === "fr"
                  ? "Sain"
                  : "Healthy"}
            )
          </span>
        </span>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--solary-soft)]">
        {/* 15% and 25% reference ticks */}
        <span
          className="absolute inset-y-0 left-[37.5%] z-10 w-[1.5px] bg-[var(--solary-surface)]/80"
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 left-[62.5%] z-10 w-[1.5px] bg-[var(--solary-surface)]/80"
          aria-hidden="true"
        />
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.max(6, fillPct)}%` }}
        />
      </div>

      <div className="font-mono-num flex items-center justify-between text-[11px] text-[var(--solary-ink-3)]">
        <span>Liq {liquidationPrice ? formatPrice(liquidationPrice) : "0%"}</span>
        <span>15%</span>
        <span>25% {locale === "fr" ? "cible" : "target"}</span>
        <span>Mark {markPrice ? formatPrice(markPrice) : "40%+"}</span>
      </div>
    </div>
  );
}
