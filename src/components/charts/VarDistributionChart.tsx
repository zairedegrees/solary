"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatUsdCompact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
import type { PortfolioVaRMetrics } from "@/types/portfolio";

interface VarDistributionChartProps {
  varMetrics: PortfolioVaRMetrics;
  locale?: AppLocale;
}

interface VarPoint {
  z: number;
  pnlUsd: number;
  safeDensity: number | null;
  tailDensity: number | null;
  isTail: boolean;
}

const VAR_Z = -1.645;

function VarTooltipContent({
  active,
  payload,
  locale,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: VarPoint }>;
  locale: AppLocale;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="font-mono-num border border-[var(--solary-border)] bg-[var(--solary-surface-elevated)] px-2.5 py-2 text-[11px] shadow-none">
      <div
        className={`font-bold ${
          pt.isTail
            ? "text-[var(--solary-red)]"
            : pt.pnlUsd >= 0
              ? "text-[var(--solary-green)]"
              : "text-[var(--solary-ink)]"
        }`}
      >
        {formatUsdCompact(pt.pnlUsd, true)}
      </div>
      <div className="mt-0.5 text-[10px] text-[var(--solary-ink-3)]">
        {pt.isTail
          ? locale === "fr"
            ? "Queue de risque 5% (pire 1j/20)"
            : "5% tail risk zone (worst 1-in-20)"
          : locale === "fr"
            ? "Plage normale 24h (95%)"
            : "95% normal 24h range"}
      </div>
    </div>
  );
}

/**
 * Interactive 24h Value at Risk (95% confidence) & Conditional VaR tail distribution
 * built with Recharts. Deep Teal represents the 95% normal distribution and Trading Red
 * isolates the 5% left-tail risk zone with hoverable dollar P&L tooltips.
 */
