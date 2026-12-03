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
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SolaryDrawer } from "@/components/ui/SolaryDrawer";
import { formatSignedPct, formatUsdCompact, formatUsdExact } from "@/lib/format";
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
 * Custom Swiss tabular tooltip for the Recharts Before/After protection impact curve.
 */
function ProtectCurveTooltip({
  active,
  payload,
  assetLabel,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: CurveComparisonPoint }>;
  assetLabel: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const saved = pt.afterNetWorthUsd - pt.beforeNetWorthUsd;

  return (
    <div className="font-mono-num border border-[var(--solary-border)] bg-[var(--solary-surface-elevated)] px-2.5 py-2 text-[11px]">
      <div className="font-bold text-[var(--solary-ink)]">
        {assetLabel} {formatSignedPct(pt.shockPct, 0)}
      </div>
      <div className="mt-1 space-y-0.5">
        <div className="flex justify-between gap-4 text-[var(--solary-red)]">
          <span>Before</span>
          <span>{formatUsdCompact(pt.beforeNetWorthUsd)}</span>
        </div>
        <div className="flex justify-between gap-4 text-[var(--solary-accent)]">
          <span>After</span>
          <span className="font-bold">{formatUsdCompact(pt.afterNetWorthUsd)}</span>
        </div>
        {Math.abs(saved) >= 1 && (
          <div
            className={`flex justify-between gap-4 border-t border-[var(--solary-divider)] pt-0.5 font-bold ${
              saved >= 0 ? "text-[var(--solary-green)]" : "text-[var(--solary-ink-2)]"
            }`}
          >
            <span>Delta</span>
            <span>{formatUsdCompact(saved, true)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Tactile Slide-to-Confirm control for mobile touch screens (prevents fat-finger signing).
 * Marked `data-vaul-no-drag` so horizontal confirmation never fights Vaul's vertical dismiss gesture.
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
      data-vaul-no-drag
      className="relative flex h-13 w-full select-none items-center overflow-hidden border border-[var(--solary-ink)] bg-[var(--solary-ink)] touch-none"
    >
      <div
        className="absolute inset-y-0 left-0 bg-[var(--solary-accent)] transition-[width] duration-75"
        style={{ width: `${Math.max(0, progressPct)}%` }}
      />
      <span className="font-mono-num pointer-events-none relative z-10 w-full text-center text-xs font-bold tracking-[0.1em] text-[var(--solary-on-ink)] uppercase">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={handleStart}
        onTouchStart={handleStart}
        aria-label={label}
        style={{ transform: `translateX(${dragX}px)` }}
        className="absolute top-1 left-1 z-20 flex h-11 w-11 cursor-grab items-center justify-center bg-[var(--solary-accent)] text-[var(--solary-on-accent)] active:cursor-grabbing"
      >
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
}

/**
 * Honest Pre-Signature Protection Drawer (Vaul + Recharts + Motion):
 * - Supports switching between contextual remedies
 * - Shows interactive Recharts Before/After curve (continuous) OR 2-column Binary Payoff table (YES/NO)
 * - Clearly discloses upfront cost, USDC collateral locked, and whether liquidation is prevented
 * - Watch-Only Guard prevents misleading signing when no wallet is connected
 * - Renders a spring-animated Deep Teal Collector Receipt Certificate after execution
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

  const curveChart = (() => {
    if (!curvePoints || curvePoints.length < 2) return null;
    const all = curvePoints.flatMap((c) => [c.beforeNetWorthUsd, c.afterNetWorthUsd]);
    const minVal = Math.min(...all);
    const maxVal = Math.max(...all);
    const pad = Math.max(50, (maxVal - minVal) * 0.08);
    const m20 = curvePoints.find((c) => c.shockPct === -20);
    const p20 = curvePoints.find((c) => c.shockPct === 20);
    const assetLabel = plan.targetAsset ?? "Asset";

    return (
      <div className="space-y-2.5 border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
        <div className="font-mono-num flex items-center justify-between text-[10px] font-bold uppercase">
          <span className="text-[var(--solary-ink-2)]">NET WORTH ({assetLabel} -30%..+20%)</span>
          <div className="flex items-center gap-3">
            <span className="text-[var(--solary-red)]">--- BEFORE</span>
            <span className="text-[var(--solary-accent)]">— AFTER</span>
          </div>
        </div>

        <div className="h-[126px] w-full">
          <ResponsiveContainer
            width="100%"
            height={126}
            initialDimension={{ width: 340, height: 126 }}
          >
            <AreaChart data={curvePoints} margin={{ top: 8, right: 6, left: 6, bottom: 0 }}>
              <defs>
                <linearGradient id="solaryProtectAfterFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--solary-accent)" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="var(--solary-accent)" stopOpacity={0.01} />
                </linearGradient>
              </defs>

              <XAxis
                dataKey="shockPct"
                type="number"
                domain={[-30, 20]}
                ticks={[-30, -15, 0, 20]}
                tickFormatter={(v: number) => (v > 0 ? `+${v}%` : `${v}%`)}
                tick={{
                  fontSize: 9.5,
                  fill: "var(--solary-ink-3)",
                  fontFamily: "var(--font-solary-mono), monospace",
                }}
                axisLine={{ stroke: "var(--solary-border)" }}
                tickLine={false}
              />
              <YAxis hide domain={[minVal - pad, maxVal + pad]} />

              <Tooltip
                content={<ProtectCurveTooltip assetLabel={assetLabel} />}
                cursor={{
                  stroke: "var(--solary-ink-2)",
                  strokeWidth: 1,
                  strokeDasharray: "2 2",
                }}
              />

              <ReferenceLine
                x={0}
                stroke="var(--solary-border)"
                strokeDasharray="2 2"
                strokeWidth={1}
              />

              <Area
                type="monotone"
                dataKey="beforeNetWorthUsd"
                stroke="var(--solary-red-vivid)"
                strokeWidth={1.8}
                strokeDasharray="4 4"
                fill="transparent"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="afterNetWorthUsd"
                stroke="var(--solary-accent)"
                strokeWidth={2.5}
                fill="url(#solaryProtectAfterFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {m20 && p20 && (
          <div className="font-mono-num flex justify-between text-[11px] text-[var(--solary-ink-2)]">
            <span>
              AT -20%: {formatUsdCompact(m20.beforeNetWorthUsd)} →{" "}
              <strong className="text-[var(--solary-green)]">
                {formatUsdCompact(m20.afterNetWorthUsd)}
              </strong>
            </span>
            <span>
              AT +20%: {formatUsdCompact(p20.beforeNetWorthUsd)} →{" "}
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
    <SolaryDrawer
      open={Boolean(plan)}
      onClose={onClose}
      title="Protect portfolio"
      description="Inspect risk reduction curve, transparent fees, and confirm non-custodial protection."
    >
      <div className="px-5 pt-4 pb-7">
        {receipt ? (
          /* Swiss Horological Engraved Collector Receipt Certificate — Deep Teal Obsidian Edition */
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="space-y-4"
          >
            <div className="relative overflow-hidden border border-[#262B35] bg-[#0A0A0C] text-[#F3F1EA]">
              {/* Top Luminous Deep Teal Calibration Strip */}
              <div className="h-[3px] w-full bg-[#2DD4BF]" />

              <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
                <div className="font-mono-num flex items-center gap-2 text-[10px] font-bold tracking-[0.14em] uppercase">
                  <span className="h-2 w-2 rounded-full bg-[#2DD4BF]" />
                  <span>SOLARY · PROTECTION CERT</span>
                </div>
                <span className="font-mono-num inline-flex items-center gap-1.5 border border-[#22C55E]/40 bg-[#22C55E]/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#22C55E] uppercase">
                  <CheckCircle2 className="h-3 w-3" />
                  {receipt.mode === "mainnet" ? "CONFIRMED ON SOLANA" : "SIMULATED RECEIPT"}
                </span>
              </div>

              <div className="p-5">
                <div className="font-mono-num text-[10px] tracking-[0.14em] text-[#8E919B] uppercase">
                  NON-CUSTODIAL PROTECTION CERTIFICATE
                </div>
                <h2 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-white">
                  {receipt.plan.title}
                </h2>
                <p className="font-mono-num mt-1 text-[11px] text-[#9A9DA8] uppercase">
                  VENUE: {venueLabel} · RPC: ORBITFLARE FRA1
                </p>

                <div className="font-mono-num mt-5 grid grid-cols-2 border border-white/15">
                  <div className="border-r border-white/15 p-3.5">
                    <div className="text-[9px] tracking-[0.12em] text-[#8E919B] uppercase">
                      UPFRONT FEE
                    </div>
                    <div className="mt-1 text-xl font-bold text-white">
                      {formatUsdExact(receipt.plan.upfrontCostUsd)}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[9px] tracking-[0.12em] text-[#8E919B] uppercase">
                      DOWNSIDE OFFSET
                    </div>
                    <div className="mt-1 text-xl font-bold text-[#22C55E]">
                      +{formatUsdCompact(receipt.plan.projectedProtectionUsd)}
                    </div>
                  </div>
                </div>

                {/* Engraved Swiss Instrument Barcode Footer */}
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                  <div className="flex items-center gap-[2px]" aria-hidden="true">
                    {[3, 1, 2, 1, 4, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3].map((wBar, i) => (
                      <span
                        key={i}
                        style={{ width: `${wBar * 2}px` }}
                        className={`h-4 ${i % 5 === 0 ? "bg-[#2DD4BF]" : "bg-white/40"}`}
                      />
                    ))}
                  </div>
                  <div className="font-mono-num text-right text-[10px] text-[#9A9DA8]">
                    <div>24H VAR {analytics.varMetrics.var95PctNw.toFixed(1)}% NW</div>
                    {receipt.signature ? (
                      <a
                        href={`https://solscan.io/tx/${receipt.signature}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#2DD4BF] underline"
                      >
                        <span>SOLSCAN TX</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span>{new Date(receipt.executedAtIso).toISOString().slice(11, 19)} UTC</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={shareTweetUrl}
                target="_blank"
                rel="noreferrer"
                className="solary-press font-mono-num col-span-2 flex items-center justify-center gap-1.5 bg-[var(--solary-accent)] py-3 text-xs font-bold tracking-[0.1em] text-[var(--solary-on-accent)] uppercase"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share on X</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="solary-press font-mono-num flex items-center justify-center gap-1 border border-[var(--solary-border)] bg-[var(--solary-ground)] py-3 text-xs font-bold uppercase hover:bg-[var(--solary-soft)]"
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
              className="solary-press font-mono-num w-full border border-[var(--solary-border)] bg-[var(--solary-surface)] py-3 text-xs font-bold tracking-[0.1em] uppercase hover:bg-[var(--solary-soft)]"
            >
              Done
            </button>
          </motion.div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="bg-[var(--solary-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-accent)]">
                    {venueLabel}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold ${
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
                className="solary-press flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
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
                    className={`whitespace-nowrap border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      i === selectedIdx
                        ? "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                        : "border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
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

            {/* Interactive Recharts Before/After Curve OR 2-Column Binary Payoff Table */}
            {curveChart}

            {binaryPayoff && (
              <div className="border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5 text-xs tabular-nums">
                <div className="mb-2 font-semibold text-[var(--solary-ink-2)]">
                  Binary Outcome Payoff Comparison
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-[var(--solary-border)] bg-[var(--solary-surface)] p-3">
                    <div className="font-semibold text-[var(--solary-green)]">If YES resolves</div>
                    <div className="mt-1 text-[var(--solary-ink-3)]">
                      Before: {formatUsdCompact(binaryPayoff.ifYesBeforeUsd)}
                    </div>
                    <div className="font-bold text-[var(--solary-ink)]">
                      After: {formatUsdCompact(binaryPayoff.ifYesAfterUsd)}
                    </div>
                  </div>
                  <div className="border border-[var(--solary-border)] bg-[var(--solary-surface)] p-3">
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
              <div className="border-l-4 border-[var(--solary-red)] bg-[var(--solary-red-soft)] px-3 py-2 text-xs text-[var(--solary-red)]">
                {execError}
              </div>
            )}

            {/* Watch-Only Guard vs Live Signing */}
            {isWatchOnly ? (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWalletConnect();
                  }}
                  className="solary-press font-mono-num flex w-full items-center justify-center gap-2 bg-[var(--solary-ink)] py-3.5 text-xs font-bold tracking-[0.08em] text-[var(--solary-on-ink)] uppercase hover:opacity-90"
                >
                  <Wallet className="h-4 w-4 text-[var(--solary-accent)]" />
                  <span>Connect Solflare or Phantom to execute</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void runConfirmation(true)}
                  className="font-mono-num w-full py-1.5 text-center text-[11px] font-medium text-[var(--solary-ink-3)] underline hover:text-[var(--solary-ink)]"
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
                  className="solary-press font-mono-num hidden w-full items-center justify-center gap-2 bg-[var(--solary-accent)] py-3.5 text-xs font-bold tracking-[0.1em] text-[var(--solary-on-accent)] uppercase hover:opacity-90 disabled:opacity-60 lg:flex"
                >
                  <Shield className="h-4 w-4" />
                  <span>
                    {submitting ? "Awaiting wallet signature…" : "Confirm & Sign in Wallet"}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </SolaryDrawer>
  );
}
