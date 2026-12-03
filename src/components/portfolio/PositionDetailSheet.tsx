"use client";

import { ArrowRight, Shield, X } from "lucide-react";

import { LiquidationMeter } from "@/components/charts/LiquidationMeter";
import {
  formatPrice,
  formatShortDate,
  formatSignedPct,
  formatUsdCompact,
  formatUsdExact,
} from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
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
  locale?: AppLocale;
  onClose: () => void;
  onOpenProtect: (plans: DetailedHedgePlan[], initialIndex?: number) => void;
}

/**
 * Progressive-disclosure detail sheet for a clicked Perp or Prediction position.
 * Surfaces trader-grade numbers with a visual Liquidation Safety Meter, side-by-side
 * Jupiter vs Phoenix APR comparison, and strictly contextual remedies.
 */
export function PositionDetailSheet({
  selected,
  contextualRemedies,
  locale = "en",
  onClose,
  onOpenProtect,
}: PositionDetailSheetProps) {
  if (!selected) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs lg:items-center lg:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Position details"
        onClick={(e) => e.stopPropagation()}
        className="solary-sheet-in max-h-[88vh] w-full overflow-y-auto rounded-t-[28px] border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-5 pt-3 pb-7 lg:max-w-lg lg:rounded-3xl lg:border"
      >
        <div className="mx-auto mb-4 h-1 w-11 rounded-full bg-[var(--solary-border)] lg:hidden" />

        {selected.kind === "perp"
          ? (() => {
              const p = selected.position;
              const isLong = p.side === "LONG";
              const pnlUp = p.netPnlUsd >= 0;
              const switchIndex = contextualRemedies.findIndex(
                (r) => r.kind === "phoenix_venue_switch"
              );

              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`font-mono-num flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold ${
                          isLong
                            ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                            : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                        }`}
                      >
                        {p.asset}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-[var(--solary-ink-3)]">
                          <span>{p.venue === "jupiter" ? "Jupiter Perps" : "Phoenix Perps"}</span>
                          <span>·</span>
                          <span
                            className={`font-mono-num font-bold ${
                              isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                            }`}
                          >
                            {p.side}{" "}
                            {Number.isFinite(p.effectiveLeverage)
                              ? `${p.effectiveLeverage.toFixed(1)}×`
                              : ""}
                          </span>
                        </div>
                        <h2 className="mt-0.5 text-xl font-extrabold tracking-tight">{p.market}</h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="font-mono-num text-right">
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
                        className="solary-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Detailed Liquidation Safety Meter */}
                  <LiquidationMeter
                    signedDistancePct={p.signedDistanceToLiqPct}
                    absDistancePct={p.absDistanceToLiqPct}
                    liquidationPrice={p.liquidationPrice}
                    markPrice={p.markPrice}
                    variant="detailed"
                    locale={locale}
                  />

                  {/* Core Perp Breakdown */}
                  <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)]/50 px-4 text-sm">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">
                        {locale === "fr" ? "Prix Mark" : "Mark Price"}
                      </span>
                      <span className="font-mono-num font-semibold">
                        {formatPrice(p.markPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">
                        {locale === "fr" ? "Entrée → Breakeven réel" : "Entry → True Breakeven"}
                      </span>
                      <span className="font-mono-num font-semibold">
                        {formatPrice(p.entryPrice)} → {formatPrice(p.trueBreakevenPrice)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">
                        {locale === "fr" ? "Notionnel / Collatéral" : "Notional / Collateral"}
                      </span>
                      <span className="font-mono-num font-semibold">
                        {formatUsdCompact(p.sizeUsd)} / {formatUsdCompact(p.collateralUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">
                        {locale === "fr"
                          ? "uPnL brut / Frais cumulés"
                          : "Gross uPnL / Accrued Carry"}
                      </span>
                      <span className="font-mono-num font-semibold">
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
                        {locale === "fr" ? "Taux Carry & Coût/jour" : "Carry Rate & Daily Bleed"}
                      </span>
                      <span
                        className={`font-mono-num font-semibold ${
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
                      <span className="text-[var(--solary-ink-2)]">
                        {locale === "fr"
                          ? "Autonomie frais (prix plat)"
                          : "Fee Runway (flat price)"}
                      </span>
                      <span className="font-mono-num font-semibold">
                        {p.feeRunwayDays !== null
                          ? `${Math.round(p.feeRunwayDays)} ${locale === "fr" ? "jours" : "days"}`
                          : locale === "fr"
                            ? "Funding perçu"
                            : "Earning funding"}
                      </span>
                    </div>
                    {p.marginTopUpTo25PctUsd > 0 && (
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr"
                            ? "Ajout marge cible 25%"
                            : "Margin Top-Up to 25% buffer"}
                        </span>
                        <span className="font-mono-num font-bold text-[var(--solary-amber)]">
                          +{formatUsdCompact(p.marginTopUpTo25PctUsd)} USDC
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Visual Cross-Venue Carry Spread Card (Jupiter vs Phoenix) */}
                  {p.venueArbitrage?.isWorthSwitching && p.venueArbitrage.paybackDays !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProtect(contextualRemedies, switchIndex >= 0 ? switchIndex : 0);
                      }}
                      className="solary-press w-full space-y-2.5 rounded-2xl border border-[var(--solary-green)]/25 bg-[var(--solary-green-soft)] p-4 text-left text-xs text-[var(--solary-green)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">
                          {locale === "fr"
                            ? "Économies de Carry détectées"
                            : "Carry Alpha Detected"}
                        </span>
                        <span className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[var(--solary-green)]/15 px-2 py-0.5 text-[11px] font-extrabold">
                          {locale === "fr" ? "Économise" : "Save"}{" "}
                          {formatUsdCompact(p.venueArbitrage.monthlySavingsUsd)}/mo
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>

                      <div className="font-mono-num grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-xl bg-[var(--solary-surface)]/80 px-2.5 py-2 text-[var(--solary-ink)]">
                          <span className="block text-[10px] text-[var(--solary-ink-3)]">
                            {p.venue === "jupiter" ? "Jupiter (current)" : "Phoenix (current)"}
                          </span>
                          <strong className="text-sm text-[var(--solary-red)]">
                            {p.venueArbitrage.currentAprPct.toFixed(1)}% APR
                          </strong>
                        </div>
                        <div className="rounded-xl bg-[var(--solary-surface)]/80 px-2.5 py-2 text-[var(--solary-ink)]">
                          <span className="block text-[10px] text-[var(--solary-ink-3)]">
                            {p.venueArbitrage.alternativeVenue === "phoenix"
                              ? "Phoenix Perps"
                              : "Jupiter Perps"}
                          </span>
                          <strong className="text-sm text-[var(--solary-green)]">
                            {p.venueArbitrage.alternativeAprPct.toFixed(1)}% APR
                          </strong>
                        </div>
                      </div>

                      <div className="text-[11px] opacity-90">
                        {locale === "fr"
                          ? `Frais de switch amortis en ${p.venueArbitrage.paybackDays.toFixed(1)} jours.`
                          : `Switch friction pays back in ${p.venueArbitrage.paybackDays.toFixed(1)} days.`}
                      </div>
                    </button>
                  )}

                  {contextualRemedies.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProtect(contextualRemedies, 0);
                      }}
                      className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-bold text-[var(--solary-on-ink)] hover:opacity-90"
                    >
                      <Shield className="h-4 w-4 text-[#F59E0B]" />
                      <span>
                        {locale === "fr" ? `Protéger ${p.market}` : `Protect ${p.market}`}
                      </span>
                    </button>
                  )}
                </div>
              );
            })()
          : (() => {
              const pr = selected.position;
              const isOpen = pr.status === "open";
              const pnlUp = pr.truePnlUsd >= 0;
              const probPct = Math.round(Math.max(0, Math.min(1, pr.markPrice)) * 100);

              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[var(--solary-ink-3)]">
                        <span>{pr.venue === "world" ? "World.xyz" : "Jupiter Prediction"}</span>
                        <span>·</span>
                        <span
                          className={`font-mono-num font-bold ${
                            pr.outcome === "YES"
                              ? "text-[var(--solary-green)]"
                              : "text-[var(--solary-red)]"
                          }`}
                        >
                          {pr.outcome}
                        </span>
                        <span>·</span>
                        <span>{isOpen ? formatShortDate(pr.resolutionDateIso) : "Expired"}</span>
                      </div>
                      <h2 className="mt-1 text-lg font-extrabold leading-snug tracking-tight">
                        {pr.question}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="solary-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Implied Market Probability Bar */}
                  {isOpen && (
                    <div className="space-y-1.5 rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)] p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Probabilité implicite" : "Live Implied Odds"}
                        </span>
                        <span className="font-mono-num font-bold text-[var(--solary-ink)]">
                          {probPct}% {pr.outcome}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--solary-soft)]">
                        <div
                          className={`h-full rounded-full ${
                            pr.outcome === "YES"
                              ? "bg-[var(--solary-green-vivid)]"
                              : "bg-[var(--solary-red-vivid)]"
                          }`}
                          style={{ width: `${Math.max(4, probPct)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-divider)] bg-[var(--solary-ground)]/50 px-4 text-sm">
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">True Net PnL</span>
                      <span
                        className={`font-mono-num font-bold ${
                          pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                        }`}
                      >
                        {formatUsdExact(pr.truePnlUsd, true)} ({formatSignedPct(pr.roiPct, 1)})
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Shares / Cost Basis</span>
                      <span className="font-mono-num font-semibold">
                        {pr.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} ·{" "}
                        {formatUsdExact(pr.costBasisUsd)}
                      </span>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <span className="text-[var(--solary-ink-2)]">Avg Entry → Mark</span>
                      <span className="font-mono-num font-semibold">
                        {formatPrice(pr.avgEntryPrice)} → {formatPrice(pr.markPrice)}
                      </span>
                    </div>
                    {isOpen ? (
                      <>
                        <div className="flex justify-between py-2.5">
                          <span className="text-[var(--solary-ink-2)]">Gross Payout / Max Net</span>
                          <span className="font-mono-num font-bold text-[var(--solary-green)]">
                            {formatUsdCompact(pr.grossMaxPayoutUsd)} /{" "}
                            {formatUsdCompact(pr.maxNetProfitUsd, true)} (
                            {pr.riskRewardRatio.toFixed(1)}×)
                          </span>
                        </div>
                        {pr.marketSpreadPct !== null && (
                          <div className="flex justify-between py-2.5">
                            <span className="text-[var(--solary-ink-2)]">Market Spread</span>
                            <span className="font-mono-num font-semibold">
                              {pr.marketSpreadPct.toFixed(1)}%
                            </span>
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
                      className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-bold text-[var(--solary-on-ink)] hover:opacity-90"
                    >
                      <Shield className="h-4 w-4 text-[#F59E0B]" />
                      <span>
                        {locale === "fr" ? "Sécuriser ou Hedger" : "Take Profit or Hedge"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="solary-press w-full rounded-full bg-[var(--solary-soft)] py-3.5 text-sm font-semibold text-[var(--solary-ink)]"
                    >
                      {locale === "fr" ? "Fermer" : "Close"}
                    </button>
                  )}
                </div>
              );
            })()}
      </div>
    </div>
  );
}
