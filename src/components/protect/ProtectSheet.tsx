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
import {
  hasLiveInsuranceMarket,
  isSignablePlan,
  predictionDepositUsd,
  type PhoenixOnboarding,
  type PhoenixOnboardingStep,
} from "@/hooks/useHedgeExecution";
import { formatSignedPct, formatUsdCompact, formatUsdExact } from "@/lib/format";
import { getCopy, type SolaryCopy } from "@/lib/i18n";
import {
  buildBeforeAfterCurve,
  buildBinaryPayoffComparison,
  type CurveComparisonPoint,
  type DetailedHedgePlan,
  type PortfolioAnalytics,
} from "@/lib/quant";
import type {
  BuiltHedgeTransaction,
  BuiltOnboardingTransaction,
} from "@/services/solana/hedgeBuilder";
import { useWorkspaceStore } from "@/stores/workspaceStore";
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
    plan: DetailedHedgePlan,
    onBuilt?: (built: BuiltHedgeTransaction) => void
  ) => Promise<{ signature?: string; mode: "mainnet" | "demo" }>;
  phoenixOnboarding?: PhoenixOnboarding;
}

interface OnboardingStepState {
  status: "idle" | "pending" | "error";
  built?: BuiltOnboardingTransaction;
  message?: string;
}

function planFigures(plan: DetailedHedgePlan, quote?: BuiltHedgeTransaction["quoteSummary"]) {
  if (plan.kind !== "event_insurance") {
    return {
      costUsd: quote?.estimatedFeeUsd ?? plan.upfrontCostUsd,
      offsetUsd: plan.projectedProtectionUsd,
      payoffRatio: plan.insuranceEfficiencyRatio,
    };
  }
  const costUsd = hasLiveInsuranceMarket(plan) ? predictionDepositUsd(plan) : plan.upfrontCostUsd;
  if (plan.insuranceEfficiencyRatio === undefined) {
    return { costUsd, offsetUsd: undefined, payoffRatio: undefined };
  }
  const payoffRatio = quote
    ? quote.expectedPayoutOrNotionalUsd / costUsd
    : plan.insuranceEfficiencyRatio;
  return { costUsd, offsetUsd: costUsd * (payoffRatio - 1), payoffRatio };
}

function planHeadline(
  plan: DetailedHedgePlan,
  copy: SolaryCopy["protect"]
): { title: string; summary: string } {
  const depositUsd = predictionDepositUsd(plan);
  if (
    plan.kind !== "event_insurance" ||
    !hasLiveInsuranceMarket(plan) ||
    depositUsd <= plan.upfrontCostUsd
  ) {
    return { title: plan.title, summary: plan.plainSummary };
  }
  const { outcome, pricePerShare, question } = plan.matchedMarket;
  const deposit = formatUsdExact(depositUsd);
  const shares = Math.floor(depositUsd / pricePerShare);
  return {
    title: copy.minOrderTitle(shares, outcome, deposit),
    summary: copy.minOrderSummary(
      deposit,
      shares,
      outcome,
      `$${pricePerShare.toFixed(2)}`,
      question
    ),
  };
}

/**
 * Tabular tooltip for the Recharts Before/After protection impact curve.
 */
