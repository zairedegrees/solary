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
 * Braun / Dieter Rams rectangular hardware rocker switch.
 */
function HardwareSwitch({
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
      className={`solary-press font-mono-num flex h-7 w-14 shrink-0 items-center justify-between border px-1.5 text-[9px] font-bold tracking-[0.06em] uppercase transition-colors ${
        checked
          ? accent
            ? "border-[var(--solary-accent)] bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
            : "border-[var(--solary-ink)] bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
          : "border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-3)]"
      }`}
    >
      <span>{checked ? "ON" : "OFF"}</span>
      <span
        className={`h-3.5 w-2 ${
          checked ? "bg-[var(--solary-on-ink)]" : "bg-[var(--solary-border)]"
        }`}
      />
    </button>
  );
}

/**
 * Swiss Instrument Modular Playbook:
 * Smart Presets strip + 2-column 1px matrix for 11 KPIs and 6 calibrated non-custodial guardrails.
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
    <div className="divide-y divide-[var(--solary-border)] bg-[var(--solary-surface)]">
      {/* Header + 3 Smart Presets stitched into a 1px strip */}
      <section className="bg-[var(--solary-surface-elevated)]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-7">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                04
              </span>
              <h1 className="text-xl font-bold tracking-tight">{copy.playbook.heading}</h1>
            </div>
            <p className="mt-1 text-xs text-[var(--solary-ink-2)]">{copy.playbook.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={resetWorkspace}
            className="solary-press font-mono-num flex items-center gap-1.5 border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3 py-1.5 text-[10px] font-bold tracking-[0.08em] text-[var(--solary-ink-2)] uppercase hover:text-[var(--solary-ink)]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{copy.playbook.resetDefaults}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 border-t border-[var(--solary-border)] sm:grid-cols-3">
          {PRESET_IDS.map((presetId, idx) => {
            const active = config.activePreset === presetId;
            const isSuggested = recommendedPreset === presetId;
            const meta = copy.playbook.presetLabels[presetId];
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applySmartPreset(presetId)}
                className={`solary-press relative border-b border-[var(--solary-border)] p-4 text-left transition-colors sm:border-r sm:border-b-0 sm:last:border-r-0 ${
                  active
                    ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                    : "bg-[var(--solary-surface)] text-[var(--solary-ink)] hover:bg-[var(--solary-ground)]"
                }`}
              >
                {active && (
                  <span className="absolute inset-x-0 top-0 h-[3px] bg-[var(--solary-accent)]" />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">
                    <span className="font-mono-num mr-1.5 text-[10px] opacity-60">P{idx + 1}</span>
                    {meta.name}
                  </span>
                  {isSuggested && (
                    <span
                      className={`font-mono-num px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        active
                          ? "bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                          : "bg-[var(--solary-green-soft)] text-[var(--solary-green)]"
                      }`}
                    >
                      {copy.playbook.recommended}
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1.5 text-xs ${
                    active ? "opacity-80" : "text-[var(--solary-ink-3)]"
                  }`}
                >
                  {meta.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-Column 1px Matrix: KPIs | Guardrails */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Modular KPIs */}
        <section className="lg:col-span-6 lg:border-r lg:border-[var(--solary-border)]">
          <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3.5">
            <div>
              <h2 className="font-tech-label text-[var(--solary-ink)]">
                {copy.playbook.kpisTitle}
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--solary-ink-3)]">
                {copy.playbook.kpisSubtitle}
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[var(--solary-ink-2)]">
              [{config.enabledKpis.length}/{KPI_IDS.length}]
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {KPI_IDS.map((kpiId, idx) => {
              const checked = config.enabledKpis.includes(kpiId);
              const meta = copy.kpi[kpiId];
              return (
                <div key={kpiId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className="font-mono-num text-[10px] text-[var(--solary-ink-3)]">
                        K{String(idx + 1).padStart(2, "0")}
                      </span>
                      <span>{meta.label}</span>
                      {kpiId === "var95" && (
                        <span className="font-mono-num bg-[var(--solary-accent-soft)] px-1.5 py-0.2 text-[9px] font-bold text-[var(--solary-accent)]">
                          VAR
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                  </div>
                  <HardwareSwitch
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
        <section className="border-t border-[var(--solary-border)] lg:col-span-6 lg:border-t-0">
          <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3.5">
            <div>
              <h2 className="font-tech-label text-[var(--solary-ink)]">
                {copy.playbook.rulesTitle}
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--solary-ink-3)]">
                {copy.playbook.rulesSubtitle}
              </p>
            </div>
            <span className="font-mono-num inline-flex shrink-0 items-center gap-1 border border-[var(--solary-green)]/40 bg-[var(--solary-green-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--solary-green)] uppercase">
              <ShieldCheck className="h-3 w-3" />
              {copy.playbook.selectedCount(recommendations.length)}
            </span>
          </div>

          <div className="divide-y divide-[var(--solary-divider)]">
            {RULE_BOUNDS.map((rule, idx) => {
              const current = config.hedgeRules[rule.id] ?? DEFAULT_HEDGE_RULES[rule.id];
              const meta = copy.playbook.ruleMeta[rule.id];
              return (
                <div key={rule.id} className="space-y-3 px-5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <span className="font-mono-num text-[10px] text-[var(--solary-ink-3)]">
                          R{String(idx + 1).padStart(2, "0")}
                        </span>
                        <span>{meta.name}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--solary-ink-3)]">{meta.desc}</div>
                    </div>
                    <HardwareSwitch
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
                      <span className="font-mono-num w-28 shrink-0 text-right text-xs font-bold text-[var(--solary-ink)]">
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
