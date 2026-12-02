"use client";

import { ArrowRight, X } from "lucide-react";

import {
  formatPrice,
  formatShortDate,
  formatSignedPct,
  formatUsdCompact,
  formatUsdExact,
} from "@/lib/format";
import type {
  AnalyzedPerpPosition,
  AnalyzedPredictionPosition,
  DetailedHedgePlan,
} from "@/lib/quant";

export type SelectedPosition =
  | { kind: "perp"; position: AnalyzedPerpPosition }
  | { kind: "prediction"; position: AnalyzedPredictionPosition };

interface PositionDetailSheetProps {
  selected: SelectedPosition | null;
  contextualRemedies: DetailedHedgePlan[];
  onClose: () => void;
  onOpenProtect: (plans: DetailedHedgePlan[], initialIndex?: number) => void;
}

/**
 * Progressive-disclosure detail sheet for a clicked Perp or Prediction position.
 * Surfaces all trader-grade numbers (Mark Price, True Breakeven, Carry APR, Fee Runway,
 * signed Liq Distance, Phoenix switch payback, or Cost / Gross Payout / Max Net Profit)
 * and links ONLY to remedies strictly contextual to this exact position.
 */
export function PositionDetailSheet({
  selected,
  contextualRemedies,
  onClose,
  onOpenProtect,
}: PositionDetailSheetProps) {
  if (!selected) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] lg:items-center lg:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Position details"
        onClick={(e) => e.stopPropagation()}
        className="solary-sheet-in max-h-[88vh] w-full overflow-y-auto rounded-t-[26px] border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-5 pt-3 pb-7 lg:max-w-lg lg:rounded-3xl lg:border"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--solary-border)] lg:hidden" />

        {selected.kind === "perp"
          ? (() => {
              const p = selected.position;
              const isLong = p.side === "LONG";
              const pnlUp = p.netPnlUsd >= 0;
              const switchIndex = contextualRemedies.findIndex(
                (r) => r.kind === "phoenix_venue_switch"
              );

              return (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[var(--solary-ink-3)]">
                        <span>{p.venue === "jupiter" ? "Jupiter Perps" : "Phoenix Perps"}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {p.side}{" "}
                          {Number.isFinite(p.effectiveLeverage)
                            ? `${p.effectiveLeverage.toFixed(1)}× eff.`
                            : ""}
                        </span>
                      </div>
                      <h2 className="mt-1 text-xl font-bold tracking-tight">{p.market}</h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right tabular-nums">
                        <div
                          className={`text-lg font-bold ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdExact(p.netPnlUsd, true)}
                        </div>
                        <div className="text-xs text-[var(--solary-ink-3)]">
                          {formatSignedPct(p.roePct, 1)} ROE
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Core Perp Breakdown */}
                  <div className="divide-y divide-[var(--solary-divider)] text-sm tabular-nums">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Mark Price</span>
                      <span className="font-semibold">{formatPrice(p.markPrice)}</span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Entry → True Breakeven</span>
                      <span className="font-semibold">
                        {formatPrice(p.entryPrice)} → {formatPrice(p.trueBreakevenPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Notional Size / Collateral</span>
                      <span className="font-semibold">
                        {formatUsdCompact(p.sizeUsd)} / {formatUsdCompact(p.collateralUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Gross uPnL / Accrued Carry</span>
                      <span className="font-semibold">
                        {formatUsdExact(p.unrealizedPnlUsd, true)} /{" "}
                        <span
                          className={
                            p.accruedFeeUsd > 0
                              ? "text-[var(--solary-red)]"
                              : "text-[var(--solary-green)]"
                          }
                        >
                          {p.accruedFeeUsd > 0
                            ? `-${formatUsdExact(p.accruedFeeUsd)}`
                            : `+${formatUsdExact(Math.abs(p.accruedFeeUsd))}`}
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">
                        Carry Rate &amp; Daily Bleed
                      </span>
                      <span
                        className={`font-semibold ${
                          p.dailyCarryUsd > 0
                            ? "text-[var(--solary-red)]"
                            : "text-[var(--solary-green)]"
                        }`}
                      >
                        {p.carryAprPct.toFixed(1)}% APR ·{" "}
                        {p.dailyCarryUsd > 0
                          ? `-${formatUsdExact(p.dailyCarryUsd)}/d`
                          : `+${formatUsdExact(Math.abs(p.dailyCarryUsd))}/d`}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Fee Runway (flat price)</span>
                      <span className="font-semibold">
                        {p.feeRunwayDays !== null
                          ? `${Math.round(p.feeRunwayDays)} days`
                          : "Earning funding"}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Liquidation Price</span>
                      <span
                        className={`font-semibold ${
                          p.absDistanceToLiqPct !== null && p.absDistanceToLiqPct < 15
                            ? "text-[var(--solary-red)]"
                            : "text-[var(--solary-green)]"
                        }`}
                      >
                        {p.liquidationPrice > 0 && p.signedDistanceToLiqPct !== null
                          ? `${formatPrice(p.liquidationPrice)} (${formatSignedPct(p.signedDistanceToLiqPct, 1)})`
                          : "—"}
                      </span>
                    </div>
                    {p.marginTopUpTo25PctUsd > 0 && (
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          Margin Top-Up to 25% buffer
                        </span>
                        <span className="font-semibold">
                          +{formatUsdCompact(p.marginTopUpTo25PctUsd)} USDC
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Clickable Phoenix Venue Arbitrage Callout */}
                  {p.venueArbitrage?.isWorthSwitching && p.venueArbitrage.paybackDays !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProtect(contextualRemedies, switchIndex >= 0 ? switchIndex : 0);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[var(--solary-green-soft)] px-4 py-3.5 text-left text-xs text-[var(--solary-green)] transition-opacity hover:opacity-90"
                    >
                      <div className="leading-relaxed">
                        <strong>Carry savings detected:</strong> switching to{" "}
                        <strong>
                          {p.venueArbitrage.alternativeVenue === "phoenix"
                            ? "Phoenix Perps"
                            : "Jupiter Perps"}
                        </strong>{" "}
                        saves{" "}
                        <strong>{formatUsdCompact(p.venueArbitrage.monthlySavingsUsd)}/mo</strong>{" "}
                        (switch fees pay back in{" "}
                        <strong>{p.venueArbitrage.paybackDays.toFixed(1)} days</strong>).
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  )}

                  {contextualRemedies.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProtect(contextualRemedies, 0);
                      }}
                      className="w-full rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90"
                    >
                      Protect {p.market}
                    </button>
                  )}
                </div>
              );
            })()
          : (() => {
              const pr = selected.position;
              const isOpen = pr.status === "open";
              const pnlUp = pr.truePnlUsd >= 0;

              return (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[var(--solary-ink-3)]">
                        <span>{pr.venue === "world" ? "World.xyz" : "Jupiter Prediction"}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold ${
                            pr.outcome === "YES"
                              ? "text-[var(--solary-green)]"
                              : "text-[var(--solary-red)]"
                          }`}
                        >
                          {pr.outcome}
                        </span>
                        <span>·</span>
                        <span>
                          {isOpen ? `Resolves ${formatShortDate(pr.resolutionDateIso)}` : "Expired"}
                        </span>
                      </div>
                      <h2 className="mt-1 text-lg font-bold leading-snug tracking-tight">
                        {pr.question}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--solary-divider)] text-sm tabular-nums">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">True Net PnL</span>
                      <span
                        className={`font-semibold ${
                          pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                        }`}
                      >
                        {formatUsdExact(pr.truePnlUsd, true)} ({formatSignedPct(pr.roiPct, 1)})
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Shares / Cost Basis</span>
                      <span className="font-semibold">
                        {pr.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} ·{" "}
                        {formatUsdExact(pr.costBasisUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Avg Entry → Current Mark</span>
                      <span className="font-semibold">
                        {formatPrice(pr.avgEntryPrice)} → {formatPrice(pr.markPrice)}
                      </span>
                    </div>
                    {isOpen ? (
                      <>
                        <div className="flex justify-between py-2.5">
                          <span className="text-[var(--solary-ink-2)]">
                            Gross Payout / Max Net Profit
                          </span>
                          <span className="font-semibold text-[var(--solary-green)]">
                            {formatUsdCompact(pr.grossMaxPayoutUsd)} /{" "}
                            {formatUsdCompact(pr.maxNetProfitUsd, true)} (
                            {pr.riskRewardRatio.toFixed(1)}
                            ×)
                          </span>
                        </div>
                        {pr.marketSpreadPct !== null && (
                          <div className="flex justify-between py-2.5">
                            <span className="text-[var(--solary-ink-2)]">Market Spread</span>
                            <span className="font-semibold">{pr.marketSpreadPct.toFixed(1)}%</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="py-3 text-xs text-[var(--solary-red)]">
                        Settled at $0.00 (unredeemed losing position — included in your True PnL).
                      </div>
                    )}
                  </div>

                  {isOpen && contextualRemedies.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProtect(contextualRemedies, 0);
                      }}
                      className="w-full rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90"
                    >
                      Take Profit or Hedge
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full rounded-full bg-[var(--solary-soft)] py-3.5 text-sm font-semibold text-[var(--solary-ink)]"
                    >
                      Close
                    </button>
                  )}
                </div>
              );
            })()}
      </div>
    </div>
  );
}
