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
import { getCopy } from "@/lib/i18n";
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

  const { executePlan, phoenixOnboarding } = useHedgeExecution();

  const contextualRemedies = useMemo(() => {
    if (!selectedPosition || !analytics) return [];
    return getPositionContextualRemedies(selectedPosition, analytics, catalog);
  }, [selectedPosition, analytics, catalog]);

  const copy = getCopy(locale);
  const demoPreset = LIVE_DEMO_PRESETS.find((p) => p.id === activeDemoPreset);
  const walletLabel =
    walletMode === "showcase"
      ? `Showcase · ${copy.nav.sampleBadge}`
      : walletMode === "connected" && connectedAddress
        ? `${connectedAddress.slice(0, 4)}…${connectedAddress.slice(-4)}`
        : walletMode === "watch" && watchWallets[0]
          ? `${watchWallets[0].slice(0, 4)}…${watchWallets[0].slice(-4)}`
          : demoPreset
            ? copy.wallet.presets[demoPreset.id].label
            : "Demo";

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
        loadFailed={Boolean(error)}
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
          <div className="mb-4 rounded-2xl bg-[var(--solary-red-soft)] px-4 py-3 text-xs font-semibold text-[var(--solary-red)]">
            {error}
          </div>
        )}

        {warnings.length > 0 && (
          <details className="mb-4 rounded-2xl bg-[var(--solary-accent-soft)] px-4 py-2.5 text-xs font-medium text-[var(--solary-accent)]">
            <summary className="cursor-pointer">
              {copy.home.warningsNotice(warnings.length)}
            </summary>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 break-words">
              {warnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
          </details>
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
        ) : error && !snapshot ? (
          <div
            role="alert"
            className="solary-card flex flex-col items-center gap-3 px-6 py-10 text-center"
          >
            <p className="text-sm font-semibold text-[var(--solary-ink)]">{copy.home.loadError}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="solary-press rounded-full bg-[var(--solary-ink)] px-4 py-2 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90 disabled:opacity-60"
            >
              {copy.home.retry}
            </button>
          </div>
        ) : isLoading || !analytics || !snapshot ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="solary-bento h-80 animate-pulse lg:col-span-8" />
              <div className="h-80 animate-pulse rounded-[22px] bg-slate-900/80 lg:col-span-4" />
            </div>
            <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="solary-card h-24 animate-pulse" />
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
          phoenixOnboarding={phoenixOnboarding}
        />
      )}
    </>
  );
}
