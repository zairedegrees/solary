import { create } from "zustand";
import { persist } from "zustand/middleware";

import { createPresetWorkspace } from "@/lib/quant";
import type { HedgeRuleId, KpiId, SmartPresetId, WorkspaceConfig } from "@/types/portfolio";

export type AppTabId = "portfolio" | "simulate" | "playbook";
export type WalletSourceMode = "preset" | "watch" | "connected" | "showcase";
export type DemoPresetId = "hybrid" | "perp" | "prediction";

export interface WorkspaceState {
  activeTab: AppTabId;
  walletMode: WalletSourceMode;
  activeDemoPreset: DemoPresetId;
  watchWallets: string[];
  config: WorkspaceConfig;
  /** Tracks whether the user manually customized KPIs/rules (disables auto-preset overwrite). */
  hasManualConfig: boolean;

  setActiveTab: (tab: AppTabId) => void;
  selectDemoPreset: (preset: DemoPresetId) => void;
  selectShowcase: () => void;
  useConnectedWallet: () => void;
  addWatchWallet: (address: string) => void;
  removeWatchWallet: (address: string) => void;
  applySmartPreset: (preset: Exclude<SmartPresetId, "custom">) => void;
  syncRecommendedPreset: (recommended: Exclude<SmartPresetId, "custom">) => void;
  toggleKpi: (kpi: KpiId) => void;
  toggleHedgeRule: (ruleId: HedgeRuleId) => void;
  setHedgeRuleThreshold: (ruleId: HedgeRuleId, threshold: number) => void;
  resetWorkspace: () => void;
}

const INITIAL_CONFIG = createPresetWorkspace("wealth");

/**
 * Persisted client store powering Solary's modular KPIs, custom Hedge Playbook rules,
 * multi-wallet watch-only addresses, and 3-tab mobile-first navigation.
 */
export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      activeTab: "portfolio",
      walletMode: "preset",
      activeDemoPreset: "hybrid",
      watchWallets: [],
      config: INITIAL_CONFIG,
      hasManualConfig: false,

      setActiveTab: (activeTab) => set({ activeTab }),

      selectDemoPreset: (activeDemoPreset) =>
        set({
          walletMode: "preset",
          activeDemoPreset,
          hasManualConfig: false,
        }),

      selectShowcase: () =>
        set({
          walletMode: "showcase",
          hasManualConfig: false,
        }),

      useConnectedWallet: () =>
        set({
          walletMode: "connected",
          hasManualConfig: false,
        }),

      addWatchWallet: (address) =>
        set((state) => {
          const clean = address.trim();
          if (!clean) return state;
          const exists = state.watchWallets.includes(clean);
          const next = exists ? state.watchWallets : [...state.watchWallets, clean].slice(0, 5);
          return {
            walletMode: "watch",
            watchWallets: next,
            hasManualConfig: false,
          };
        }),

      removeWatchWallet: (address) =>
        set((state) => {
          const next = state.watchWallets.filter((w) => w !== address);
          return {
            watchWallets: next,
            walletMode:
              next.length === 0 && state.walletMode === "watch" ? "preset" : state.walletMode,
          };
        }),

      applySmartPreset: (preset) =>
        set({
          config: createPresetWorkspace(preset),
          hasManualConfig: true,
        }),

      syncRecommendedPreset: (recommended) =>
        set((state) => {
          // POURQUOI: Ne jamais écraser un Playbook personnalisé manuellement par le trader ;
          // l'auto-détection ne s'applique qu'aux réglages par défaut lors d'un changement de wallet.
          if (state.hasManualConfig || state.config.activePreset === recommended) {
            return state;
          }
          return { config: createPresetWorkspace(recommended) };
        }),

      toggleKpi: (kpi) =>
        set((state) => {
          const exists = state.config.enabledKpis.includes(kpi);
          const nextKpis = exists
            ? state.config.enabledKpis.filter((item) => item !== kpi)
            : [...state.config.enabledKpis, kpi];
          return {
            hasManualConfig: true,
            config: {
              ...state.config,
              activePreset: "custom",
              enabledKpis: nextKpis,
            },
          };
        }),

      toggleHedgeRule: (ruleId) =>
        set((state) => ({
          hasManualConfig: true,
          config: {
            ...state.config,
            activePreset: "custom",
            hedgeRules: {
              ...state.config.hedgeRules,
              [ruleId]: {
                ...state.config.hedgeRules[ruleId],
                enabled: !state.config.hedgeRules[ruleId].enabled,
              },
            },
          },
        })),

      setHedgeRuleThreshold: (ruleId, threshold) =>
        set((state) => ({
          hasManualConfig: true,
          config: {
            ...state.config,
            activePreset: "custom",
            hedgeRules: {
              ...state.config.hedgeRules,
              [ruleId]: {
                ...state.config.hedgeRules[ruleId],
                threshold,
              },
            },
          },
        })),

      resetWorkspace: () =>
        set({
          config: createPresetWorkspace("wealth"),
          hasManualConfig: false,
        }),
    }),
    {
      name: "solary-workspace-v1",
      partialize: (state) => ({
        watchWallets: state.watchWallets,
        config: state.config,
        hasManualConfig: state.hasManualConfig,
      }),
    }
  )
);
