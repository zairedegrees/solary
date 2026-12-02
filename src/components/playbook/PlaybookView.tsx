"use client";

import { RotateCcw, ShieldCheck } from "lucide-react";

import type { DetailedHedgePlan } from "@/lib/quant";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { HedgeRuleId, KpiId, SmartPresetId } from "@/types/portfolio";

interface PlaybookViewProps {
  recommendations: DetailedHedgePlan[];
  recommendedPreset: Exclude<SmartPresetId, "custom">;
}

const PRESET_CARDS: ReadonlyArray<{
  id: Exclude<SmartPresetId, "custom">;
  label: string;
  tagline: string;
}> = [
  { id: "wealth", label: "Wealth 360°", tagline: "Balanced overview & fees" },
  { id: "perp", label: "Perp Risk Desk", tagline: "Carry bleed, liq & leverage" },
  { id: "prediction", label: "Prediction Hunter", tagline: "True PnL, locked cash & dates" },
];

const KPI_OPTIONS: ReadonlyArray<{ id: KpiId; label: string; description: string }> = [
  {
    id: "dailyBleed",
    label: "Daily carry fees",
    description: "Perp borrow & funding cost per day",
  },
  { id: "closestLiq", label: "Liquidation buffer", description: "Closest distance to liquidation" },
  { id: "freeCash", label: "Available cash", description: "Unencumbered stablecoins & SOL" },
  {
    id: "lockedCapital",
    label: "Locked capital",
    description: "Margin, resting orders & open bets",
  },
  {
    id: "netDelta",
    label: "Net exposure",
    description: "Signed exposure across spot, perps & bets",
  },
  {
    id: "feeRunway",
    label: "Fee runway",
    description: "Days until fees drain margin if price stays flat",
  },
  {
    id: "diversification",
    label: "Diversification",
    description: "Portfolio spread score out of 100",
  },
  {
    id: "predictionTruePnl",
    label: "True prediction PnL",
    description: "Includes unredeemed expired losses",
  },
  {
    id: "nextResolution",
    label: "Next resolution",
    description: "Closest open event settlement date",
  },
  {
    id: "effectiveLeverage",
    label: "Effective leverage",
    description: "Total perp notional divided by Net Worth",
  },
];

const RULE_OPTIONS: ReadonlyArray<{
  id: HedgeRuleId;
  label: string;
  description: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}> = [
  {
    id: "liquidationGuard",
    label: "Liquidation Guard",
    description: "Suggests Margin Top-Up or Delta Shield when buffer drops below threshold",
    unit: "%",
    min: 5,
    max: 30,
    step: 1,
  },
  {
    id: "feeBleedGuard",
    label: "Carry Fee Guard",
    description: "Flags high-bleed perps and calculates Phoenix switch payback days",
    unit: "% APR",
    min: 10,
    max: 150,
    step: 5,
  },
  {
    id: "eventConcentrationGuard",
    label: "Concentration Guard",
    description: "Suggests Event Insurance or partial profit-taking when one risk dominates",
    unit: "% NW",
    min: 20,
    max: 80,
    step: 5,
  },
  {
    id: "resolutionCountdownGuard",
    label: "Resolution Countdown",
    description: "Alerts before an open prediction market settles so you can trim or hedge",
    unit: "d",
    min: 1,
    max: 14,
    step: 1,
  },
  {
    id: "deltaNeutralizer",
    label: "Delta Neutralizer",
    description: "Computes exact linear Phoenix inverse perp to neutralize net asset delta",
    unit: "%",
    min: 25,
    max: 100,
    step: 5,
  },
];

function ToggleSwitch({
  checked,
  tone = "ink",
  label,
  onToggle,
}: {
  checked: boolean;
  tone?: "ink" | "green";
  label: string;
  onToggle: () => void;
}) {
  const activeBg = tone === "green" ? "bg-[var(--solary-green)]" : "bg-[var(--solary-ink)]";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? activeBg : "bg-[#DFDDD6]"
      }`}
    >
      <span
        className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

/**
 * Modular Playbook view: lets any user switch between 3 Smart Presets in 1 tap,
 * toggle exactly which KPIs appear on Portfolio Home, and calibrate their own
 * non-custodial Hedge Rules & thresholds.
 */
export function PlaybookView({ recommendations, recommendedPreset }: PlaybookViewProps) {
  const config = useWorkspaceStore((s) => s.config);
  const applySmartPreset = useWorkspaceStore((s) => s.applySmartPreset);
  const toggleKpi = useWorkspaceStore((s) => s.toggleKpi);
  const toggleHedgeRule = useWorkspaceStore((s) => s.toggleHedgeRule);
  const setHedgeRuleThreshold = useWorkspaceStore((s) => s.setHedgeRuleThreshold);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);

  return (
    <div className="space-y-6">
      {/* Smart Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Your Playbook</h1>
            <p className="text-xs text-[var(--solary-ink-2)]">
              Pick a preset or toggle exactly the KPIs and risk guardrails you care about.
            </p>
          </div>
          <button
            type="button"
            onClick={resetWorkspace}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {PRESET_CARDS.map((p) => {
            const active = config.activePreset === p.id;
            const isSuggested = recommendedPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applySmartPreset(p.id)}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${
                  active
                    ? "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-white"
                    : "border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink)] hover:bg-[var(--solary-soft)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{p.label}</span>
                  {isSuggested && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-white/15 text-white"
                          : "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                      }`}
                    >
                      Auto fit
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1 text-xs ${
                    active ? "text-white/75" : "text-[var(--solary-ink-3)]"
                  }`}
                >
                  {p.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-column layout on Desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Modular KPIs */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">My KPIs</h2>
              <p className="text-xs text-[var(--solary-ink-3)]">Displayed on your Portfolio Home</p>
            </div>
            <span className="text-xs font-semibold text-[var(--solary-ink-2)] tabular-nums">
              {config.enabledKpis.length} / {KPI_OPTIONS.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {KPI_OPTIONS.map((item) => {
              const checked = config.enabledKpis.includes(item.id);
              return (
                <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{item.label}</div>
                    <div className="text-xs text-[var(--solary-ink-3)]">{item.description}</div>
                  </div>
                  <ToggleSwitch
                    checked={checked}
                    label={item.label}
                    onToggle={() => toggleKpi(item.id)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Modular Hedge Rules */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">My Protections (Hedge Rules)</h2>
              <p className="text-xs text-[var(--solary-ink-3)]">
                Suggests remedies only · You always sign in your wallet
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--solary-green-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--solary-green)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {recommendations.length} active
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {RULE_OPTIONS.map((rule) => {
              const current = config.hedgeRules[rule.id];
              return (
                <div key={rule.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{rule.label}</div>
                      <div className="text-xs text-[var(--solary-ink-3)]">{rule.description}</div>
                    </div>
                    <ToggleSwitch
                      checked={current.enabled}
                      tone="green"
                      label={rule.label}
                      onToggle={() => toggleHedgeRule(rule.id)}
                    />
                  </div>

                  {current.enabled && (
                    <div className="flex items-center gap-3 pt-1">
                      <input
                        type="range"
                        min={rule.min}
                        max={rule.max}
                        step={rule.step}
                        value={current.threshold}
                        onChange={(e) => setHedgeRuleThreshold(rule.id, Number(e.target.value))}
                        aria-label={`${rule.label} threshold`}
                        className="solary-slider flex-1"
                      />
                      <span className="w-20 shrink-0 text-right text-xs font-semibold text-[var(--solary-ink)] tabular-nums">
                        {current.threshold} {rule.unit}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
