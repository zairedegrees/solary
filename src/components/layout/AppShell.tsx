"use client";

import {
  Activity,
  ChevronDown,
  Home,
  Moon,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Sun,
} from "lucide-react";

import { getCopy, type AppLocale, type AppTheme } from "@/lib/i18n";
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
  intelMatchCount: number;
  theme: AppTheme;
  locale: AppLocale;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  onOpenWalletSheet: () => void;
  onRefresh: () => void;
  children: React.ReactNode;
}

function SolaryBrandIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.2" />
      <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

/**
 * Tactile Consumer FinTech Shell (Robinhood × Revolut × Phantom):
 * - Architectural desktop left rail with amber active accent and live OrbitFlare telemetry badge
 * - Ultra-clean sticky header with quick EN/FR, Light/Dark, and Wallet Switcher controls
 * - Native-feeling 4-tab mobile bottom bar with active pill highlight & iOS safe area padding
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
  intelMatchCount,
  theme,
  locale,
  onToggleTheme,
  onToggleLocale,
  onOpenWalletSheet,
  onRefresh,
  children,
}: AppShellProps) {
  const copy = getCopy(locale);

  const navItems: ReadonlyArray<{
    id: AppTabId;
    label: string;
    Icon: typeof Home;
  }> = [
    { id: "portfolio", label: copy.nav.portfolio, Icon: Home },
    { id: "simulate", label: copy.nav.simulate, Icon: Activity },
    { id: "intel", label: copy.nav.intel, Icon: Radio },
    { id: "playbook", label: copy.nav.playbook, Icon: SlidersHorizontal },
  ];

  const desktopTitle =
    activeTab === "portfolio"
      ? copy.nav.portfolioTitle
      : activeTab === "simulate"
        ? copy.nav.simulateTitle
        : activeTab === "intel"
          ? copy.nav.intelTitle
          : copy.nav.playbookTitle;

  return (
    <div className="min-h-screen bg-[var(--solary-ground)] text-[var(--solary-ink)] lg:flex">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--solary-border)] lg:bg-[var(--solary-surface)] lg:p-5">
        <div className="space-y-8">
          <div className="flex items-center gap-3 px-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--solary-brand-bg)] text-[#F59E0B] shadow-xs">
              <SolaryBrandIcon size={19} />
            </div>
            <div>
              <span className="text-[18px] font-extrabold tracking-tight">Solary</span>
              <span className="block text-[11px] font-medium text-[var(--solary-ink-3)]">
                {copy.nav.tagline}
              </span>
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Primary navigation">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`solary-press group relative flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm transition-colors ${
                    active
                      ? "bg-[var(--solary-soft)] font-semibold text-[var(--solary-ink)]"
                      : "font-medium text-[var(--solary-ink-2)] hover:bg-[var(--solary-ground)] hover:text-[var(--solary-ink)]"
                  }`}
                >
                  {active && (
                    <span className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-[var(--solary-amber-vivid)]" />
                  )}
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${active ? "text-[var(--solary-ink)]" : "text-[var(--solary-ink-3)] group-hover:text-[var(--solary-ink-2)]"}`}
                      strokeWidth={active ? 2.3 : 1.9}
                    />
                    <span>{label}</span>
                  </span>
                  {id === "playbook" && alertCount > 0 && (
                    <span className="font-mono-num rounded-full bg-[var(--solary-red-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--solary-red)]">
                      {alertCount}
                    </span>
                  )}
                  {id === "intel" && intelMatchCount > 0 && (
                    <span className="font-mono-num rounded-full bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--solary-amber)]">
                      {intelMatchCount}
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
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--solary-green)]">
                <span className="solary-live-dot h-2 w-2 rounded-full bg-[var(--solary-green-vivid)]" />
                Mainnet
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--solary-ink-3)]">
              {copy.nav.rpcFooter}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--solary-brand-bg)] text-[#F59E0B] lg:hidden">
                <SolaryBrandIcon size={16} />
              </div>
              <span className="text-[17px] font-extrabold tracking-tight lg:hidden">Solary</span>
              <span className="hidden text-[15px] font-bold tracking-tight text-[var(--solary-ink)] lg:inline">
                {desktopTitle}
              </span>
              {!isLiveMainnet ? (
                <span className="hidden rounded-full bg-[var(--solary-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-amber)] sm:inline">
                  {copy.nav.sampleBadge}
                </span>
              ) : isDemo ? (
                <span className="hidden items-center gap-1.5 rounded-full bg-[var(--solary-green-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-green)] sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--solary-green-vivid)]" />
                  {copy.nav.liveDemoBadge}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleLocale}
                aria-label={copy.nav.toggleLocaleAria}
                title={copy.nav.toggleLocaleAria}
                className="solary-press font-mono-num flex h-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-2.5 text-[11px] font-bold text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
              >
                {locale.toUpperCase()}
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={copy.nav.toggleThemeAria}
                title={copy.nav.toggleThemeAria}
                className="solary-press flex h-8 w-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                aria-label={copy.nav.refreshAria}
                className="solary-press hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] disabled:opacity-50 sm:flex"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={onOpenWalletSheet}
                className="solary-press flex items-center gap-1.5 rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--solary-ink)] shadow-2xs hover:bg-[var(--solary-soft)] sm:px-3"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isLiveMainnet
                      ? "bg-[var(--solary-green-vivid)]"
                      : "bg-[var(--solary-amber-vivid)]"
                  }`}
                />
                <span className="max-w-[92px] truncate tabular-nums sm:max-w-[132px]">
                  {walletLabel}
                </span>
                {walletCount > 1 && (
                  <span className="font-mono-num hidden text-[11px] font-medium text-[var(--solary-ink-3)] sm:inline">
                    · {walletCount}
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 lg:px-8 lg:pt-7 lg:pb-12">
          <div key={activeTab} className="solary-fade-in">
            {children}
          </div>
        </main>

        {/* Tactile Mobile Bottom Tab Bar (Phantom / Revolut pill style) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/92 px-3 pt-2 pb-[max(0.85rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
        >
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`solary-press flex flex-col items-center gap-1 py-0.5 transition-colors ${
                  active ? "text-[var(--solary-ink)]" : "text-[var(--solary-ink-3)]"
                }`}
              >
                <span
                  className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                    active ? "bg-[var(--solary-soft)]" : "bg-transparent"
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.3 : 1.85} />
                  {id === "playbook" && alertCount > 0 && (
                    <span className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-[var(--solary-red-vivid)] ring-2 ring-[var(--solary-surface)]" />
                  )}
                  {id === "intel" && intelMatchCount > 0 && (
                    <span className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-[var(--solary-amber-vivid)] ring-2 ring-[var(--solary-surface)]" />
                  )}
                </span>
                <span className={`text-[11px] ${active ? "font-bold" : "font-medium"}`}>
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
