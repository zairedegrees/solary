"use client";

import { ArrowRight, Shield, X } from "lucide-react";

import { LiquidationMeter } from "@/components/charts/LiquidationMeter";
import { SolaryDrawer } from "@/components/ui/SolaryDrawer";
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
 * Swiss Instrument progressive-disclosure inspection drawer for Perp & Prediction positions.
 * Powered by Vaul (`SolaryDrawer`) for native swipe-to-dismiss on mobile and centered 1px modal on desktop.
 */
export function PositionDetailSheet({
  selected,
  contextualRemedies,
  locale = "en",
  onClose,
  onOpenProtect,
}: PositionDetailSheetProps) {
  const title =
    selected?.kind === "perp"
      ? `${selected.position.market} position details`
      : selected?.kind === "prediction"
        ? selected.position.question
        : "Position details";

  return (
    <SolaryDrawer
      open={Boolean(selected)}
      onClose={onClose}
      title={title}
      description="Inspect liquidation distance, carry costs, venue arbitrage, and contextual hedges."
    >
      {selected && (
        <div className="px-5 pt-4 pb-7">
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
                    <div className="flex items-start justify-between gap-3 border-b border-[var(--solary-border)] pb-4">
                      <div>
                        <div className="font-mono-num flex items-center gap-2 text-[11px] text-[var(--solary-ink-3)]">
                          <span>{p.venue === "jupiter" ? "Jupiter Perps" : "Phoenix Perps"}</span>
                          <span>·</span>
                          <span
                            className={`font-semibold ${
                              isLong ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                            }`}
                          >
                            {p.side}{" "}
                            {Number.isFinite(p.effectiveLeverage)
                              ? `${p.effectiveLeverage.toFixed(1)}×`
                              : ""}
                          </span>
                        </div>
                        <h2 className="mt-1 text-2xl font-bold tracking-tight">{p.market}</h2>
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
                          <div className="text-[11px] text-[var(--solary-ink-3)]">
                            {formatSignedPct(p.roePct, 1)} ROE
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={onClose}
                          aria-label="Close"
                          className="solary-press flex h-8 w-8 items-center justify-center border border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <LiquidationMeter
                      signedDistancePct={p.signedDistanceToLiqPct}
                      absDistancePct={p.absDistanceToLiqPct}
                      liquidationPrice={p.liquidationPrice}
                      markPrice={p.markPrice}
                      variant="detailed"
                      locale={locale}
                    />

                    <div className="divide-y divide-[var(--solary-divider)] border border-[var(--solary-border)] bg-[var(--solary-ground)]/50 px-4 text-xs">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Prix Mark" : "Mark Price"}
                        </span>
                        <span className="font-mono-num font-bold">{formatPrice(p.markPrice)}</span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Entrée → Breakeven réel" : "Entry → True Breakeven"}
                        </span>
                        <span className="font-mono-num font-bold">
                          {formatPrice(p.entryPrice)} → {formatPrice(p.trueBreakevenPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Notionnel / Collatéral" : "Notional / Collateral"}
                        </span>
                        <span className="font-mono-num font-bold">
                          {formatUsdCompact(p.sizeUsd)} / {formatUsdCompact(p.collateralUsd)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr"
                            ? "uPnL brut / Carry cumulé"
                            : "Gross uPnL / Accrued Carry"}
                        </span>
                        <span className="font-mono-num font-bold">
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
                          className={`font-mono-num font-bold ${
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
                          {locale === "fr" ? "Autonomie frais (plat)" : "Fee Runway (flat)"}
                        </span>
                        <span className="font-mono-num font-bold">
                          {p.feeRunwayDays !== null
                            ? `${Math.round(p.feeRunwayDays)}d`
                            : locale === "fr"
                              ? "Funding perçu"
                              : "Earning funding"}
                        </span>
                      </div>
                      {p.marginTopUpTo25PctUsd > 0 && (
                        <div className="flex justify-between py-2.5">
                          <span className="text-[var(--solary-ink-2)]">
                            {locale === "fr" ? "Top-Up marge cible 25%" : "Margin Top-Up to 25%"}
                          </span>
                          <span className="font-mono-num font-bold text-[var(--solary-accent)]">
                            +{formatUsdCompact(p.marginTopUpTo25PctUsd)} USDC
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Side-by-side Jupiter vs Phoenix APR Comparison */}
                    {p.venueArbitrage?.isWorthSwitching &&
                      p.venueArbitrage.paybackDays !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProtect(contextualRemedies, switchIndex >= 0 ? switchIndex : 0);
                          }}
                          className="solary-press w-full space-y-2.5 border border-[var(--solary-green)] bg-[var(--solary-green-soft)] p-3.5 text-left text-xs text-[var(--solary-green)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              {locale === "fr"
                                ? "Meilleur taux détecté"
                                : "Cheaper venue rate available"}
                            </span>
                            <span className="font-mono-num inline-flex items-center gap-1 font-bold">
                              Save {formatUsdCompact(p.venueArbitrage.monthlySavingsUsd)}/mo
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </div>
                          <div className="font-mono-num grid grid-cols-2 border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[11px]">
                            <div className="border-r border-[var(--solary-border)] p-2.5">
                              <span className="block text-[10px] text-[var(--solary-ink-3)]">
                                {p.venue === "jupiter" ? "Jupiter (current)" : "Phoenix (current)"}
                              </span>
                              <strong className="text-sm text-[var(--solary-red)]">
                                {p.venueArbitrage.currentAprPct.toFixed(1)}% APR
                              </strong>
                            </div>
                            <div className="p-2.5">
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
                          <div className="font-mono-num text-[11px]">
                            Payback in {p.venueArbitrage.paybackDays.toFixed(1)} days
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
                        className="solary-press flex w-full items-center justify-center gap-2 bg-[var(--solary-accent)] py-3.5 text-xs font-bold text-[var(--solary-on-accent)] hover:opacity-90"
                      >
                        <Shield className="h-4 w-4" />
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
                    <div className="flex items-start justify-between gap-3 border-b border-[var(--solary-border)] pb-4">
                      <div>
                        <div className="font-mono-num flex items-center gap-2 text-[11px] text-[var(--solary-ink-3)]">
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
                          <span>{isOpen ? formatShortDate(pr.resolutionDateIso) : "Expired"}</span>
                        </div>
                        <h2 className="mt-1 text-lg font-bold leading-snug tracking-tight">
                          {pr.question}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="solary-press flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="space-y-1.5 border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--solary-ink-2)]">
                            {locale === "fr" ? "Probabilité implicite" : "Live implied odds"}
                          </span>
                          <span className="font-mono-num font-bold">
                            {probPct}% {pr.outcome}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[var(--solary-soft)]">
                          <div
                            className={`h-full ${
                              pr.outcome === "YES"
                                ? "bg-[var(--solary-green-vivid)]"
                                : "bg-[var(--solary-red-vivid)]"
                            }`}
                            style={{ width: `${Math.max(4, probPct)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="divide-y divide-[var(--solary-divider)] border border-[var(--solary-border)] bg-[var(--solary-ground)]/50 px-4 text-xs">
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
                        <span className="font-mono-num font-bold">
                          {pr.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} ·{" "}
                          {formatUsdExact(pr.costBasisUsd)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">Avg Entry → Mark</span>
                        <span className="font-mono-num font-bold">
                          {formatPrice(pr.avgEntryPrice)} → {formatPrice(pr.markPrice)}
                        </span>
                      </div>
                      {isOpen ? (
                        <>
                          <div className="flex justify-between py-2.5">
                            <span className="text-[var(--solary-ink-2)]">
                              Gross Payout / Max Net
                            </span>
                            <span className="font-mono-num font-bold text-[var(--solary-green)]">
                              {formatUsdCompact(pr.grossMaxPayoutUsd)} /{" "}
                              {formatUsdCompact(pr.maxNetProfitUsd, true)} (
                              {pr.riskRewardRatio.toFixed(1)}×)
                            </span>
                          </div>
                          {pr.marketSpreadPct !== null && (
                            <div className="flex justify-between py-2.5">
                              <span className="text-[var(--solary-ink-2)]">Market Spread</span>
                              <span className="font-mono-num font-bold">
                                {pr.marketSpreadPct.toFixed(1)}%
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="py-3 text-xs text-[var(--solary-red)]">
                          Settled at $0.00 (unredeemed losing position — included in True PnL).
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
                        className="solary-press flex w-full items-center justify-center gap-2 bg-[var(--solary-accent)] py-3.5 text-xs font-bold text-[var(--solary-on-accent)] hover:opacity-90"
                      >
                        <Shield className="h-4 w-4" />
                        <span>
                          {locale === "fr" ? "Sécuriser ou Hedger" : "Take Profit or Hedge"}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onClose}
                        className="solary-press w-full border border-[var(--solary-border)] bg-[var(--solary-ground)] py-3 text-xs font-semibold"
                      >
                        {locale === "fr" ? "Fermer" : "Close"}
                      </button>
                    )}
                  </div>
                );
              })()}
        </div>
      )}
    </SolaryDrawer>
  );
}
