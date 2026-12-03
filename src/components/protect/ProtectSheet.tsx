"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Share2,
  Shield,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { formatUsdCompact, formatUsdExact } from "@/lib/format";
import {
  buildBeforeAfterCurve,
  buildBinaryPayoffComparison,
  type CurveComparisonPoint,
  type DetailedHedgePlan,
  type PortfolioAnalytics,
} from "@/lib/quant";
import type { PortfolioSnapshot } from "@/types/portfolio";

export interface ExecutionReceipt {
  plan: DetailedHedgePlan;
  mode: "mainnet" | "demo";
  signature?: string;
  executedAtIso: string;
}

interface ProtectSheetProps {
  plans: DetailedHedgePlan[];
  initialIndex: number;
  snapshot: PortfolioSnapshot;
  analytics: PortfolioAnalytics;
  isWatchOnly: boolean;
  onClose: () => void;
  onOpenWalletConnect: () => void;
  onExecutePlan?: (
    plan: DetailedHedgePlan
  ) => Promise<{ signature?: string; mode: "mainnet" | "demo" }>;
}

/**
 * Tactile Slide-to-Confirm control for mobile touch screens (prevents fat-finger signing).
 */
function SlideToConfirm({
  label,
  disabled,
  onConfirm,
}: {
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const maxXRef = useRef(200);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: TouchEvent | MouseEvent) => {
      const clientX = "touches" in e ? (e.touches[0]?.clientX ?? 0) : e.clientX;
      const next = Math.max(0, Math.min(maxXRef.current, clientX - startXRef.current));
      setDragX(next);
      if (next >= maxXRef.current * 0.85) {
        setDragging(false);
        setDragX(maxXRef.current);
        onConfirm();
      }
    };
    const handleEnd = () => {
      setDragging(false);
      setDragX(0);
    };
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("touchmove", handleMove, { passive: true });
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchend", handleEnd);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("mouseup", handleEnd);
      window.removeEventListener("touchend", handleEnd);
    };
  }, [dragging, onConfirm]);

  const handleStart = (e: React.TouchEvent | React.MouseEvent) => {
    if (disabled || !trackRef.current) return;
    maxXRef.current = Math.max(100, trackRef.current.clientWidth - 56);
    startXRef.current = "touches" in e ? (e.touches[0]?.clientX ?? 0) : e.clientX;
    setDragging(true);
  };

  const progressPct = maxXRef.current > 0 ? Math.min(100, (dragX / maxXRef.current) * 100) : 0;

  return (
    <div
      ref={trackRef}
      className="relative flex h-14 w-full select-none items-center overflow-hidden rounded-full bg-[var(--solary-ink)] touch-none"
    >
      <div
        className="absolute inset-y-0 left-0 bg-[var(--solary-green)] transition-[width] duration-75"
        style={{ width: `${Math.max(0, progressPct)}%` }}
      />
      <span className="pointer-events-none relative z-10 w-full text-center text-sm font-semibold text-[var(--solary-on-ink)]">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={handleStart}
        onTouchStart={handleStart}
        aria-label={label}
        style={{ transform: `translateX(${dragX}px)` }}
        className="absolute top-1 left-1 z-20 flex h-12 w-12 cursor-grab items-center justify-center rounded-full bg-[var(--solary-on-ink)] text-[var(--solary-ink)] shadow-md active:cursor-grabbing"
      >
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
}

/**
 * Honest Pre-Signature Protection Sheet:
 * - Supports switching between contextual remedies
 * - Shows Before/After Stress-Test curve (continuous) OR 2-column Binary Payoff table (YES/NO)
 * - Clearly discloses upfront cost, USDC collateral locked, and whether liquidation is prevented
 * - Watch-Only Guard prevents misleading signing when no wallet is connected
 * - Renders a persistent shareable "Solary Protected Receipt Card" after execution
 */
