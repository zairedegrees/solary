"use client";

import NumberFlow, { type Format } from "@number-flow/react";
import { useEffect, useState } from "react";

interface RollingNumberProps {
  /** Numeric value to display and smoothly roll toward on change. */
  value: number;
  /** Deterministic string formatter used during SSR and non-WAAPI environments. */
  formatter: (v: number) => string;
  /** Optional Intl.NumberFormat specification passed to NumberFlow (defaults to exact USD). */
  format?: Format;
  className?: string;
}

const DEFAULT_USD_FORMAT: Format = {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
};

/**
 * Mechanical odometer financial readout powered by `@number-flow/react`.
 * Falls back cleanly to deterministic formatted text on SSR and jsdom test runners
 * where CustomElements / Web Animations API are unavailable.
 */
export function RollingNumber({
  value,
  formatter,
  format = DEFAULT_USD_FORMAT,
  className,
}: RollingNumberProps) {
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

  if (!odometerReady || !Number.isFinite(value)) {
    return <span className={className}>{formatter(value)}</span>;
  }

  return (
    <NumberFlow
      value={value}
      locales="en-US"
      format={format}
      transformTiming={{ duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      spinTiming={{ duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      opacityTiming={{ duration: 180, easing: "ease-out" }}
      className={className}
    />
  );
}
