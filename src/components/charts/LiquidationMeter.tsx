"use client";

import { formatPrice, formatSignedPct } from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";

interface LiquidationMeterProps {
  signedDistancePct: number | null;
  absDistancePct: number | null;
  liquidationPrice?: number;
  markPrice?: number;
  variant?: "compact" | "detailed";
  locale?: AppLocale;
}

/**
 * Consumer FinTech Liquidation Safety Meter.
 * Rounded pill progress bar mapping distance-to-liquidation across 0%–40%
 * with clear 15% danger and 25% target reference marks.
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

  const pillTone = isDanger
    ? "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
    : isCaution
      ? "bg-[var(--solary-accent-soft)] text-[var(--solary-accent)]"
      : "bg-[var(--solary-green-soft)] text-[var(--solary-green)]";

  if (variant === "compact") {
    return (
      <div className="mt-1.5 flex items-center gap-2">
        <div className="relative h-1.5 w-20 overflow-hidden rounded-full bg-[var(--solary-soft)]">
          <div
            className={`h-full rounded-full transition-all ${barColor}`}
            style={{ width: `${Math.max(10, fillPct)}%` }}
          />
        </div>
        <span className="text-[11px] font-semibold text-[var(--solary-ink-2)] tabular-nums">
          Liq {formatSignedPct(signedDistancePct, 1)}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--solary-ink-2)]">
          {locale === "fr" ? "Marge de liquidation" : "Liquidation Buffer"}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${pillTone}`}
        >
          {formatSignedPct(signedDistancePct, 1)} ·{" "}
          {isDanger
            ? locale === "fr"
              ? "Critique"
              : "Danger"
            : isCaution
              ? locale === "fr"
                ? "Vigilance"
                : "Watch"
              : locale === "fr"
                ? "Sain"
                : "Healthy"}
        </span>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--solary-soft)]">
        <span
          className="absolute inset-y-0 left-[37.5%] z-10 w-[2px] bg-[var(--solary-surface)]"
          aria-hidden="true"
        />
        <span
          className="absolute inset-y-0 left-[62.5%] z-10 w-[2px] bg-[var(--solary-surface)]"
          aria-hidden="true"
        />
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.max(8, fillPct)}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-[var(--solary-ink-3)] tabular-nums">
        <span>Liq {liquidationPrice ? formatPrice(liquidationPrice) : "0%"}</span>
        <span>15%</span>
        <span>25% {locale === "fr" ? "cible" : "target"}</span>
        <span>
          {getCopy(locale).home.markLabel} {markPrice ? formatPrice(markPrice) : "40%+"}
        </span>
      </div>
    </div>
  );
}