export function VarDistributionChart({ varMetrics, locale = "en" }: VarDistributionChartProps) {
  const { points, minPnl, maxPnl, varLineX } = useMemo(() => {
    const effectiveVar = Math.max(10, varMetrics.var95Usd24h);
    const sigma = effectiveVar / Math.abs(VAR_Z);

    // POURQUOI: Inclure exactement le point z = -1.645 dans les deux séries permet une jonction
    // nette sans écart visuel entre la zone Deep Teal (95%) et la queue Trading Red (5%).
    const zGrid: number[] = [];
    for (let i = 0; i <= 48; i += 1) {
      zGrid.push(-3.0 + (i / 48) * 6.0);
    }
    if (!zGrid.some((z) => Math.abs(z - VAR_Z) < 0.01)) {
      zGrid.push(VAR_Z);
      zGrid.sort((a, b) => a - b);
    }

    const built: VarPoint[] = zGrid.map((z) => {
      const density = Number((Math.exp(-0.5 * z * z) * 100).toFixed(2));
      const pnlUsd = Math.round(z * sigma);
      const isSeam = Math.abs(z - VAR_Z) < 0.01;
      const isTail = z < VAR_Z;
      return {
        z,
        pnlUsd,
        tailDensity: isTail || isSeam ? density : null,
        safeDensity: !isTail || isSeam ? density : null,
        isTail: isTail || isSeam,
      };
    });

    return {
      points: built,
      minPnl: Math.round(-3.0 * sigma),
      maxPnl: Math.round(3.0 * sigma),
      varLineX: Math.round(VAR_Z * sigma),
    };
  }, [varMetrics.var95Usd24h]);

  const riskTone =
    varMetrics.var95PctNw >= 15
      ? "text-[var(--solary-red)]"
      : varMetrics.var95PctNw >= 9
        ? "text-[var(--solary-accent)]"
        : "text-[var(--solary-green)]";

  return (
    <div className="space-y-3 border border-[var(--solary-border)] bg-[var(--solary-ground)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-tech-label text-[var(--solary-ink-3)]">
            {locale === "fr" ? "DISTRIBUTION 24H · VAR 95%" : "24H DISTRIBUTION · VAR 95%"}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`font-mono-num text-xl font-bold ${riskTone}`}>
              -{formatUsdCompact(varMetrics.var95Usd24h)}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[var(--solary-ink-2)]">
              ({varMetrics.var95PctNw.toFixed(1)}% NW)
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="font-tech-label text-[var(--solary-ink-3)]">
            {locale === "fr" ? "CVAR (QUEUE 5%)" : "TAIL CVAR (5%)"}
          </div>
          <div className="font-mono-num mt-1 text-base font-bold text-[var(--solary-ink)]">
            -{formatUsdCompact(varMetrics.cvar95Usd24h)}
          </div>
        </div>
      </div>

      <div
        className="h-[112px] w-full"
        role="img"
        aria-label="24h VaR 95% interactive tail distribution"
      >
        <ResponsiveContainer
          width="100%"
          height={112}
          initialDimension={{ width: 360, height: 112 }}
        >
          <AreaChart data={points} margin={{ top: 14, right: 6, left: 6, bottom: 0 }}>
            <defs>
              <linearGradient id="solaryVarSafeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="solaryVarTailFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--solary-red-vivid)" stopOpacity={0.38} />
                <stop offset="100%" stopColor="var(--solary-red-vivid)" stopOpacity={0.08} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="pnlUsd"
              type="number"
              domain={[minPnl, maxPnl]}
              ticks={[minPnl, varLineX, 0, maxPnl]}
              tickFormatter={(v: number) => (v === 0 ? "0" : formatUsdCompact(v, v > 0))}
              tick={{
                fontSize: 9.5,
                fill: "var(--solary-ink-3)",
                fontFamily: "var(--font-solary-mono), monospace",
              }}
              axisLine={{ stroke: "var(--solary-border)" }}
              tickLine={false}
            />
            <YAxis hide domain={[0, 108]} />

            <Tooltip
              content={<VarTooltipContent locale={locale} />}
              cursor={{
                stroke: "var(--solary-ink-2)",
                strokeWidth: 1,
                strokeDasharray: "2 2",
              }}
            />

            <ReferenceLine
              x={varLineX}
              stroke="var(--solary-red-vivid)"
              strokeDasharray="3 3"
              strokeWidth={1.5}
              label={{
                value: "5% VaR",
                position: "insideTopLeft",
                fill: "var(--solary-red)",
                fontSize: 9,
                fontFamily: "var(--font-solary-mono), monospace",
                fontWeight: 700,
              }}
            />

            <Area
              type="monotone"
              dataKey="safeDensity"
              stroke="var(--solary-accent)"
              strokeWidth={2}
              fill="url(#solaryVarSafeFill)"
              isAnimationActive={false}
              connectNulls
            />
            <Area
              type="monotone"
              dataKey="tailDensity"
              stroke="var(--solary-red-vivid)"
              strokeWidth={2}
              fill="url(#solaryVarTailFill)"
              isAnimationActive={false}
              connectNulls
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-2.5 text-[11px] text-[var(--solary-ink-2)]">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            CRYPTO:{" "}
            <strong className="text-[var(--solary-ink)]">
              -{formatUsdCompact(varMetrics.cryptoVar95Usd)}
            </strong>
          </span>
          <span>
            {locale === "fr" ? "PRÉDICTIONS" : "PREDICTIONS"}:{" "}
            <strong className="text-[var(--solary-ink)]">
              -{formatUsdCompact(varMetrics.predictionVar95Usd)}
            </strong>
          </span>
        </div>
        {varMetrics.diversificationBenefitUsd >= 10 && (
          <span className="bg-[var(--solary-green-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--solary-green)]">
            DIVERSIF. -{formatUsdCompact(varMetrics.diversificationBenefitUsd)}
          </span>
        )}
      </div>
    </div>
  );
}