function ProtectCurveTooltip({
  active,
  payload,
  assetLabel,
  copy,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: CurveComparisonPoint }>;
  assetLabel: string;
  copy: SolaryCopy["protect"];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const saved = pt.afterNetWorthUsd - pt.beforeNetWorthUsd;

  return (
    <div className="rounded-xl border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3 py-2 text-xs shadow-md tabular-nums">
      <div className="font-semibold text-[var(--solary-ink)]">
        {assetLabel} {formatSignedPct(pt.shockPct, 0)}
      </div>
      <div className="mt-1 space-y-0.5 text-[11px]">
        <div className="flex justify-between gap-4 text-[var(--solary-red)]">
          <span>{copy.before}</span>
          <span>{formatUsdCompact(pt.beforeNetWorthUsd)}</span>
        </div>
        <div className="flex justify-between gap-4 text-[var(--solary-accent)]">
          <span>{copy.after}</span>
          <span className="font-semibold">{formatUsdCompact(pt.afterNetWorthUsd)}</span>
        </div>
        {Math.abs(saved) >= 1 && (
          <div
            className={`flex justify-between gap-4 border-t border-[var(--solary-divider)] pt-0.5 font-semibold ${
              saved >= 0 ? "text-[var(--solary-green)]" : "text-[var(--solary-ink-2)]"
            }`}
          >
            <span>{copy.delta}</span>
            <span>{formatUsdCompact(saved, true)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * iOS-style Slide-to-Confirm pill track for mobile touch screens (prevents accidental signing).
 * Marked `data-vaul-no-drag` so horizontal confirmation never conflicts with Vaul's vertical dismiss.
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
      className="relative flex h-13 w-full select-none items-center overflow-hidden rounded-full bg-[var(--solary-ink)] touch-none"
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-[var(--solary-accent)] transition-[width] duration-75"
        style={{ width: `${Math.max(0, progressPct)}%` }}
      />
      <span className="pointer-events-none relative z-10 w-full text-center text-xs font-semibold text-[var(--solary-on-ink)]">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        onMouseDown={handleStart}
        onTouchStart={handleStart}
        aria-label={label}
        style={{ transform: `translateX(${dragX}px)` }}
        className="absolute top-1 left-1 z-20 flex h-11 w-11 cursor-grab items-center justify-center rounded-full bg-[var(--solary-accent)] text-white shadow-sm active:cursor-grabbing"
      >
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
}

/**
 * Honest Pre-Signature Protection Drawer (Vaul + Recharts + Motion):
 * - Switch between contextual remedies via rounded pills
 * - Shows interactive Recharts Before/After curve OR 2-column Binary Payoff table
 * - Clearly discloses upfront cost, USDC collateral locked, and liquidation prevention
 * - Watch-Only Guard prevents misleading signing when no wallet is connected
 * - Renders a spring-animated Obsidian + Cobalt Blue Protection Certificate after execution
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
  phoenixOnboarding,
}: ProtectSheetProps) {
  const [selectedIdx, setSelectedIdx] = useState(initialIndex);
  const [submitting, setSubmitting] = useState(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ExecutionReceipt | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [built, setBuilt] = useState<BuiltHedgeTransaction | null>(null);
  const [phoenixSteps, setPhoenixSteps] = useState<PhoenixOnboardingStep[] | "checking" | null>(
    null
  );
  const [stepsDone, setStepsDone] = useState(0);
  const [stepState, setStepState] = useState<OnboardingStepState>({ status: "idle" });
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountRetry, setAccountRetry] = useState(0);
  const inFlightRef = useRef(false);
  const { protect: copy, nav, home } = getCopy(useWorkspaceStore((s) => s.locale));

  useEffect(() => {
    setSelectedIdx(initialIndex);
    setReceipt(null);
    setExecError(null);
    setCopiedReceipt(false);
    setBuilt(null);
  }, [initialIndex, plans]);

  const plan = plans[selectedIdx] ?? plans[0] ?? null;
  const needsPhoenixAccount =
    plan?.kind === "phoenix_delta_hedge" && Boolean(plan.linearOrder) && !isWatchOnly;

  useEffect(() => {
    setPhoenixSteps(null);
    setStepsDone(0);
    setStepState({ status: "idle" });
    setAccountError(null);
    if (!needsPhoenixAccount || !phoenixOnboarding) return;
    let live = true;
    setPhoenixSteps("checking");
    phoenixOnboarding.readAccount(plan?.collateralRequiredUsd).then(
      (state) => {
        if (!live) return;
        setPhoenixSteps(
          state === "no_account"
            ? ["register", "deposit"]
            : state === "no_collateral"
              ? ["deposit"]
              : []
        );
      },
      (err: unknown) => {
        if (!live) return;
        setPhoenixSteps(null);
        setAccountError(err instanceof Error ? err.message : String(err));
      }
    );
    return () => {
      live = false;
    };
  }, [plan, needsPhoenixAccount, phoenixOnboarding, accountRetry]);

  const currentStep = Array.isArray(phoenixSteps) ? phoenixSteps[stepsDone] : undefined;

  // Simulated up front so the step's SOL cost shows before the gesture; run() rebuilds fresh.
  useEffect(() => {
    if (!currentStep || !plan || !phoenixOnboarding) return;
    let live = true;
    phoenixOnboarding.prepare(currentStep, plan).then(
      (prepared) => {
        if (live)
          setStepState((s) => (s.status === "pending" ? s : { status: "idle", built: prepared }));
      },
      (err: unknown) => {
        if (!live) return;
        const message = err instanceof Error ? err.message : String(err);
        setStepState((s) => (s.status === "pending" ? s : { status: "error", message }));
      }
    );
    return () => {
      live = false;
    };
  }, [currentStep, plan, phoenixOnboarding]);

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

  const figures = planFigures(plan, built?.quoteSummary);
  const headline = planHeadline(plan, copy);
  const signable = isSignablePlan(plan);

  const runConfirmation = async (demoPreview: boolean) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setExecError(null);
    setBuilt(null);
    setSubmitting(true);
    try {
      if (!demoPreview && onExecutePlan) {
        const res = await onExecutePlan(plan, setBuilt);
        setReceipt({
          plan,
          mode: res.mode,
          signature: res.signature,
          executedAtIso: new Date().toISOString(),
        });
      } else {
        setReceipt({
          plan,
          mode: "demo",
          executedAtIso: new Date().toISOString(),
        });
      }
    } catch (err: unknown) {
      setExecError(err instanceof Error ? err.message : copy.txFailed);
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const runPhoenixStep = async () => {
    if (inFlightRef.current || !currentStep || !phoenixOnboarding) return;
    inFlightRef.current = true;
    setStepState((s) => ({ status: "pending", built: s.built }));
    try {
      await phoenixOnboarding.run(currentStep, plan, (fresh) =>
        setStepState({ status: "pending", built: fresh })
      );
      setStepState({ status: "idle" });
      setStepsDone((n) => n + 1);
    } catch (err: unknown) {
      // The step may have landed although its answer was lost: the account state decides.
      const state = await phoenixOnboarding
        .readAccount(plan?.collateralRequiredUsd)
        .catch(() => null);
      const landed = state === "ready" || (currentStep === "register" && state === "no_collateral");
      if (landed) {
        setStepState({ status: "idle" });
        setStepsDone((n) => n + 1);
      } else {
        setStepState((s) => ({
          status: "error",
          built: s.built,
          message: err instanceof Error ? err.message : copy.txFailed,
        }));
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  const stepSolDebit = stepState.built?.simulation.solDebit;
  const stepCost = stepState.built
    ? typeof stepSolDebit === "number"
      ? `${stepSolDebit.toFixed(6)} SOL · ${copy.simulationOk}`
      : copy.simulationOk
    : stepState.status === "error"
      ? "—"
      : copy.simulating;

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
    const assetLabel = plan.targetAsset ?? copy.assetFallback;

    return (
      <div className="space-y-2.5 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="text-[var(--solary-ink-2)]">{copy.curveTitle(assetLabel)}</span>
          <div className="flex items-center gap-3">
            <span className="text-[var(--solary-red)]">--- {copy.before}</span>
            <span className="text-[var(--solary-accent)]">— {copy.after}</span>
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
                  fontSize: 10,
                  fill: "var(--solary-ink-3)",
                  fontFamily: "var(--font-solary-sans), sans-serif",
                }}
                axisLine={{ stroke: "var(--solary-border)" }}
                tickLine={false}
              />
              <YAxis hide domain={[minVal - pad, maxVal + pad]} />

              <Tooltip
                content={<ProtectCurveTooltip assetLabel={assetLabel} copy={copy} />}
                cursor={{
                  stroke: "var(--solary-ink-3)",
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
          <div className="flex justify-between text-[11px] text-[var(--solary-ink-2)] tabular-nums">
            <span>
              {copy.atShock("-20%")} {formatUsdCompact(m20.beforeNetWorthUsd)} →{" "}
              <strong className="font-semibold text-[var(--solary-green)]">
                {formatUsdCompact(m20.afterNetWorthUsd)}
              </strong>
            </span>
            <span>
              {copy.atShock("+20%")} {formatUsdCompact(p20.beforeNetWorthUsd)} →{" "}
              <strong className="font-semibold text-[var(--solary-ink)]">
                {formatUsdCompact(p20.afterNetWorthUsd)}
              </strong>
            </span>
          </div>
        )}
      </div>
    );
  })();

  const shareSummaryText = receipt
    ? copy.shareText(
        planHeadline(receipt.plan, copy).title,
        venueLabel,
        figures.offsetUsd === undefined ? undefined : formatUsdCompact(figures.offsetUsd)
      )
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
      title={copy.drawerTitle}
      description={copy.drawerDesc}
    >
      <div className="px-5 pt-4 pb-7 sm:px-6">
        {receipt ? (
          /* Protection receipt card */
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="space-y-4"
          >
            <div className="relative overflow-hidden rounded-[22px] border border-slate-800 bg-[#0B1120] text-white shadow-xl">
              <div
                className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#3B82F6]/30 blur-3xl"
                aria-hidden="true"
              />
              <div className="h-[3px] w-full bg-gradient-to-r from-[#2563EB] via-[#60A5FA] to-[#3B82F6]" />

              <div className="relative z-10 flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
                  <span>{copy.receiptTitle}</span>
                </div>
                {receipt.mode === "mainnet" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {copy.confirmedOnSolana}
                  </span>
                ) : (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                    {copy.demoReceipt}
                  </span>
                )}
              </div>

              <div className="relative z-10 p-5">
                <div className="text-[11px] font-medium text-[#93C5FD]">{copy.receiptSubtitle}</div>
                <h2 className="mt-1 text-xl font-bold leading-snug tracking-tight text-white">
                  {planHeadline(receipt.plan, copy).title}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {receipt.mode === "mainnet" ? `${venueLabel} · OrbitFlare RPC` : venueLabel}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3 tabular-nums">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="text-[11px] text-slate-400">{copy.upfrontFee}</div>
                    <div className="mt-1 text-xl font-bold text-white">
                      {formatUsdExact(figures.costUsd)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="text-[11px] text-slate-400">{copy.downsideOffset}</div>
                    {figures.offsetUsd === undefined ? (
                      <div className="mt-1 text-xs text-slate-300">{copy.noPayoutInRange}</div>
                    ) : (
                      <div className="mt-1 text-xl font-bold text-emerald-400">
                        +{formatUsdCompact(figures.offsetUsd)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-xs text-slate-400 tabular-nums">
                  <span>{copy.receiptVar(analytics.varMetrics.var95PctNw.toFixed(1))}</span>
                  {receipt.signature ? (
                    <a
                      href={`https://solscan.io/tx/${receipt.signature}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#60A5FA] hover:underline"
                    >
                      <span>{copy.viewSolscan}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span>{new Date(receipt.executedAtIso).toISOString().slice(11, 19)} UTC</span>
                  )}
                </div>
              </div>
            </div>

            {receipt.mode === "mainnet" && (
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={shareTweetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="solary-press col-span-2 flex items-center justify-center gap-1.5 rounded-full bg-[var(--solary-accent)] py-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{copy.shareOnX}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="solary-press flex items-center justify-center gap-1 rounded-full bg-[var(--solary-soft)] py-3 text-xs font-semibold text-[var(--solary-ink)] hover:opacity-85"
                >
                  {copiedReceipt ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--solary-green)]" />
                      <span>{copy.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copy.copyBtn}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="solary-press w-full rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] py-3 text-xs font-semibold hover:bg-[var(--solary-soft)]"
            >
              {copy.done}
            </button>
          </motion.div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[var(--solary-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-accent)]">
                    {venueLabel}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      plan.preventsLiquidation
                        ? "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                        : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
                    }`}
                  >
                    {plan.preventsLiquidation ? copy.preventsLiqBadge : copy.cushionsBadge}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-bold leading-snug tracking-tight">
                  {headline.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={nav.close}
                className="solary-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Switch between contextual remedies if multiple */}
            {plans.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {plans.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedIdx(i);
                      setBuilt(null);
                    }}
                    className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      i === selectedIdx
                        ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                        : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                    }`}
                  >
                    {item.kind === "margin_topup"
                      ? copy.kindMarginTopUp
                      : item.kind === "phoenix_venue_switch"
                        ? copy.kindPhoenixSwitch
                        : item.kind === "phoenix_delta_hedge"
                          ? copy.kindPhoenixDelta
                          : item.kind === "prediction_take_profit"
                            ? copy.kindTakeProfit
                            : copy.kindEventInsurance}
                  </button>
                ))}
              </div>
            )}

            {/* Plain-English explanation */}
            <p className="text-xs leading-relaxed text-[var(--solary-ink-2)]">{headline.summary}</p>

            {/* Interactive Recharts Before/After Curve OR 2-Column Binary Payoff Table */}
            {curveChart}

            {binaryPayoff && (
              <div className="rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4 text-xs tabular-nums">
                <div className="mb-2.5 font-semibold text-[var(--solary-ink-2)]">
                  {copy.payoffTitle}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[var(--solary-surface)] p-3 shadow-2xs">
                    <div className="font-semibold text-[var(--solary-green)]">{copy.ifYes}</div>
                    <div className="mt-1 text-[var(--solary-ink-3)]">
                      {copy.payoffBefore} {formatUsdCompact(binaryPayoff.ifYesBeforeUsd)}
                    </div>
                    <div className="font-bold text-[var(--solary-ink)]">
                      {copy.payoffAfter} {formatUsdCompact(binaryPayoff.ifYesAfterUsd)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--solary-surface)] p-3 shadow-2xs">
                    <div className="font-semibold text-[var(--solary-red)]">{copy.ifNo}</div>
                    <div className="mt-1 text-[var(--solary-ink-3)]">
                      {copy.payoffBefore} {formatUsdCompact(binaryPayoff.ifNoBeforeUsd)}
                    </div>
                    <div className="font-bold text-[var(--solary-green)]">
                      {copy.payoffAfter} {formatUsdCompact(binaryPayoff.ifNoAfterUsd)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Honest Key Figures Row */}
            <div className="grid grid-cols-3 gap-3 border-y border-[var(--solary-divider)] py-3.5 text-xs tabular-nums">
              <div>
                <div className="text-[var(--solary-ink-3)]">
                  {plan.kind === "event_insurance" ? copy.maxCost : copy.estFee}
                </div>
                <div className="mt-0.5 text-sm font-bold">{formatUsdExact(figures.costUsd)}</div>
                {plan.kind === "event_insurance" && figures.costUsd > plan.upfrontCostUsd && (
                  <div className="mt-0.5 text-[10px] text-[var(--solary-ink-3)]">
                    {copy.jupiterMinimum}
                  </div>
                )}
              </div>
              {figures.offsetUsd === undefined ? (
                <div className="col-span-2 text-[var(--solary-ink-2)]">{copy.noPayoutInRange}</div>
              ) : (
                <>
                  <div>
                    <div className="text-[var(--solary-ink-3)]">
                      {plan.collateralRequiredUsd > 0 ? copy.marginLocked : copy.maxPayoutOffset}
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-[var(--solary-green)]">
                      {plan.collateralRequiredUsd > 0
                        ? formatUsdCompact(plan.collateralRequiredUsd)
                        : `+${formatUsdCompact(figures.offsetUsd)}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[var(--solary-ink-3)]">
                      {plan.linearOrder
                        ? copy.deltaAfter
                        : plan.insuranceEfficiencyRatio
                          ? copy.payoffRatio
                          : copy.target}
                    </div>
                    <div className="mt-0.5 text-sm font-bold">
                      {plan.linearOrder
                        ? formatUsdCompact(plan.linearOrder.deltaAfterUsd, true)
                        : figures.payoffRatio
                          ? `${figures.payoffRatio.toFixed(1)}×`
                          : plan.topUpDetails
                            ? copy.bufferPct(plan.topUpDetails.targetDistPct)
                            : copy.active}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Pre-Signature Transparency Block */}
            <div className="space-y-1.5 text-xs text-[var(--solary-ink-2)]">
              <div className="flex justify-between">
                <span>{copy.executionRoute}</span>
                <span className="font-semibold text-[var(--solary-ink)]">{venueLabel}</span>
              </div>
              {signable && (
                <>
                  <div className="flex justify-between">
                    <span>{copy.preflight}</span>
                    {built?.simulation.ok ? (
                      <span className="font-semibold text-[var(--solary-green)]">
                        {copy.preflightPassed}
                      </span>
                    ) : (
                      <span className="font-semibold text-[var(--solary-ink)]">
                        {copy.preflightPending}
                      </span>
                    )}
                  </div>
                  {built && (
                    <div className="flex justify-between">
                      <span>{copy.quotedFill}</span>
                      <span className="font-semibold tabular-nums text-[var(--solary-ink)]">
                        {copy.quotedFillValue(
                          built.quoteSummary.expectedSharesOrUnits.toLocaleString("en-US"),
                          plan.kind === "event_insurance"
                            ? copy.contracts
                            : (plan.targetAsset ?? copy.units),
                          formatUsdExact(built.quoteSummary.estimatedFeeUsd)
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{copy.solDebited}</span>
                    <span className="font-semibold tabular-nums">
                      {!built
                        ? copy.fromSimulation
                        : typeof built.simulation.solDebit === "number"
                          ? `${built.simulation.solDebit.toFixed(6)} SOL`
                          : copy.notReported}
                    </span>
                  </div>
                </>
              )}
            </div>

            {Array.isArray(phoenixSteps) && phoenixSteps.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/80 p-4 text-xs">
                <div className="font-semibold text-[var(--solary-ink)]">
                  {copy.phoenixSetupTitle}
                </div>
                <ol className="space-y-1.5 text-[var(--solary-ink-2)]">
                  {[...phoenixSteps, "hedge" as const].map((step, i) => (
                    <li key={step} className="flex justify-between gap-3">
                      <span>
                        {`${i + 1}. ${
                          step === "register"
                            ? copy.phoenixRegisterStep
                            : step === "deposit"
                              ? `${copy.phoenixDepositStep} · ${formatUsdExact(plan.collateralRequiredUsd)} USDC`
                              : copy.phoenixHedgeStep
                        }`}
                      </span>
                      <span
                        className={`shrink-0 font-semibold ${
                          i < stepsDone
                            ? "text-[var(--solary-green)]"
                            : i === stepsDone && stepState.status === "error"
                              ? "text-[var(--solary-red)]"
                              : "text-[var(--solary-ink)]"
                        }`}
                      >
                        {i < stepsDone
                          ? copy.stepDone
                          : i > stepsDone
                            ? copy.stepNext
                            : step === "hedge" || stepState.status === "idle"
                              ? copy.stepToSign
                              : stepState.status === "pending"
                                ? copy.stepPending
                                : copy.stepFailed}
                      </span>
                    </li>
                  ))}
                </ol>
                {currentStep && (
                  <>
                    {currentStep === "register" && (
                      <p className="text-[var(--solary-ink-3)]">{copy.phoenixRegisterNote}</p>
                    )}
                    <div className="flex justify-between gap-3 border-t border-[var(--solary-divider)] pt-2 text-[var(--solary-ink-2)]">
                      <span>{copy.phoenixSolCost}</span>
                      <span className="font-semibold tabular-nums text-[var(--solary-ink)]">
                        {stepCost}
                      </span>
                    </div>
                    {stepState.status === "error" && (
                      <div className="rounded-xl bg-[var(--solary-red-soft)] px-3 py-2 font-medium text-[var(--solary-red)]">
                        {stepState.message}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {accountError && (
              <div className="rounded-xl bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--solary-red)]">
                {`${copy.phoenixReadFailed} ${accountError}`}
              </div>
            )}

            {execError && (
              <div className="rounded-xl bg-[var(--solary-red-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--solary-red)]">
                {execError}
              </div>
            )}

            {/* Watch-Only Guard vs Live Signing */}
            {!signable ? (
              <div className="rounded-xl bg-[var(--solary-soft)] px-3.5 py-2.5 text-xs text-[var(--solary-ink-2)]">
                {plan.kind === "phoenix_venue_switch"
                  ? copy.manualSwitch(venueLabel)
                  : plan.kind === "event_insurance"
                    ? copy.nothingToSign
                    : copy.adviceOnly}
              </div>
            ) : isWatchOnly ? (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWalletConnect();
                  }}
                  className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] py-3.5 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90"
                >
                  <Wallet className="h-4 w-4 text-[#60A5FA]" />
                  <span>{copy.connectToExecute}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void runConfirmation(true)}
                  className="w-full py-1.5 text-center text-xs font-medium text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                >
                  {copy.previewDemo}
                </button>
              </div>
            ) : accountError ? (
              <button
                type="button"
                onClick={() => setAccountRetry((n) => n + 1)}
                className="solary-press w-full rounded-full bg-[var(--solary-ink)] py-3.5 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90"
              >
                {home.retry}
              </button>
            ) : phoenixSteps === "checking" ? (
              <div className="rounded-xl bg-[var(--solary-soft)] px-3.5 py-2.5 text-xs text-[var(--solary-ink-2)]">
                {copy.phoenixChecking}
              </div>
            ) : currentStep ? (
              <button
                type="button"
                disabled={stepState.status === "pending"}
                onClick={() => void runPhoenixStep()}
                className="solary-press flex w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-accent)] py-3.5 text-xs font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-60"
              >
                <Wallet className="h-4 w-4" />
                <span>
                  {stepState.status === "pending"
                    ? copy.stepPending
                    : currentStep === "register"
                      ? copy.phoenixRegisterStep
                      : copy.phoenixDepositStep}
                </span>
              </button>
            ) : (
              <div className="pt-1">
                <div className="md:hidden">
                  <SlideToConfirm
                    label={submitting ? copy.signingInWallet : copy.slideToConfirm}
                    disabled={submitting}
                    onConfirm={() => void runConfirmation(false)}
                  />
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void runConfirmation(false)}
                  className="solary-press hidden w-full items-center justify-center gap-2 rounded-full bg-[var(--solary-accent)] py-3.5 text-xs font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-60 md:flex"
                >
                  <Shield className="h-4 w-4" />
                  <span>{submitting ? copy.awaitingSignature : copy.confirmAndSign}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </SolaryDrawer>
  );
}