export function ProtectSheet({
  plans,
  initialIndex,
  snapshot,
  analytics,
  isWatchOnly,
  onClose,
  onOpenWalletConnect,
  onExecutePlan,
}: ProtectSheetProps) {
  const [selectedIdx, setSelectedIdx] = useState(initialIndex);
  const [submitting, setSubmitting] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ExecutionReceipt | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  useEffect(() => {
    setSelectedIdx(initialIndex);
    setReceipt(null);
    setExecError(null);
    setCopiedReceipt(false);
  }, [initialIndex, plans]);

  const plan = plans[selectedIdx] ?? plans[0] ?? null;

  const curvePoints = useMemo(() => {
    if (!plan?.stressOverlay || !plan.targetAsset) return null;
    if (plan.stressOverlay.kind === "event_insurance" && plan.stressOverlay.targetPredictionId) {
      return null;
    }
    return buildBeforeAfterCurve(snapshot, analytics, plan.targetAsset, plan.stressOverlay);
  }, [plan, snapshot, analytics]);

  const binaryPayoff = useMemo(() => {
    if (
      !plan?.stressOverlay ||
      plan.stressOverlay.kind !== "event_insurance" ||
      !plan.stressOverlay.targetPredictionId
    ) {
      return null;
    }
    return buildBinaryPayoffComparison(
      snapshot,
      analytics,
      plan.stressOverlay.targetPredictionId,
      plan.matchedMarket?.question ?? plan.title,
      plan.stressOverlay
    );
  }, [plan, snapshot, analytics]);

  if (!plan) return null;

  const runConfirmation = async (demoPreview: boolean) => {
    setExecError(null);
    setSubmitting(true);
    try {
      if (!demoPreview && onExecutePlan) {
        const res = await onExecutePlan(plan);
        setReceipt({
          plan,
          mode: res.mode,
          signature: res.signature,
          executedAtIso: new Date().toISOString(),
        });
      } else {
        await new Promise((r) => setTimeout(r, 350));
        setReceipt({
          plan,
          mode: "demo",
          executedAtIso: new Date().toISOString(),
        });
      }
    } catch (err: unknown) {
      setExecError(err instanceof Error ? err.message : "Transaction failed or cancelled.");
    } finally {
      setSubmitting(false);
    }
  };

  const venueLabel =
    plan.venue === "phoenix"
      ? "Phoenix Perps (Rise SDK)"
      : plan.venue === "jupiter-prediction"
        ? "Jupiter Prediction API"
        : plan.venue === "world"
          ? "World.xyz"
          : "Jupiter Perps";

  const curveSvg = (() => {
    if (!curvePoints || curvePoints.length < 2) return null;
    const w = 340;
    const h = 108;
    const padX = 8;
    const padY = 14;
    const all = curvePoints.flatMap((c) => [c.beforeNetWorthUsd, c.afterNetWorthUsd]);
    const min = Math.min(...all);
    const max = Math.max(...all);
    const span = max - min || 1;
    const toCoords = (selector: (c: CurveComparisonPoint) => number) =>
      curvePoints.map((c, i) => ({
        x: padX + (i / (curvePoints.length - 1)) * (w - padX * 2),
        y: h - padY - ((selector(c) - min) / span) * (h - padY * 2),
      }));

    const beforeCoords = toCoords((c) => c.beforeNetWorthUsd);
    const afterCoords = toCoords((c) => c.afterNetWorthUsd);
    const toPath = (coords: Array<{ x: number; y: number }>) =>
      coords
        .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
        .join(" ");

    // Filled polygon between Before & After curves to visually highlight risk delta
    const bandPolygon = `${toPath(afterCoords)} ${[...beforeCoords]
      .reverse()
      .map((pt) => `L${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
      .join(" ")} Z`;

    const m20 = curvePoints.find((c) => c.shockPct === -20);
    const p20 = curvePoints.find((c) => c.shockPct === 20);

    return (
      <div className="space-y-2.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="text-[var(--solary-ink-2)]">
            Net Worth impact ({plan.targetAsset} -30% to +20%)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-[var(--solary-red)]">--- Before</span>
            <span className="text-[var(--solary-green)]">— After</span>
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-[112px] w-full">
          <path d={bandPolygon} fill="var(--solary-green-vivid)" fillOpacity="0.14" />
          <path
            d={toPath(beforeCoords)}
            fill="none"
            stroke="var(--solary-red-vivid)"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
          <path
            d={toPath(afterCoords)}
            fill="none"
            stroke="var(--solary-green-vivid)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <text x={padX} y={h - 1} fontSize="10" fill="var(--solary-ink-3)">
            -30%
          </text>
          <text x={w / 2 - 10} y={h - 1} fontSize="10" fill="var(--solary-ink-3)">
            0%
          </text>
          <text x={w - 30} y={h - 1} fontSize="10" fill="var(--solary-ink-3)">
            +20%
          </text>
        </svg>
        {m20 && p20 && (
          <div className="font-mono-num flex justify-between text-[11px] text-[var(--solary-ink-2)]">
            <span>
              At -20%: {formatUsdCompact(m20.beforeNetWorthUsd)} →{" "}
              <strong className="text-[var(--solary-green)]">
                {formatUsdCompact(m20.afterNetWorthUsd)}
              </strong>
            </span>
            <span>
              At +20%: {formatUsdCompact(p20.beforeNetWorthUsd)} →{" "}
              <strong className="text-[var(--solary-ink)]">
                {formatUsdCompact(p20.afterNetWorthUsd)}
              </strong>
            </span>
          </div>
        )}
      </div>
    );
  })();

  const shareSummaryText = receipt
    ? `Just audited & hedged my Solana Perps & Prediction Markets risk with @Solary — ${receipt.plan.title} via ${venueLabel} (offset +${formatUsdCompact(receipt.plan.projectedProtectionUsd)}). Non-custodial on Solana + OrbitFlare.`
    : "";

  const shareTweetUrl = receipt
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(shareSummaryText)}`
    : "#";

  const handleCopySummary = async () => {
    if (!shareSummaryText || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(shareSummaryText);
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts; ignore gracefully
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs lg:items-center lg:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Protect portfolio"
        onClick={(e) => e.stopPropagation()}
        className="solary-sheet-in max-h-[90vh] w-full overflow-y-auto rounded-t-[28px] border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-5 pt-3 pb-7 lg:max-w-lg lg:rounded-3xl lg:border"
      >
        <div className="mx-auto mb-4 h-1 w-11 rounded-full bg-[var(--solary-border)] lg:hidden" />

        {receipt ? (
          /* Collector-grade Viral "Solary Protected Receipt Card" designed for X screenshots */
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[26px] border border-[#2B3040] bg-[#0B0D12] p-5 text-[#F5F4EF] shadow-xl">
              {/* Subtle architectural solar horizon glow (no tacky neon) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(245,158,11,0.22) 0%, rgba(245,158,11,0) 70%)",
                }}
              />

              <div className="relative flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/15 px-3 py-1 text-[11px] font-bold text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {receipt.mode === "mainnet" ? "Confirmed on Solana" : "Preview Simulated"}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span className="text-xs font-extrabold tracking-tight text-white">SOLARY</span>
                </div>
              </div>

              <div className="relative mt-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9499A8]">
                  Solary Protected Receipt
                </div>
                <h2 className="mt-1 text-xl font-extrabold leading-snug tracking-tight text-white">
                  {receipt.plan.title}
                </h2>
                <p className="mt-1 text-xs text-[#9499A8]">
                  Routed via <strong className="text-[#E5E7EB]">{venueLabel}</strong> · OrbitFlare
                  RPC · Non-custodial
                </p>
              </div>

              <div className="font-mono-num relative mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#9499A8]">
                    Upfront Fee
                  </div>
                  <div className="mt-1 text-lg font-bold text-white">
                    {formatUsdExact(receipt.plan.upfrontCostUsd)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#9499A8]">
                    Downside Offset
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#34D399]">
                    +{formatUsdCompact(receipt.plan.projectedProtectionUsd)}
                  </div>
                </div>
              </div>

              <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-[#9499A8]">
                <span className="font-mono-num">
                  24h VaR {analytics.varMetrics.var95PctNw.toFixed(1)}% NW
                </span>
                {receipt.signature ? (
                  <a
                    href={`https://solscan.io/tx/${receipt.signature}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#FBBF24] underline"
                  >
                    <span>Solscan</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="font-mono-num">
                    {new Date(receipt.executedAtIso).toLocaleTimeString("en-US", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={shareTweetUrl}
                target="_blank"
                rel="noreferrer"
                className="solary-press col-span-2 flex items-center justify-center gap-1.5 rounded-full bg-[var(--solary-ink)] py-3 text-xs font-bold text-[var(--solary-on-ink)]"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share on X</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="solary-press flex items-center justify-center gap-1 rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] py-3 text-xs font-semibold text-[var(--solary-ink)] hover:bg-[var(--solary-soft)]"
              >
                {copiedReceipt ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--solary-green)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="solary-press w-full rounded-full bg-[var(--solary-soft)] py-3 text-xs font-semibold text-[var(--solary-ink)]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-amber)]">
                    {venueLabel}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      plan.preventsLiquidation
                        ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                        : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                    }`}
                  >
                    {plan.preventsLiquidation
                      ? "Prevents liquidation"
                      : "Cushions drawdown · Does not prevent perp liq"}
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold leading-snug tracking-tight">
                  {plan.title}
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

            {/* Switch between contextual remedies if multiple */}
            {plans.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {plans.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedIdx(i)}
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      i === selectedIdx
                        ? "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                        : "border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)]"
                    }`}
                  >
                    {item.kind === "margin_topup"
                      ? "Margin Top-Up"
                      : item.kind === "phoenix_venue_switch"
                        ? "Phoenix Switch"
                        : item.kind === "phoenix_delta_hedge"
                          ? "Phoenix Delta"
                          : item.kind === "prediction_take_profit"
                            ? "Take Profit"
                            : "Event Insurance"}
                  </button>
                ))}
              </div>
            )}

            {/* Plain-English explanation */}
            <p className="text-xs leading-relaxed text-[var(--solary-ink-2)]">
              {plan.plainSummary}
            </p>

            {/* Honest Visualization: Continuous Curve OR 2-Column Binary Payoff Table */}
            {curveSvg}

            {binaryPayoff && (
              <div className="rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5 text-xs tabular-nums">
                <div className="mb-2 font-semibold text-[var(--solary-ink-2)]">
                  Binary Outcome Payoff Comparison
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[var(--solary-surface)] p-3">
                    <div className="font-semibold text-[var(--solary-green)]">If YES resolves</div>
                    <div className="mt-1 text-[var(--solary-ink-3)]">
                      Before: {formatUsdCompact(binaryPayoff.ifYesBeforeUsd)}
                    </div>
                    <div className="font-bold text-[var(--solary-ink)]">
                      After: {formatUsdCompact(binaryPayoff.ifYesAfterUsd)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--solary-surface)] p-3">
                    <div className="font-semibold text-[var(--solary-red)]">If NO resolves</div>
                    <div className="mt-1 text-[var(--solary-ink-3)]">
                      Before: {formatUsdCompact(binaryPayoff.ifNoBeforeUsd)}
                    </div>
                    <div className="font-bold text-[var(--solary-green)]">
                      After: {formatUsdCompact(binaryPayoff.ifNoAfterUsd)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Honest Key Figures Row (never confusing fee with locked collateral!) */}
            <div className="grid grid-cols-3 gap-3 border-y border-[var(--solary-divider)] py-3 text-xs tabular-nums">
              <div>
                <div className="text-[var(--solary-ink-3)]">
                  {plan.kind === "event_insurance" ? "Max Cost" : "Est. Fee"}
                </div>
                <div className="mt-0.5 text-sm font-bold">
                  {formatUsdExact(plan.upfrontCostUsd)}
                </div>
              </div>
              <div>
                <div className="text-[var(--solary-ink-3)]">
                  {plan.collateralRequiredUsd > 0 ? "Margin Locked" : "Max Payout / Offset"}
                </div>
                <div className="mt-0.5 text-sm font-bold text-[var(--solary-green)]">
                  {plan.collateralRequiredUsd > 0
                    ? formatUsdCompact(plan.collateralRequiredUsd)
                    : `+${formatUsdCompact(plan.projectedProtectionUsd)}`}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[var(--solary-ink-3)]">
                  {plan.linearOrder
                    ? "Delta After"
                    : plan.insuranceEfficiencyRatio
                      ? "Payoff Ratio"
                      : "Target"}
                </div>
                <div className="mt-0.5 text-sm font-bold">
                  {plan.linearOrder
                    ? formatUsdCompact(plan.linearOrder.deltaAfterUsd, true)
                    : plan.insuranceEfficiencyRatio
                      ? `${plan.insuranceEfficiencyRatio.toFixed(1)}×`
                      : plan.topUpDetails
                        ? `${plan.topUpDetails.targetDistPct}% buf.`
                        : "Active"}
                </div>
              </div>
            </div>

            {/* 3-line Pre-Signature Transparency Block */}
            <div className="space-y-1 text-[11px] text-[var(--solary-ink-2)]">
              <div className="flex justify-between">
                <span>Execution route</span>
                <span className="font-medium text-[var(--solary-ink)]">{venueLabel}</span>
              </div>
              <div className="flex justify-between">
                <span>Pre-flight simulation</span>
                <span className="font-medium text-[var(--solary-green)]">
                  OrbitFlare Mainnet · Non-custodial
                </span>
              </div>
              <div className="flex justify-between">
                <span>Estimated network gas</span>
                <span className="font-medium tabular-nums">~0.00001 SOL</span>
              </div>
            </div>

            {execError && (
              <div className="rounded-xl bg-[var(--solary-red-soft)] px-3 py-2 text-xs text-[var(--solary-red)]">
                {execError}
              </div>
            )}

            {/* Watch-Only Guard vs Live Signing (Slide on mobile, crisp button on desktop) */}
            {isWatchOnly ? (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWalletConnect();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90"
                >
                  <Wallet className="h-4 w-4 text-[#F59E0B]" />
                  <span>Connect Solflare or Phantom to execute</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void runConfirmation(true)}
                  className="w-full py-1.5 text-center text-xs font-medium text-[var(--solary-ink-3)] underline hover:text-[var(--solary-ink)]"
                >
                  {submitting ? "Simulating…" : "Preview confirmation & Receipt Card (Demo mode)"}
                </button>
              </div>
            ) : (
              <div className="pt-1">
                <div className="lg:hidden">
                  <SlideToConfirm
                    label={submitting ? "Signing in wallet…" : "Slide to confirm in Wallet"}
                    disabled={submitting}
                    onConfirm={() => void runConfirmation(false)}
                  />
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void runConfirmation(false)}
                  className="hidden w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-sm font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90 disabled:opacity-60 lg:flex"
                >
                  <Shield className="h-4 w-4 text-[#F59E0B]" />
                  <span>
                    {submitting ? "Awaiting wallet signature…" : "Confirm & Sign in Wallet"}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
