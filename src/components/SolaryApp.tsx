"use client";

import { useMemo, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { PlaybookView } from "@/components/playbook/PlaybookView";
import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import {
  PositionDetailSheet,
  type SelectedPosition,
} from "@/components/portfolio/PositionDetailSheet";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { SimulateView } from "@/components/simulate/SimulateView";
import { WalletSwitcherSheet } from "@/components/wallet/WalletSwitcherSheet";
import { useHedgeExecution } from "@/hooks/useHedgeExecution";
import { usePortfolioData } from "@/hooks/usePortfolioData";
import { getPositionContextualRemedies, type DetailedHedgePlan } from "@/lib/quant";
import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";
import { useWorkspaceStore } from "@/stores/workspaceStore";

/**
 * Root interactive Solary PWA uniting live Solana Mainnet data, the 12-formula quant engine,
 * Portfolio Home, Simulate, Modular Playbook, Position Detail Sheet, Protect Sheet, and Wallet Switcher.
 */
export function SolaryApp() {
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<SelectedPosition | null>(null);
  const [protectModal, setProtectModal] = useState<{
    plans: DetailedHedgePlan[];
    initialIndex: number;
  } | null>(null);

  const activeTab = useWorkspaceStore((s) => s.activeTab);
  const setActiveTab = useWorkspaceStore((s) => s.setActiveTab);
  const walletMode = useWorkspaceStore((s) => s.walletMode);
  const activeDemoPreset = useWorkspaceStore((s) => s.activeDemoPreset);
  const watchWallets = useWorkspaceStore((s) => s.watchWallets);
  const enabledKpis = useWorkspaceStore((s) => s.config.enabledKpis);

  const {
    snapshot,
    analytics,
    recommendations,
    catalog,
    warnings,
    isLoading,
    isFetching,
    error,
    refetch,
    isLiveMainnet,
    isWatchOnly,
    connectedAddress,
  } = usePortfolioData();

  const { executePlan } = useHedgeExecution(analytics);

  const contextualRemedies = useMemo(() => {
    if (!selectedPosition || !analytics) return [];
    return getPositionContextualRemedies(selectedPosition, analytics, catalog);
  }, [selectedPosition, analytics, catalog]);

  const walletLabel =
    walletMode === "showcase"
      ? "Showcase"
      : walletMode === "connected" && connectedAddress
        ? `${connectedAddress.slice(0, 4)}…${connectedAddress.slice(-4)}`
        : walletMode === "watch" && watchWallets[0]
          ? `${watchWallets[0].slice(0, 4)}…${watchWallets[0].slice(-4)}`
          : (LIVE_DEMO_PRESETS.find((p) => p.id === activeDemoPreset)?.label ?? "Demo");

  const handleOpenProtect = (plans: DetailedHedgePlan[], initialIndex = 0) => {
    if (plans.length === 0) return;
    setProtectModal({ plans, initialIndex });
  };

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
            Partial live feed notice: {warnings[0]}
          </div>
        )}

        {activeTab === "playbook" ? (
          <PlaybookView
            recommendations={recommendations}
            recommendedPreset={analytics?.recommendedPreset ?? "wealth"}
          />
        ) : isLoading || !analytics || !snapshot ? (
          <div className="space-y-4">
            <div className="h-56 animate-pulse rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)]" />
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
          <PortfolioHomeView
            snapshot={snapshot}
            analytics={analytics}
            recommendations={recommendations}
            enabledKpis={enabledKpis}
            onOpenPerpDetail={(position) => setSelectedPosition({ kind: "perp", position })}
            onOpenPredictionDetail={(position) =>
              setSelectedPosition({ kind: "prediction", position })
            }
            onOpenProtect={handleOpenProtect}
            onGoToPlaybook={() => setActiveTab("playbook")}
          />
        ) : (
          <SimulateView
            snapshot={snapshot}
            analytics={analytics}
            recommendations={recommendations}
            onOpenProtect={handleOpenProtect}
          />
        )}
      </AppShell>

      <WalletSwitcherSheet open={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />

      <PositionDetailSheet
        selected={selectedPosition}
        contextualRemedies={contextualRemedies}
        onClose={() => setSelectedPosition(null)}
        onOpenProtect={handleOpenProtect}
      />

      {protectModal && snapshot && analytics && (
        <ProtectSheet
          plans={protectModal.plans}
          initialIndex={protectModal.initialIndex}
          snapshot={snapshot}
          analytics={analytics}
          isWatchOnly={isWatchOnly}
          onClose={() => setProtectModal(null)}
          onOpenWalletConnect={() => setWalletSheetOpen(true)}
          onExecutePlan={executePlan}
        />
      )}
    </>
  );
}
