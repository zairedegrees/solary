"use client";

import { useEffect, useRef, useState } from "react";

interface RollingNumberProps {
  value: number;
  formatter: (v: number) => string;
  className?: string;
}

/**
 * Smooth 60fps interpolated financial readout (inspired by Teenage Engineering / Robinhood).
 * Interpolates numeric transitions quickly (~140ms ease-out) without DOM thrashing and
 * respects `prefers-reduced-motion` (and jsdom test environments) by snapping immediately.
 */
export function RollingNumber({ value, formatter, className }: RollingNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.005) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || typeof requestAnimationFrame !== "function") {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const durationMs = 150;
    const startMs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startMs;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for crisp mechanical settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className={className}>{formatter(displayValue)}</span>;
}
