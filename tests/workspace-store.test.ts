import { beforeEach, describe, expect, it } from "vitest";

import { useWorkspaceStore } from "@/stores/workspaceStore";

describe("useWorkspaceStore modular Playbook & multi-wallet state", () => {
  beforeEach(() => {
    useWorkspaceStore.getState().resetWorkspace();
    useWorkspaceStore.setState({
      activeTab: "portfolio",
      walletMode: "preset",
      activeDemoPreset: "hybrid",
      watchWallets: [],
      hasManualConfig: false,
    });
  });

  it("auto-switches Smart Preset for prediction-only wallets unless user customized manually", () => {
    useWorkspaceStore.getState().syncRecommendedPreset("prediction");
    expect(useWorkspaceStore.getState().config.activePreset).toBe("prediction");
    expect(useWorkspaceStore.getState().config.enabledKpis).toContain("predictionTruePnl");
    expect(useWorkspaceStore.getState().config.enabledKpis).not.toContain("closestLiq");

    // Manual toggle locks auto-overwrite
    useWorkspaceStore.getState().toggleKpi("dailyBleed");
    expect(useWorkspaceStore.getState().hasManualConfig).toBe(true);
    expect(useWorkspaceStore.getState().config.activePreset).toBe("custom");

    useWorkspaceStore.getState().syncRecommendedPreset("perp");
    expect(useWorkspaceStore.getState().config.activePreset).toBe("custom");
  });

  it("updates hedge rule toggles and thresholds cleanly", () => {
    useWorkspaceStore.getState().setHedgeRuleThreshold("feeBleedGuard", 60);
    expect(useWorkspaceStore.getState().config.hedgeRules.feeBleedGuard.threshold).toBe(60);

    useWorkspaceStore.getState().toggleHedgeRule("deltaNeutralizer");
    expect(useWorkspaceStore.getState().config.hedgeRules.deltaNeutralizer.enabled).toBe(true);
  });

  it("adds and removes watch-only wallets up to 5 max and falls back cleanly when emptied", () => {
    const store = useWorkspaceStore.getState();
    store.addWatchWallet("Wallet1");
    store.addWatchWallet("Wallet2");
    store.addWatchWallet("Wallet1"); // duplicate ignored

    expect(useWorkspaceStore.getState().walletMode).toBe("watch");
    expect(useWorkspaceStore.getState().watchWallets).toEqual(["Wallet1", "Wallet2"]);

    useWorkspaceStore.getState().removeWatchWallet("Wallet1");
    useWorkspaceStore.getState().removeWatchWallet("Wallet2");
    expect(useWorkspaceStore.getState().watchWallets).toEqual([]);
    expect(useWorkspaceStore.getState().walletMode).toBe("preset");
  });

  it("toggles Light/Dark theme, EN/FR locale, and the new 24h VaR cap rule", () => {
    const store = useWorkspaceStore.getState();
    expect(store.theme).toBe("light");
    expect(store.locale).toBe("en");

    store.toggleTheme();
    store.toggleLocale();
    store.setHedgeRuleThreshold("varCapGuard", 9);

    expect(useWorkspaceStore.getState().theme).toBe("dark");
    expect(useWorkspaceStore.getState().locale).toBe("fr");
    expect(useWorkspaceStore.getState().config.hedgeRules.varCapGuard.threshold).toBe(9);
  });
});
