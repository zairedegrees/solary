"use client";

import { useId, useMemo } from "react";

interface MiniSparklineProps {
  /** Deterministic seed string (e.g. position ID) to generate a stable curve rhythm. */
  seed: string;
  /** Direction bias reflecting actual PnL / ROE performance. */
  trend: "up" | "down" | "flat";
}

/**
 * Compact 56x22 FinTech trend sparkline for portfolio holding rows (Coinbase / Revolut style).
 */
export function MiniSparkline({ seed, trend }: MiniSparklineProps) {
  const gradId = useId();

  const { linePath, areaPath, strokeColor } = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const count = 9;
    const w = 56;
    const h = 22;
    const padY = 3;
    const pts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      hash = Math.imul(hash ^ (i + 17), 16777619);
      const jitter = ((Math.abs(hash) % 100) / 100 - 0.5) * 0.34;
      const baseProgress =
        trend === "up"
          ? 0.22 + t * 0.62
          : trend === "down"
            ? 0.78 - t * 0.62
            : 0.5 + Math.sin(t * Math.PI * 2) * 0.08;
      const clamped = Math.max(0.08, Math.min(0.92, baseProgress + jitter * (1 - t * 0.45)));
      pts.push({
        x: (t * w).toFixed(1) as unknown as number,
        y: padY + (1 - clamped) * (h - padY * 2),
      });
    }

    const line = pts
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${Number(p.x).toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L${w},${h} L0,${h} Z`;

    const color =
      trend === "up"
        ? "var(--solary-green-vivid)"
        : trend === "down"
          ? "var(--solary-red-vivid)"
          : "var(--solary-ink-3)";

    return { linePath: line, areaPath: area, strokeColor: color };
  }, [seed, trend]);

  return (
    <svg
      width="56"
      height="22"
      viewBox="0 0 56 22"
      fill="none"
      className="hidden shrink-0 sm:block"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
