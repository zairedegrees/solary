"use client";

import { ArrowRight, Shield, X } from "lucide-react";

import { LiquidationMeter } from "@/components/charts/LiquidationMeter";
import { AssetAvatar } from "@/components/ui/AssetAvatar";
import { SolaryDrawer } from "@/components/ui/SolaryDrawer";
import {
  formatPrice,
  formatShortDate,
  formatSignedPct,
  formatUsdCompact,
  formatUsdExact,
} from "@/lib/format";
import { getCopy, type AppLocale } from "@/lib/i18n";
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
 * Neo-Bank progressive-disclosure inspection drawer for Perp & Prediction positions.
 * Powered by Vaul (`SolaryDrawer`) for native swipe-to-dismiss on mobile and rounded modal on desktop.
 */
export function PositionDetailSheet({
  selected,
  contextualRemedies,
  locale = "en",
  onClose,
  onOpenProtect,
}: PositionDetailSheetProps) {
  const copy = getCopy(locale);
  const title =
    selected?.kind === "perp"
      ? copy.position.detailsTitle(selected.position.market)
      : selected?.kind === "prediction"
        ? selected.position.question
        : copy.position.detailsFallback;

  return (
    <SolaryDrawer
      open={Boolean(selected)}
      onClose={onClose}
      title={title}
      description={copy.position.drawerDesc}
    >
      {selected && (
        <div className="px-5 pt-4 pb-7 sm:px-6">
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
                    <div className="flex items-start justify-between gap-3 border-b border-[var(--solary-divider)] pb-4">
                      <div className="flex items-center gap-3">
                        <AssetAvatar symbol={p.asset} kind="perp" venue={p.venue} />
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[var(--solary-ink-3)]">
                            <span>{p.venue === "jupiter" ? "Jupiter Perps" : "Phoenix Perps"}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                isLong
                                  ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                                  : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                              }`}
                            >
                              {p.side}{" "}
                              {Number.isFinite(p.effectiveLeverage)
                                ? `${p.effectiveLeverage.toFixed(1)}×`
                                : ""}
                            </span>
                          </div>
                          <h2 className="mt-0.5 text-xl font-bold tracking-tight">{p.market}</h2>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right tabular-nums">
                          <div
                            className={`text-base font-bold ${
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
                          aria-label={copy.nav.close}
                          className="solary-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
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

                    <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/60 px-4 text-xs">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Prix Mark" : "Mark Price"}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatPrice(p.markPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Entrée → Breakeven réel" : "Entry → True Breakeven"}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatPrice(p.entryPrice)} → {formatPrice(p.trueBreakevenPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Notionnel / Collatéral" : "Notional / Collateral"}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatUsdCompact(p.sizeUsd)} / {formatUsdCompact(p.collateralUsd)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr"
                            ? "uPnL brut / Carry cumulé"
                            : "Gross uPnL / Accrued Carry"}
                        </span>
                        <span className="font-semibold tabular-nums">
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
                          className={`font-semibold tabular-nums ${
                            p.dailyCarryUsd > 0
                              ? "text-[var(--solary-red)]"
                              : "text-[var(--solary-green)]"
                          }`}
                        >
                          {p.carryAprPct.toFixed(1)}% APR ·{" "}
                          {p.dailyCarryUsd > 0
                            ? `-${formatUsdExact(p.dailyCarryUsd)}${copy.home.perDay}`
                            : `+${formatUsdExact(Math.abs(p.dailyCarryUsd))}${copy.home.perDay}`}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {locale === "fr" ? "Autonomie frais (plat)" : "Fee Runway (flat)"}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {p.feeRunwayDays !== null
                            ? `${Math.round(p.feeRunwayDays)}${copy.home.daySuffix}`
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
                          <span className="font-semibold text-[var(--solary-accent)] tabular-nums">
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
                          className="solary-press w-full space-y-2.5 rounded-2xl border border-[var(--solary-green)]/30 bg-[var(--solary-green-soft)] p-4 text-left text-xs text-[var(--solary-green)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              {locale === "fr"
                                ? "Meilleur taux détecté"
                                : "Cheaper venue rate available"}
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                              {copy.position.saveMonthly(
                                formatUsdCompact(p.venueArbitrage.monthlySavingsUsd)
                              )}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                            <div className="rounded-xl bg-[var(--solary-surface)] p-2.5">
                              <span className="block text-[11px] text-[var(--solary-ink-3)]">
                                {copy.position.currentVenue(
                                  p.venue === "jupiter" ? "Jupiter" : "Phoenix"
                                )}
                              </span>
                              <strong className="text-sm text-[var(--solary-red)]">
                                {p.venueArbitrage.currentAprPct.toFixed(1)}% APR
                              </strong>
                            </div>
                            <div className="rounded-xl bg-[var(--solary-surface)] p-2.5">
                              <span className="block text-[11px] text-[var(--solary-ink-3)]">
                                {p.venueArbitrage.alternativeVenue === "phoenix"
                                  ? "Phoenix Perps"
                                  : "Jupiter Perps"}
                              </span>
                              <strong className="text-sm text-[var(--solary-green)]">
                                {p.venueArbitrage.alternativeAprPct.toFixed(1)}% APR
                              </strong>
                            </div>
                          </div>
                          <div className="text-[11px] font-medium tabular-nums">
                            {copy.position.paybackDays(p.venueArbitrage.paybackDays.toFixed(1))}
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
                        className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-accent)] py-3.5 text-xs font-semibold text-white shadow-xs hover:opacity-90"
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
                const isClaimable = pr.status === "claimable";
                const pnlUp = pr.truePnlUsd >= 0;
                const probPct = Math.round(Math.max(0, Math.min(1, pr.markPrice)) * 100);

                return (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-[var(--solary-divider)] pb-4">
                      <div className="flex items-start gap-3">
                        <AssetAvatar
                          symbol="PRED"
                          kind="prediction"
                          question={pr.question}
                          venue={pr.venue}
                          muted={!isOpen && !isClaimable}
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--solary-ink-3)]">
                            <span>{pr.venue === "world" ? "World.xyz" : "Jupiter Prediction"}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                pr.outcome === "YES"
                                  ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                                  : "bg-[var(--solary-red-soft)] text-[var(--solary-red)]"
                              }`}
                            >
                              {pr.outcome}
                            </span>
                            <span>
                              ·{" "}
                              {isOpen
                                ? formatShortDate(pr.resolutionDateIso)
                                : isClaimable
                                  ? locale === "fr"
                                    ? "À réclamer"
                                    : "Claimable"
                                  : copy.home.expired}
                            </span>
                          </div>
                          <h2 className="mt-1 text-base font-bold leading-snug tracking-tight">
                            {pr.question}
                          </h2>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onClose}
                        aria-label={copy.nav.close}
                        className="solary-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="space-y-2 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--solary-ink-2)]">
                            {locale === "fr" ? "Probabilité implicite" : "Live implied odds"}
                          </span>
                          <span className="font-bold tabular-nums">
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
                            style={{ width: `${Math.max(5, probPct)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/60 px-4 text-xs">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {copy.position.trueNetPnl}
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            pnlUp ? "text-[var(--solary-green)]" : "text-[var(--solary-red)]"
                          }`}
                        >
                          {formatUsdExact(pr.truePnlUsd, true)} ({formatSignedPct(pr.roiPct, 1)})
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {copy.position.sharesCostBasis}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {pr.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} ·{" "}
                          {formatUsdExact(pr.costBasisUsd)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[var(--solary-ink-2)]">
                          {copy.position.avgEntryMark}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatPrice(pr.avgEntryPrice)} → {formatPrice(pr.markPrice)}
                        </span>
                      </div>
                      {isOpen ? (
                        <>
                          <div className="flex justify-between py-2.5">
                            <span className="text-[var(--solary-ink-2)]">
                              {copy.position.grossPayoutMaxNet}
                            </span>
                            <span className="font-semibold text-[var(--solary-green)] tabular-nums">
                              {formatUsdCompact(pr.grossMaxPayoutUsd)} /{" "}
                              {formatUsdCompact(pr.maxNetProfitUsd, true)} (
                              {pr.riskRewardRatio.toFixed(1)}×)
                            </span>
                          </div>
                          {pr.marketSpreadPct !== null && (
                            <div className="flex justify-between py-2.5">
                              <span className="text-[var(--solary-ink-2)]">
                                {copy.position.marketSpread}
                              </span>
                              <span className="font-semibold tabular-nums">
                                {pr.marketSpreadPct.toFixed(1)}%
                              </span>
                            </div>
                          )}
                        </>
                      ) : isClaimable ? (
                        <div className="py-3 text-xs text-[var(--solary-green)]">
                          {locale === "fr"
                            ? `${pr.won ? "Gagné · " : ""}${formatUsdExact(pr.markValueUsd)} à réclamer (inclus dans le patrimoine net).`
                            : `${pr.won ? "Won · " : ""}${formatUsdExact(pr.markValueUsd)} claimable payout (included in Net Worth).`}
                        </div>
                      ) : (
                        <div className="py-3 text-xs text-[var(--solary-red)]">
                          {copy.position.settledLoss}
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
                        className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-accent)] py-3.5 text-xs font-semibold text-white shadow-xs hover:opacity-90"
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
                        className="solary-press w-full rounded-full bg-[var(--solary-soft)] py-3 text-xs font-semibold text-[var(--solary-ink)]"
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
