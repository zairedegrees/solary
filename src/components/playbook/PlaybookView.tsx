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

/**
 * Tactile iOS / Revolut rounded pill toggle switch.
 */
function PillSwitch({
  checked,
  accent = false,
  label,
  onToggle,
}: {
  checked: boolean;
  accent?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`solary-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
        checked
          ? accent
            ? "bg-[var(--solary-accent)]"
            : "bg-[var(--solary-ink)]"
          : "bg-[var(--solary-soft)]"
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

/**
 * Neo-Bank Modular Playbook:
 * Rounded Smart Presets row + 2 spacious Bento cards for 11 KPIs and 6 risk guardrails.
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
    <div className="space-y-5">
      {/* Header + 3 Smart Preset Cards */}
      <section className="solary-bento p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{copy.playbook.heading}</h1>
            <p className="mt-1 text-xs text-[var(--solary-ink-2)]">{copy.playbook.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={resetWorkspace}
            className="solary-press inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{copy.playbook.resetDefaults}</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PRESET_IDS.map((presetId) => {
            const active = config.activePreset === presetId;
            const isSuggested = recommendedPreset === presetId;
            const meta = copy.playbook.presetLabels[presetId];
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applySmartPreset(presetId)}
                className={`solary-press rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-[var(--solary-on-ink)] shadow-sm"
                    : "border-[var(--solary-border)] bg-[var(--solary-ground)]/60 text-[var(--solary-ink)] hover:bg-[var(--solary-soft)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{meta.name}</span>
                  {isSuggested && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-[var(--solary-accent)] text-white"
                          : "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                      }`}
                    >
                      {copy.playbook.recommended}
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1.5 text-xs leading-relaxed ${
                    active ? "opacity-80" : "text-[var(--solary-ink-2)]"
                  }`}
                >
                  {meta.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column Bento Cards: KPIs | Guardrails */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Modular KPIs */}
        <section className="solary-bento overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold tracking-tight text-[var(--solary-ink)]">
                {copy.playbook.kpisTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--solary-ink-3)]">
                {copy.playbook.kpisSubtitle}
              </p>
            </div>
            <span className="rounded-full bg-[var(--solary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--solary-ink-2)] tabular-nums">
              {config.enabledKpis.length}/{KPI_IDS.length}
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {KPI_IDS.map((kpiId) => {
              const checked = config.enabledKpis.includes(kpiId);
              const meta = copy.kpi[kpiId];
              return (
                <div key={kpiId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--solary-ink)]">
                      {meta.label}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                  </div>
                  <PillSwitch
                    checked={checked}
                    label={meta.label}
                    onToggle={() => toggleKpi(kpiId)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Modular Hedge Guardrails */}
        <section className="solary-bento overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold tracking-tight text-[var(--solary-ink)]">
                {copy.playbook.rulesTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--solary-ink-3)]">
                {copy.playbook.rulesSubtitle}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--solary-green-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--solary-green)]">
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
                      <div className="text-sm font-semibold text-[var(--solary-ink)]">
                        {meta.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                    </div>
                    <PillSwitch
                      checked={current.enabled}
                      accent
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
                      <span className="w-24 shrink-0 rounded-full bg-[var(--solary-soft)] px-2.5 py-1 text-center text-xs font-semibold text-[var(--solary-ink)] tabular-nums">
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
