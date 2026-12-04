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
import { getCopy, type AppLocale } from "@/lib/i18n";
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
    <div className="rounded-xl border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3 py-2 text-xs shadow-md tabular-nums">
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
      <div className="mt-0.5 text-[11px] text-[var(--solary-ink-3)]">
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
 * built with Recharts. Cobalt Blue represents the 95% normal distribution and Coral Red
 * isolates the 5% left-tail risk zone with hoverable dollar P&L tooltips.
 */
export function VarDistributionChart({ varMetrics, locale = "en" }: VarDistributionChartProps) {
  const copy = getCopy(locale).simulate;
  const { points, minPnl, maxPnl, varLineX } = useMemo(() => {
    const effectiveVar = Math.max(10, varMetrics.var95Usd24h);
    const sigma = effectiveVar / Math.abs(VAR_Z);

    // POURQUOI: Inclure exactement le point z = -1.645 dans les deux séries permet une jonction
    // nette sans écart visuel entre la zone Bleu Cobalt (95%) et la queue Rouge Trading (5%).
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
    <div className="space-y-3 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-[var(--solary-ink-2)]">
            {locale === "fr" ? "Distribution 24h · VaR 95%" : "24h Risk Distribution · VaR 95%"}
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className={`text-xl font-bold tracking-tight ${riskTone}`}>
              {formatUsdCompact(-varMetrics.var95Usd24h)}
            </span>
            <span className="text-xs font-medium text-[var(--solary-ink-3)]">
              {copy.pctOfPortfolio(varMetrics.var95PctNw.toFixed(1))}
            </span>
          </div>
        </div>

        <div className="text-right tabular-nums">
          <div className="text-xs font-medium text-[var(--solary-ink-3)]">
            {locale === "fr" ? "CVaR (queue 5%)" : "Tail CVaR (5%)"}
          </div>
          <div className="mt-0.5 text-base font-bold text-[var(--solary-ink)]">
            {formatUsdCompact(-varMetrics.cvar95Usd24h)}
          </div>
        </div>
      </div>

      <div className="h-[112px] w-full" role="img" aria-label={copy.varChartAria}>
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
                <stop offset="0%" stopColor="var(--solary-red-vivid)" stopOpacity={0.34} />
                <stop offset="100%" stopColor="var(--solary-red-vivid)" stopOpacity={0.05} />
              </linearGradient>
            </defs>

            <XAxis
              dataKey="pnlUsd"
              type="number"
              domain={[minPnl, maxPnl]}
              ticks={[minPnl, varLineX, 0, maxPnl]}
              tickFormatter={(v: number) => (v === 0 ? "0" : formatUsdCompact(v, v > 0))}
              tick={{
                fontSize: 10,
                fill: "var(--solary-ink-3)",
                fontFamily: "var(--font-solary-sans), sans-serif",
              }}
              axisLine={{ stroke: "var(--solary-border)" }}
              tickLine={false}
            />
            <YAxis hide domain={[0, 108]} />

            <Tooltip
              content={<VarTooltipContent locale={locale} />}
              cursor={{
                stroke: "var(--solary-ink-3)",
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
                value: copy.varLine,
                position: "insideTopLeft",
                fill: "var(--solary-red)",
                fontSize: 10,
                fontFamily: "var(--font-solary-sans), sans-serif",
                fontWeight: 600,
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

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-2.5 text-xs text-[var(--solary-ink-2)] tabular-nums">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Crypto:{" "}
            <strong className="font-semibold text-[var(--solary-ink)]">
              {formatUsdCompact(-varMetrics.cryptoVar95Usd)}
            </strong>
          </span>
          <span>
            {locale === "fr" ? "Prédictions" : "Predictions"}:{" "}
            <strong className="font-semibold text-[var(--solary-ink)]">
              {formatUsdCompact(-varMetrics.predictionVar95Usd)}
            </strong>
          </span>
        </div>
        {varMetrics.diversificationBenefitUsd >= 10 && (
          <span className="rounded-full bg-[var(--solary-green-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-green)]">
            Diversification -{formatUsdCompact(varMetrics.diversificationBenefitUsd)}
          </span>
        )}
      </div>
    </div>
  );
}
