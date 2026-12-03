"use client";

import { formatUsdCompact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
import type { PortfolioVaRMetrics } from "@/types/portfolio";

interface VarDistributionChartProps {
  varMetrics: PortfolioVaRMetrics;
  locale?: AppLocale;
}

/**
 * Visualizes 24h Value at Risk (95% confidence) and Conditional VaR (worst 5% tail)
 * as a clean Gaussian-inspired tail distribution with explicit red 5% tail shading
 * and Crypto vs Prediction Markets risk attribution.
 */
export function VarDistributionChart({ varMetrics, locale = "en" }: VarDistributionChartProps) {
  // Build bell-curve coordinates from z = -3.2 to +3.2; tail cutoff at z = -1.645 (5% left tail)
  const w = 360;
  const h = 84;
  const padX = 10;
  const baseLineY = h - 16;
  const peakHeight = 56;
  const steps = 48;

  const toX = (z: number) => padX + ((z + 3.2) / 6.4) * (w - padX * 2);
  const toY = (z: number) => baseLineY - Math.exp(-0.5 * z * z) * peakHeight;

  const varZ = -1.645;
  const varX = toX(varZ);

  const fullPts: string[] = [];
  const tailPts: string[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const z = -3.2 + (i / steps) * 6.4;
    const x = toX(z).toFixed(1);
    const y = toY(z).toFixed(1);
    fullPts.push(`${i === 0 ? "M" : "L"}${x},${y}`);
    if (z <= varZ) {
      tailPts.push(`${tailPts.length === 0 ? "M" : "L"}${x},${y}`);
    }
  }
  // Close tail precisely at varZ
  tailPts.push(`L${varX.toFixed(1)},${toY(varZ).toFixed(1)}`);
  const tailArea = `${tailPts.join(" ")} L${varX.toFixed(1)},${baseLineY} L${toX(-3.2).toFixed(1)},${baseLineY} Z`;
  const fullLine = fullPts.join(" ");
  const fullArea = `${fullLine} L${toX(3.2).toFixed(1)},${baseLineY} L${toX(-3.2).toFixed(1)},${baseLineY} Z`;

  const riskTone =
    varMetrics.var95PctNw >= 15
      ? "text-[var(--solary-red)]"
      : varMetrics.var95PctNw >= 9
        ? "text-[var(--solary-amber)]"
        : "text-[var(--solary-green)]";

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--solary-ink-3)]">
            {locale === "fr"
              ? "Distribution Risque 24h · VaR 95%"
              : "24h Risk Distribution · VaR 95%"}
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className={`font-mono-num text-lg font-bold ${riskTone}`}>
              -{formatUsdCompact(varMetrics.var95Usd24h)}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[var(--solary-ink-2)]">
              ({varMetrics.var95PctNw.toFixed(1)}% NW)
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px] text-[var(--solary-ink-3)]">
            {locale === "fr" ? "CVaR (queue 5%)" : "Tail CVaR (5%)"}
          </div>
          <div className="font-mono-num text-sm font-bold text-[var(--solary-ink)]">
            -{formatUsdCompact(varMetrics.cvar95Usd24h)}
          </div>
        </div>
      </div>

      {/* Tail Distribution SVG */}
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="block h-[84px] w-full"
        role="img"
        aria-label="24h VaR 95% tail distribution"
      >
        <path d={fullArea} fill="var(--solary-ink)" fillOpacity="0.06" />
        <path d={tailArea} fill="var(--solary-red-vivid)" fillOpacity="0.28" />
        <path
          d={fullLine}
          fill="none"
          stroke="var(--solary-ink-2)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line
          x1={varX}
          y1={12}
          x2={varX}
          y2={baseLineY}
          stroke="var(--solary-red-vivid)"
          strokeWidth="1.6"
          strokeDasharray="3 2"
        />
        <line
          x1={padX}
          y1={baseLineY}
          x2={w - padX}
          y2={baseLineY}
          stroke="var(--solary-border)"
          strokeWidth="1"
        />
        <text
          x={varX - 4}
          y={10}
          textAnchor="end"
          fontSize="9.5"
          fontWeight="700"
          fill="var(--solary-red)"
        >
          5% tail · VaR
        </text>
        <text x={padX} y={h - 2} fontSize="9" fill="var(--solary-ink-3)">
          {locale === "fr" ? "Pire 1j/20" : "Worst 1-in-20"}
        </text>
        <text x={w / 2} y={h - 2} textAnchor="middle" fontSize="9" fill="var(--solary-ink-3)">
          0%
        </text>
        <text x={w - padX} y={h - 2} textAnchor="end" fontSize="9" fill="var(--solary-ink-3)">
          {locale === "fr" ? "Hausse" : "Upside"}
        </text>
      </svg>

      {/* Attribution breakdown */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-2.5 text-[11px] text-[var(--solary-ink-2)]">
        <div className="flex flex-wrap items-center gap-3 font-mono-num">
          <span>
            Crypto:{" "}
            <strong className="text-[var(--solary-ink)]">
              -{formatUsdCompact(varMetrics.cryptoVar95Usd)}
            </strong>
          </span>
          <span>
            {locale === "fr" ? "Prédictions" : "Predictions"}:{" "}
            <strong className="text-[var(--solary-ink)]">
              -{formatUsdCompact(varMetrics.predictionVar95Usd)}
            </strong>
          </span>
        </div>
        {varMetrics.diversificationBenefitUsd >= 10 && (
          <span className="font-mono-num rounded-full bg-[var(--solary-green-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-green)]">
            {locale === "fr" ? "Diversif." : "Diversif."} -
            {formatUsdCompact(varMetrics.diversificationBenefitUsd)}
          </span>
        )}
      </div>
    </div>
  );
}
