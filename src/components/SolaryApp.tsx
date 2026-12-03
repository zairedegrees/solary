"use client";

import { useEffect, useMemo, useState } from "react";

import { IntelFeedView } from "@/components/intel/IntelFeedView";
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
import { useIntelFeed } from "@/hooks/useIntelFeed";
import { usePortfolioData } from "@/hooks/usePortfolioData";
import { getPositionContextualRemedies, type DetailedHedgePlan } from "@/lib/quant";
import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";
import { useWorkspaceStore } from "@/stores/workspaceStore";

/**
 * Root interactive Solary PWA uniting live Solana Mainnet data, the quant + VaR 95% engine,
 * Portfolio Home (+ Live Intel preview), Simulate, Live Intel tab, Modular Playbook,
 * Light/Dark theme, EN/FR language toggle, Position Detail Sheet, Protect Sheet, and Wallet Switcher.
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
  const theme = useWorkspaceStore((s) => s.theme);
  const toggleTheme = useWorkspaceStore((s) => s.toggleTheme);
  const locale = useWorkspaceStore((s) => s.locale);
  const toggleLocale = useWorkspaceStore((s) => s.toggleLocale);

  // Sync theme & language attributes on <html> for CSS custom properties and accessibility
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = locale;
  }, [theme, locale]);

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

  const heldAssets = useMemo(() => {
    if (!analytics || !snapshot) return ["SOL", "BTC"];
    const set = new Set<string>();
    for (const d of analytics.assetDeltas) {
      set.add(d.asset.toUpperCase());
    }
    for (const s of snapshot.spotAssets) {
      if (!s.isStablecoin) set.add(s.symbol.toUpperCase());
    }
    return set.size > 0 ? [...set] : ["SOL", "BTC"];
  }, [analytics, snapshot]);

  const intelQuery = useIntelFeed(heldAssets);
  const intelItems = useMemo(() => intelQuery.data?.items ?? [], [intelQuery.data]);
  const intelMatchCount = useMemo(
    () => intelItems.filter((item) => item.matchesPortfolio).length,
    [intelItems]
  );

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
        isFetching={isFetching || intelQuery.isFetching}
        alertCount={recommendations.length}
        intelMatchCount={intelMatchCount}
        theme={theme}
        locale={locale}
        onToggleTheme={toggleTheme}
        onToggleLocale={toggleLocale}
        onOpenWalletSheet={() => setWalletSheetOpen(true)}
        onRefresh={() => {
          void refetch();
          void intelQuery.refetch();
        }}
      >
        {error && (
          <div className="border-b border-[var(--solary-red)]/30 border-l-4 border-l-[var(--solary-red)] bg-[var(--solary-red-soft)] px-5 py-3 text-xs font-semibold text-[var(--solary-red)]">
            {error}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="border-b border-[var(--solary-accent)]/30 border-l-4 border-l-[var(--solary-accent)] bg-[var(--solary-accent-soft)] px-5 py-2.5 text-xs text-[var(--solary-accent)]">
            Partial live feed notice: {warnings[0]}
          </div>
        )}

        {activeTab === "playbook" ? (
          <PlaybookView
            recommendations={recommendations}
            recommendedPreset={analytics?.recommendedPreset ?? "wealth"}
          />
        ) : activeTab === "intel" ? (
          <IntelFeedView
            feed={intelQuery.data}
            isLoading={intelQuery.isLoading}
            isFetching={intelQuery.isFetching}
            error={intelQuery.error instanceof Error ? intelQuery.error.message : null}
            heldAssets={heldAssets}
            locale={locale}
            onRefresh={() => void intelQuery.refetch()}
          />
        ) : isLoading || !analytics || !snapshot ? (
          <div className="divide-y divide-[var(--solary-border)]">
            <div className="h-72 animate-pulse bg-[var(--solary-surface)]" />
            <div className="grid grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse border-r border-[var(--solary-border)] bg-[var(--solary-surface)] last:border-r-0"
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
            intelItems={intelItems}
            intelLoading={intelQuery.isLoading}
            locale={locale}
            onOpenPerpDetail={(position) => setSelectedPosition({ kind: "perp", position })}
            onOpenPredictionDetail={(position) =>
              setSelectedPosition({ kind: "prediction", position })
            }
            onOpenProtect={handleOpenProtect}
            onGoToPlaybook={() => setActiveTab("playbook")}
            onGoToSimulate={() => setActiveTab("simulate")}
            onGoToIntel={() => setActiveTab("intel")}
          />
        ) : (
          <SimulateView
            snapshot={snapshot}
            analytics={analytics}
            recommendations={recommendations}
            locale={locale}
            onOpenProtect={handleOpenProtect}
          />
        )}
      </AppShell>

      <WalletSwitcherSheet open={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />

      <PositionDetailSheet
        selected={selectedPosition}
        contextualRemedies={contextualRemedies}
        locale={locale}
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
