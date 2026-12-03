"use client";

import { Activity, ChevronDown, Home, Moon, Radio, SlidersHorizontal, Sun } from "lucide-react";
import { motion } from "motion/react";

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

function SolaryMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="5" fill="var(--solary-accent)" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.35"
      />
    </svg>
  );
}

/**
 * Distilled Swiss Instrument Shell ("Less, but better"):
 * - Clean horizontal top bar without SaaS sidebar clutter or military index codes
 * - Physics-driven Deep Teal underline (`motion` layoutId) glides cleanly between views
 * - Centered max-w-[1180px] breathable frame with crisp 1px architectural rails
 */
export function AppShell({
  activeTab,
  onSelectTab,
  walletLabel,
  walletCount,
  isLiveMainnet,
  isDemo,
  alertCount,
  intelMatchCount,
  theme,
  locale,
  onToggleTheme,
  onToggleLocale,
  onOpenWalletSheet,
  children,
}: AppShellProps) {
  const copy = getCopy(locale);

  const navItems: ReadonlyArray<{
    id: AppTabId;
    label: string;
    Icon: typeof Home;
    dot?: "alert" | "accent";
  }> = [
    { id: "portfolio", label: copy.nav.portfolio, Icon: Home },
    { id: "simulate", label: copy.nav.simulate, Icon: Activity },
    {
      id: "intel",
      label: copy.nav.intel,
      Icon: Radio,
      dot: intelMatchCount > 0 ? "accent" : undefined,
    },
    {
      id: "playbook",
      label: copy.nav.playbook,
      Icon: SlidersHorizontal,
      dot: alertCount > 0 ? "alert" : undefined,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--solary-ground)] text-[var(--solary-ink)]">
      {/* Calm, Minimal Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1180px] items-stretch justify-between px-4 sm:px-6 lg:border-x lg:border-[var(--solary-border)] lg:px-0">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab("portfolio")}
            className="flex items-center gap-2.5 text-left lg:border-r lg:border-[var(--solary-border)] lg:px-6"
          >
            <SolaryMark />
            <span className="text-[15px] font-bold tracking-[0.06em]">Solary</span>
          </button>

          {/* Clean Horizontal Tabs (Desktop) */}
          <nav
            className="hidden flex-1 items-stretch gap-1 px-4 lg:flex"
            aria-label="Primary navigation"
          >
            {navItems.map(({ id, label, dot }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`solary-press relative flex items-center gap-2 px-4 text-sm transition-colors ${
                    active
                      ? "font-semibold text-[var(--solary-ink)]"
                      : "font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                  }`}
                >
                  <span>{label}</span>
                  {dot && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        dot === "alert" ? "bg-[var(--solary-red)]" : "bg-[var(--solary-accent)]"
                      }`}
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="solary-desktop-tab"
                      transition={{ type: "spring", stiffness: 520, damping: 38 }}
                      className="absolute inset-x-4 bottom-0 h-[2px] bg-[var(--solary-accent)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls (compact, zero clutter) */}
          <div className="flex items-stretch">
            <button
              type="button"
              onClick={onToggleLocale}
              aria-label={copy.nav.toggleLocaleAria}
              className="solary-press font-mono-num flex items-center px-2.5 text-xs font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)] lg:border-l lg:border-[var(--solary-border)] lg:px-3.5"
            >
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={copy.nav.toggleThemeAria}
              className="solary-press flex w-9 items-center justify-center text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)] lg:w-11 lg:border-l lg:border-[var(--solary-border)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[var(--solary-accent)]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenWalletSheet}
              className="solary-press flex items-center gap-2 pl-2.5 text-xs font-semibold text-[var(--solary-ink)] hover:opacity-80 lg:border-l lg:border-[var(--solary-border)] lg:bg-[var(--solary-surface-elevated)] lg:px-5"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isLiveMainnet ? "bg-[var(--solary-green-vivid)]" : "bg-[var(--solary-accent)]"
                }`}
              />
              <span className="max-w-[96px] truncate sm:max-w-[140px]">{walletLabel}</span>
              {walletCount > 1 && (
                <span className="font-mono-num hidden text-[11px] text-[var(--solary-ink-3)] sm:inline">
                  · {walletCount}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
            </button>
          </div>
        </div>
      </header>

      {/* Centered Breathable Architectural Canvas */}
      <main className="mx-auto w-full max-w-[1180px] flex-1 pb-20 lg:border-x lg:border-[var(--solary-border)] lg:pb-0">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Quiet Footer (Desktop) */}
      <footer className="hidden border-t border-[var(--solary-border)] lg:block">
        <div className="mx-auto flex h-10 max-w-[1180px] items-center justify-between px-6 text-[11px] text-[var(--solary-ink-3)] lg:border-x lg:border-[var(--solary-border)]">
          <span>Solary · Non-custodial Solana Wealth &amp; Risk</span>
          <span>
            {!isLiveMainnet
              ? "Sample portfolio"
              : isDemo
                ? "Live Solana Mainnet · OrbitFlare"
                : "Connected Wallet · OrbitFlare"}
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (4 calm tabs, spring-gliding Deep Teal top indicator) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        {navItems.map(({ id, label, Icon, dot }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`solary-press relative flex flex-col items-center justify-center gap-1 py-2.5 ${
                active ? "text-[var(--solary-ink)]" : "text-[var(--solary-ink-3)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="solary-mobile-tab"
                  transition={{ type: "spring", stiffness: 520, damping: 38 }}
                  className="absolute inset-x-4 top-0 h-[2px] bg-[var(--solary-accent)]"
                />
              )}
              <span className="relative">
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.75} />
                {dot && (
                  <span
                    className={`absolute -top-0.5 -right-1.5 h-1.5 w-1.5 rounded-full ${
                      dot === "alert" ? "bg-[var(--solary-red)]" : "bg-[var(--solary-accent)]"
                    }`}
                  />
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
  );
}
