"use client";

import { RotateCcw, ShieldCheck } from "lucide-react";

import { getCopy } from "@/lib/i18n";
import { DEFAULT_HEDGE_RULES, type DetailedHedgePlan } from "@/lib/quant";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { HedgeRuleId, KpiId, SmartPresetId } from "@/types/portfolio";

interface PlaybookViewProps {
  recommendations: DetailedHedgePlan[];
  recommendedPreset: Exclude<SmartPresetId, "custom">;
}

const PRESET_IDS: ReadonlyArray<Exclude<SmartPresetId, "custom">> = [
  "wealth",
  "perp",
  "prediction",
];

const KPI_IDS: ReadonlyArray<KpiId> = [
  "var95",
  "dailyBleed",
  "closestLiq",
  "freeCash",
  "lockedCapital",
  "netDelta",
  "feeRunway",
  "diversification",
  "predictionTruePnl",
  "nextResolution",
  "effectiveLeverage",
];

const RULE_BOUNDS: ReadonlyArray<{
  id: HedgeRuleId;
  min: number;
  max: number;
  step: number;
}> = [
  { id: "liquidationGuard", min: 5, max: 30, step: 1 },
  { id: "varCapGuard", min: 4, max: 35, step: 1 },
  { id: "feeBleedGuard", min: 10, max: 150, step: 5 },
  { id: "eventConcentrationGuard", min: 20, max: 80, step: 5 },
  { id: "resolutionCountdownGuard", min: 1, max: 14, step: 1 },
  { id: "deltaNeutralizer", min: 25, max: 100, step: 5 },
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
  const thumbBg = checked && tone === "ink" ? "bg-[var(--solary-on-ink)]" : "bg-white";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? activeBg : "bg-[var(--solary-border)]"
      }`}
    >
      <span
        className={`absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full shadow-sm transition-transform ${thumbBg} ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

/**
 * Modular Playbook view: lets any user switch between 3 Smart Presets in 1 tap,
 * toggle exactly which KPIs (including 24h 95% VaR) appear on Portfolio Home,
 * and calibrate their own non-custodial Hedge Rules & thresholds.
 */
export function PlaybookView({ recommendations, recommendedPreset }: PlaybookViewProps) {
  const config = useWorkspaceStore((s) => s.config);
  const locale = useWorkspaceStore((s) => s.locale);
  const applySmartPreset = useWorkspaceStore((s) => s.applySmartPreset);
  const toggleKpi = useWorkspaceStore((s) => s.toggleKpi);
  const toggleHedgeRule = useWorkspaceStore((s) => s.toggleHedgeRule);
  const setHedgeRuleThreshold = useWorkspaceStore((s) => s.setHedgeRuleThreshold);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);

  const copy = getCopy(locale);

  return (
    <div className="space-y-6">
      {/* Smart Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">{copy.playbook.heading}</h1>
            <p className="text-xs text-[var(--solary-ink-2)]">{copy.playbook.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={resetWorkspace}
            className="flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{copy.playbook.resetDefaults}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {PRESET_IDS.map((presetId) => {
            const active = config.activePreset === presetId;
            const isSuggested = recommendedPreset === presetId;
            const meta = copy.playbook.presetLabels[presetId];
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applySmartPreset(presetId)}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${
                  active
                    ? "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                    : "border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink)] hover:bg-[var(--solary-soft)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{meta.name}</span>
                  {isSuggested && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-[var(--solary-on-ink)]/15 text-[var(--solary-on-ink)]"
                          : "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                      }`}
                    >
                      {copy.playbook.recommended}
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1 text-xs ${active ? "opacity-80" : "text-[var(--solary-ink-3)]"}`}
                >
                  {meta.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-column layout on Desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Modular KPIs (11 metrics incl. 24h 95% VaR) */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">{copy.playbook.kpisTitle}</h2>
              <p className="text-xs text-[var(--solary-ink-3)]">{copy.playbook.kpisSubtitle}</p>
            </div>
            <span className="text-xs font-semibold text-[var(--solary-ink-2)] tabular-nums">
              {config.enabledKpis.length} / {KPI_IDS.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {KPI_IDS.map((kpiId) => {
              const checked = config.enabledKpis.includes(kpiId);
              const meta = copy.kpi[kpiId];
              return (
                <div key={kpiId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-medium">
                      <span>{meta.label}</span>
                      {kpiId === "var95" && (
                        <span className="rounded bg-[var(--solary-amber-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--solary-amber)]">
                          VaR
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                  </div>
                  <ToggleSwitch
                    checked={checked}
                    label={meta.label}
                    onToggle={() => toggleKpi(kpiId)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Modular Hedge Rules (6 guardrails incl. VaR Cap) */}
        <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">{copy.playbook.rulesTitle}</h2>
              <p className="text-xs text-[var(--solary-ink-3)]">{copy.playbook.rulesSubtitle}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--solary-green-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--solary-green)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {copy.playbook.selectedCount(recommendations.length)}
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {RULE_BOUNDS.map((rule) => {
              const current = config.hedgeRules[rule.id] ?? DEFAULT_HEDGE_RULES[rule.id];
              const meta = copy.playbook.ruleMeta[rule.id];
              return (
                <div key={rule.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{meta.name}</div>
                      <div className="text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                    </div>
                    <ToggleSwitch
                      checked={current.enabled}
                      tone="green"
                      label={meta.name}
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
                        aria-label={`${meta.name} ${copy.playbook.thresholdLabel}`}
                        className="solary-slider flex-1"
                      />
                      <span className="w-28 shrink-0 text-right text-xs font-semibold text-[var(--solary-ink)] tabular-nums">
                        {current.threshold} {meta.unit}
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
