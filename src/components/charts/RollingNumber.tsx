"use client";

import NumberFlow, { NumberFlowGroup, type Format } from "@number-flow/react";
import { useEffect, useState } from "react";

interface RollingNumberProps {
  /** Numeric value to display and smoothly roll toward on change. */
  value: number;
  /** Deterministic string formatter used during SSR and non-WAAPI environments. */
  formatter: (v: number) => string;
  /** Optional Intl.NumberFormat override (if provided, disables split muted-cents styling). */
  format?: Format;
  className?: string;
}

const WHOLE_USD_FORMAT: Format = {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
};

const CENTS_FORMAT: Format = {
  minimumIntegerDigits: 2,
  maximumFractionDigits: 0,
};

const TIMING = {
  transform: { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  spin: { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  opacity: { duration: 180, easing: "ease-out" },
} as const;

/**
 * Neo-Bank mechanical odometer readout powered by `@number-flow/react`.
 * Renders whole dollars at full display weight and cents (`.54`) in refined muted weight
 * (Revolut / Stripe / Wise style) while falling back cleanly on SSR and jsdom.
 */
export function RollingNumber({ value, formatter, format, className }: RollingNumberProps) {
  const [odometerReady, setOdometerReady] = useState(false);

  useEffect(() => {
    // POURQUOI: NumberFlow utilise un CustomElement + WAAPI (absents de SSR et jsdom).
    // Activer l'odomètre après montage garantit zéro hydration mismatch et des tests Vitest stables.
    const supported =
      typeof window !== "undefined" &&
      "customElements" in window &&
      typeof HTMLElement !== "undefined" &&
      typeof HTMLElement.prototype.animate === "function";
    if (supported) {
      setOdometerReady(true);
    }
  }, []);

  if (!Number.isFinite(value)) {
    return <span className={className}>{formatter(value)}</span>;
  }

  if (!odometerReady) {
    const formatted = formatter(value);
    const dotIdx = !format ? formatted.lastIndexOf(".") : -1;
    if (dotIdx > 0) {
      return (
        <span className={`font-display ${className ?? ""}`}>
          {formatted.slice(0, dotIdx)}
          <span className="text-[0.66em] font-medium text-[var(--solary-ink-3)]">
            {formatted.slice(dotIdx)}
          </span>
        </span>
      );
    }
    return <span className={`font-display ${className ?? ""}`}>{formatted}</span>;
  }

  if (format) {
    return (
      <NumberFlow
        value={value}
        locales="en-US"
        format={format}
        transformTiming={TIMING.transform}
        spinTiming={TIMING.spin}
        opacityTiming={TIMING.opacity}
        className={`font-display ${className ?? ""}`}
      />
    );
  }

  // POURQUOI: Arrondir d'abord en centimes entiers évite tout débordement de type `$17,823.100`.
  const roundedCents = Math.round(Math.abs(value) * 100);
  const sign = value < 0 && roundedCents > 0 ? -1 : 1;
  const wholeDollars = sign * Math.floor(roundedCents / 100);
  const cents = roundedCents % 100;

  return (
    <NumberFlowGroup>
      <span className={`font-display inline-flex items-baseline ${className ?? ""}`}>
        <NumberFlow
          value={wholeDollars}
          locales="en-US"
          format={WHOLE_USD_FORMAT}
          transformTiming={TIMING.transform}
          spinTiming={TIMING.spin}
          opacityTiming={TIMING.opacity}
        />
        <NumberFlow
          value={cents}
          locales="en-US"
          prefix="."
          format={CENTS_FORMAT}
          transformTiming={TIMING.transform}
          spinTiming={TIMING.spin}
          opacityTiming={TIMING.opacity}
          className="text-[0.66em] font-medium text-[var(--solary-ink-3)]"
        />
      </span>
    </NumberFlowGroup>
  );
}
