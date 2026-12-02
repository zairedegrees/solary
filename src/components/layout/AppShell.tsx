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

/**
 * Responsive Mobile-First PWA -> Desktop 2-column shell for Solary.
 * Keeps the Solary brand visible at all times, provides a clean 4-tab thumb bar on mobile
 * and left rail on desktop (`lg:`), plus Light/Dark theme and EN/FR language switches.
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
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--solary-border)] lg:bg-[var(--solary-surface)] lg:p-5">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--solary-brand-bg)] text-[#F59E0B]">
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
                {copy.nav.tagline}
              </span>
            </div>
          </div>

          <nav className="space-y-1" aria-label="Primary navigation">
            {navItems.map(({ id, label, Icon }) => {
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
                  {id === "intel" && intelMatchCount > 0 && (
                    <span className="rounded-full bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-amber)] tabular-nums">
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
              <span className="flex items-center gap-1.5 font-medium text-[var(--solary-green)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--solary-green-vivid)]" />
                Mainnet
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--solary-ink-3)]">
              {copy.nav.rpcFooter}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col">
        {/* Top Bar (Brand + Quick Theme/Lang switches + Wallet Switcher) */}
        <header className="sticky top-0 z-20 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 lg:h-16 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--solary-brand-bg)] text-[#F59E0B] lg:hidden">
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
                {desktopTitle}
              </span>
              {!isLiveMainnet ? (
                <span className="hidden rounded-md bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-amber)] sm:inline">
                  {copy.nav.sampleBadge}
                </span>
              ) : isDemo ? (
                <span className="hidden rounded-md bg-[var(--solary-green-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-green)] sm:inline">
                  {copy.nav.liveDemoBadge}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Language Switch EN / FR */}
              <button
                type="button"
                onClick={onToggleLocale}
                aria-label={copy.nav.toggleLocaleAria}
                title={copy.nav.toggleLocaleAria}
                className="flex h-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-2.5 text-[11px] font-semibold text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
              >
                {locale.toUpperCase()}
              </button>

              {/* Theme Switch Light / Dark */}
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={copy.nav.toggleThemeAria}
                title={copy.nav.toggleThemeAria}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Refresh */}
              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                aria-label={copy.nav.refreshAria}
                className="hidden h-8 w-8 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] transition-colors hover:bg-[var(--solary-soft)] disabled:opacity-50 sm:flex"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              </button>

              {/* Wallet Switcher */}
              <button
                type="button"
                onClick={onOpenWalletSheet}
                className="flex items-center gap-1.5 rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--solary-ink)] transition-colors hover:bg-[var(--solary-soft)] sm:px-3"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isLiveMainnet
                      ? "bg-[var(--solary-green-vivid)]"
                      : "bg-[var(--solary-amber-vivid)]"
                  }`}
                />
                <span className="max-w-[92px] truncate tabular-nums sm:max-w-[130px]">
                  {walletLabel}
                </span>
                {walletCount > 1 && (
                  <span className="hidden text-[11px] font-medium text-[var(--solary-ink-3)] sm:inline">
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
          {children}
        </main>

        {/* Mobile Bottom Tab Bar (4 tabs: Portfolio | Simulate | Intel | Playbook) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/95 px-2 pt-2 pb-[max(0.9rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        >
          {navItems.map(({ id, label, Icon }) => {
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
                  {id === "intel" && intelMatchCount > 0 && (
                    <span className="absolute -top-1 -right-2 h-2 w-2 rounded-full bg-[var(--solary-amber-vivid)]" />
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
