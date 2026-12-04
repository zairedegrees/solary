import { create } from "zustand";
import { persist } from "zustand/middleware";

import { getCopy, type AppLocale, type AppTheme } from "@/lib/i18n";
import { createPresetWorkspace, DEFAULT_HEDGE_RULES } from "@/lib/quant";
import type {
  HedgeRuleConfig,
  HedgeRuleId,
  KpiId,
  SmartPresetId,
  WorkspaceConfig,
} from "@/types/portfolio";

export type AppTabId = "portfolio" | "simulate" | "intel" | "playbook";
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
  /** Visual theme (defaults to Light Editorial for Finary clarity; Dark Trading Desk toggleable). */
  theme: AppTheme;
  /** UI language (defaults to English for international Solana judges; FR toggleable). */
  locale: AppLocale;

  setActiveTab: (tab: AppTabId) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setLocale: (locale: AppLocale) => void;
  toggleLocale: () => void;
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

function mergeHedgeRules(persisted: unknown): Record<HedgeRuleId, HedgeRuleConfig> {
  const saved = (persisted ?? {}) as Partial<Record<HedgeRuleId, Partial<HedgeRuleConfig> | null>>;
  const rules = { ...DEFAULT_HEDGE_RULES };
  for (const id of Object.keys(rules) as HedgeRuleId[]) {
    const { enabled, threshold } = saved[id] ?? {};
    rules[id] = {
      id,
      enabled: typeof enabled === "boolean" ? enabled : rules[id].enabled,
      threshold:
        typeof threshold === "number" && Number.isFinite(threshold)
          ? threshold
          : rules[id].threshold,
    };
  }
  return rules;
}

/**
 * Persisted client store powering Solary's modular KPIs, custom Hedge Playbook rules,
 * Light/Dark theme, EN/FR locale, multi-wallet watch-only addresses, and 4-tab navigation.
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
      theme: "light",
      locale: "en",

      setActiveTab: (activeTab) => set({ activeTab }),

      setTheme: (theme) => set({ theme }),

      toggleTheme: () => set((state) => ({ theme: state.theme === "light" ? "dark" : "light" })),

      setLocale: (locale) => set({ locale }),

      toggleLocale: () => set((state) => ({ locale: state.locale === "en" ? "fr" : "en" })),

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
        set((state) => {
          const currentRule = state.config.hedgeRules[ruleId] ?? DEFAULT_HEDGE_RULES[ruleId];
          return {
            hasManualConfig: true,
            config: {
              ...state.config,
              activePreset: "custom",
              hedgeRules: {
                ...DEFAULT_HEDGE_RULES,
                ...state.config.hedgeRules,
                [ruleId]: {
                  ...currentRule,
                  enabled: !currentRule.enabled,
                },
              },
            },
          };
        }),

      setHedgeRuleThreshold: (ruleId, threshold) =>
        set((state) => {
          const currentRule = state.config.hedgeRules[ruleId] ?? DEFAULT_HEDGE_RULES[ruleId];
          return {
            hasManualConfig: true,
            config: {
              ...state.config,
              activePreset: "custom",
              hedgeRules: {
                ...DEFAULT_HEDGE_RULES,
                ...state.config.hedgeRules,
                [ruleId]: {
                  ...currentRule,
                  threshold,
                },
              },
            },
          };
        }),

      resetWorkspace: () =>
        set({
          config: createPresetWorkspace("wealth"),
          hasManualConfig: false,
        }),
    }),
    {
      name: "solary-workspace-v1",
      partialize: (state) => ({
        walletMode: state.walletMode,
        activeDemoPreset: state.activeDemoPreset,
        watchWallets: state.watchWallets,
        config: state.config,
        hasManualConfig: state.hasManualConfig,
        theme: state.theme,
        locale: state.locale,
      }),
      // POURQUOI: Fusion défensive lors de la réhydratation localStorage afin que l'ajout
      // de nouvelles règles (ex: varCapGuard) ou préférences (theme/locale) ne casse jamais un profil existant.
      // Chaque champ est revalidé : un KPI renommé ou une valeur corrompue retombe sur le défaut au lieu de planter l'app.
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<WorkspaceState>;
        const watchWallets = Array.isArray(persisted.watchWallets)
          ? persisted.watchWallets.filter((w): w is string => typeof w === "string").slice(0, 5)
          : [];
        const knownKpis = getCopy("en").kpi;
        const isPreset = (p: unknown): p is Exclude<SmartPresetId, "custom"> =>
          p === "wealth" || p === "perp" || p === "prediction";
        const config = persisted.config;
        const hasManualConfig = persisted.hasManualConfig === true;
        const mergedConfig: WorkspaceConfig =
          config && !hasManualConfig && config.activePreset !== "custom"
            ? isPreset(config.activePreset)
              ? createPresetWorkspace(config.activePreset)
              : currentState.config
            : config && Array.isArray(config.enabledKpis)
              ? {
                  activePreset: isPreset(config.activePreset) ? config.activePreset : "custom",
                  enabledKpis: config.enabledKpis.filter((id) => Object.hasOwn(knownKpis, id)),
                  hedgeRules: mergeHedgeRules(config.hedgeRules),
                }
              : currentState.config;
        const walletMode: WalletSourceMode =
          persisted.walletMode === "showcase" ||
          (persisted.walletMode === "watch" && watchWallets.length > 0)
            ? persisted.walletMode
            : "preset";

        return {
          ...currentState,
          walletMode,
          activeDemoPreset:
            persisted.activeDemoPreset === "perp" || persisted.activeDemoPreset === "prediction"
              ? persisted.activeDemoPreset
              : "hybrid",
          watchWallets,
          config: mergedConfig,
          hasManualConfig,
          theme: persisted.theme === "dark" ? "dark" : "light",
          locale: persisted.locale === "fr" ? "fr" : "en",
        };
      },
    }
  )
);
