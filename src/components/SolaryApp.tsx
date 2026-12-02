"use client";

import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { PlaybookView } from "@/components/playbook/PlaybookView";
import { WalletSwitcherSheet } from "@/components/wallet/WalletSwitcherSheet";
import { usePortfolioData } from "@/hooks/usePortfolioData";
import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";
import { useWorkspaceStore } from "@/stores/workspaceStore";

function formatUsd(val: number): string {
  return `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Root interactive Solary application shell.
 * Connects live OrbitFlare/Jupiter/Phoenix portfolio data to the 3-tab mobile-first UI
 * (Portfolio, Simulate, Playbook) and Wallet Switcher.
 */
export function SolaryApp() {
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const activeTab = useWorkspaceStore((s) => s.activeTab);
  const setActiveTab = useWorkspaceStore((s) => s.setActiveTab);
  const walletMode = useWorkspaceStore((s) => s.walletMode);
  const activeDemoPreset = useWorkspaceStore((s) => s.activeDemoPreset);
  const watchWallets = useWorkspaceStore((s) => s.watchWallets);

  const {
    snapshot,
    analytics,
    recommendations,
    warnings,
    isLoading,
    isFetching,
    error,
    refetch,
    isLiveMainnet,
    connectedAddress,
  } = usePortfolioData();

  const walletLabel =
    walletMode === "showcase"
      ? "Showcase"
      : walletMode === "connected" && connectedAddress
        ? `${connectedAddress.slice(0, 4)}…${connectedAddress.slice(-4)}`
        : walletMode === "watch" && watchWallets[0]
          ? `${watchWallets[0].slice(0, 4)}…${watchWallets[0].slice(-4)}`
          : (LIVE_DEMO_PRESETS.find((p) => p.id === activeDemoPreset)?.label ?? "Demo");

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        walletLabel={walletLabel}
        walletCount={snapshot?.wallets.length ?? 1}
        isLiveMainnet={isLiveMainnet}
        isDemo={snapshot?.isDemo ?? true}
        isFetching={isFetching}
        alertCount={recommendations.length}
        onOpenWalletSheet={() => setWalletSheetOpen(true)}
        onRefresh={() => void refetch()}
      >
        {error && (
          <div className="mb-4 rounded-2xl border border-[var(--solary-red)]/20 bg-[var(--solary-red-soft)] px-4 py-3 text-xs font-medium text-[var(--solary-red)]">
            {error}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="mb-4 rounded-2xl border border-[var(--solary-amber)]/20 bg-[var(--solary-amber-soft)] px-4 py-2.5 text-xs text-[var(--solary-amber)]">
            Partial data notice: {warnings[0]}
          </div>
        )}

        {activeTab === "playbook" ? (
          <PlaybookView
            recommendations={recommendations}
            recommendedPreset={analytics?.recommendedPreset ?? "wealth"}
          />
        ) : isLoading || !analytics || !snapshot ? (
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)]" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-surface)]"
                />
              ))}
            </div>
          </div>
        ) : activeTab === "portfolio" ? (
          <section className="space-y-4 rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-6">
            <div className="text-xs font-medium text-[var(--solary-ink-2)]">
              True Net Worth ({isLiveMainnet ? "Live Solana Mainnet" : "Sample Showcase"})
            </div>
            <div className="text-4xl font-bold tracking-[-0.03em] tabular-nums">
              {formatUsd(analytics.trueNetWorthUsd)}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[var(--solary-ink-2)] tabular-nums">
              <span>Spot &amp; Cash: {formatUsd(analytics.spotTotalUsd)}</span>
              <span>
                Perps ({analytics.perps.length}): {formatUsd(analytics.perpEquityUsd)}
              </span>
              <span>
                Predictions ({analytics.predictions.length}):{" "}
                {formatUsd(analytics.predictionMarkValueUsd)}
              </span>
              <span>Active Playbook Alerts: {recommendations.length}</span>
            </div>
          </section>
        ) : (
          <section className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] p-6 text-sm text-[var(--solary-ink-2)]">
            Interactive Stress-Test &amp; Resolution Calendar loads in Task 5 (baseline Net Worth:{" "}
            <span className="font-semibold text-[var(--solary-ink)] tabular-nums">
              {formatUsd(analytics.trueNetWorthUsd)}
            </span>
            ).
          </section>
        )}
      </AppShell>

      <WalletSwitcherSheet open={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />
    </>
  );
}
