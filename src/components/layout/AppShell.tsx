"use client";

import { Activity, ChevronDown, Home, RefreshCw, SlidersHorizontal } from "lucide-react";

import type { AppTabId } from "@/stores/workspaceStore";

interface AppShellProps {
  activeTab: AppTabId;
  onSelectTab: (tab: AppTabId) => void;
  walletLabel: string;
  walletCount: number;
  isLiveMainnet: boolean;
  isDemo: boolean;
  isFetching: boolean;
  alertCount: number;
  onOpenWalletSheet: () => void;
  onRefresh: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: ReadonlyArray<{
  id: AppTabId;
  label: string;
  Icon: typeof Home;
}> = [
  { id: "portfolio", label: "Portfolio", Icon: Home },
  { id: "simulate", label: "Simulate", Icon: Activity },
  { id: "playbook", label: "Playbook", Icon: SlidersHorizontal },
];

/**
 * Responsive Mobile-First PWA -> Desktop 2-column shell for Solary.
 * Keeps the Solary brand visible at all times, provides a clean 3-tab thumb bar on mobile
 * and a subtle left rail on desktop (`lg:`), with zero redundant navigation controls.
 */
export function AppShell({
  activeTab,
  onSelectTab,
  walletLabel,
  walletCount,
  isLiveMainnet,
  isDemo,
  isFetching,
  alertCount,
  onOpenWalletSheet,
  onRefresh,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)] lg:flex">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--solary-border)] lg:bg-[var(--solary-surface)] lg:p-5">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--solary-ink)] text-[#F59E0B]">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
              </svg>
            </div>
            <div>
              <span className="text-[17px] font-bold tracking-tight">Solary</span>
              <span className="block text-[11px] text-[var(--solary-ink-3)]">
                Solana Risk &amp; Wealth
              </span>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--solary-soft)] font-semibold text-[var(--solary-ink)]"
                      : "text-[var(--solary-ink-2)] hover:bg-[var(--solary-ground)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.8} />
                    <span>{label}</span>
                  </span>
                  {id === "playbook" && alertCount > 0 && (
                    <span className="rounded-full bg-[var(--solary-red-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-red)] tabular-nums">
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--solary-ink)]">OrbitFlare RPC</span>
              <span className="flex items-center gap-1.5 font-medium text-[var(--solary-green)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--solary-green-vivid)]" />
                Mainnet
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--solary-ink-3)]">
              Non-custodial · Jupiter Perps, Phoenix &amp; Prediction Markets
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col">
        {/* Top Bar (Brand always visible on mobile; Wallet Switcher on right) */}
        <header className="sticky top-0 z-20 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 lg:h-16 lg:px-8">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--solary-ink)] text-[#F59E0B] lg:hidden">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              </div>
              <span className="text-[16px] font-bold tracking-tight lg:hidden">Solary</span>
              <span className="hidden text-sm font-semibold text-[var(--solary-ink)] lg:inline">
                {activeTab === "portfolio"
                  ? "Portfolio Overview"
                  : activeTab === "simulate"
                    ? "Stress-Test & Calendar"
                    : "Modular Playbook"}
              </span>
              {!isLiveMainnet ? (
                <span className="rounded-md bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-amber)]">
                  Sample
                </span>
              ) : isDemo ? (
                <span className="rounded-md bg-[var(--solary-green-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-green)]">
                  Live Demo
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                aria-label="Refresh portfolio"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-soft)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={onOpenWalletSheet}
                className="flex items-center gap-1.5 rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--solary-ink)] transition-colors hover:bg-[var(--solary-soft)]"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isLiveMainnet
                      ? "bg-[var(--solary-green-vivid)]"
                      : "bg-[var(--solary-amber-vivid)]"
                  }`}
                />
                <span className="max-w-[125px] truncate tabular-nums">{walletLabel}</span>
                {walletCount > 1 && (
                  <span className="text-[11px] font-medium text-[var(--solary-ink-3)]">
                    · {walletCount}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 lg:px-8 lg:pt-7 lg:pb-12">
          {children}
        </main>

        {/* Mobile Bottom Tab Bar (3 tabs only, Phantom-style) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/95 px-4 pt-2 pb-[max(0.9rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        >
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex flex-col items-center gap-1 py-1 transition-colors ${
                  active ? "text-[var(--solary-ink)]" : "text-[var(--solary-ink-3)]"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                  {id === "playbook" && alertCount > 0 && (
                    <span className="absolute -top-1 -right-2 h-2 w-2 rounded-full bg-[var(--solary-red-vivid)]" />
                  )}
                </span>
                <span className={`text-[11px] ${active ? "font-semibold" : "font-medium"}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
