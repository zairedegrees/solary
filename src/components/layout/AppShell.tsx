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

function SolaryBrandMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#0F172A] shadow-xs">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.2" stroke="#60A5FA" strokeOpacity="0.4" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="4.4" fill="#3B82F6" />
        <path d="M17.5 6.5L19.5 4.5" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/**
 * Neo-Bank Consumer FinTech Shell (Revolut × Mercury × Finary):
 * - Frosted top bar with centered spring-animated pill navigation (`motion` layoutId)
 * - Breathable Bento canvas (`max-w-[1200px]`) on cool alabaster (`#F5F7FA`) / obsidian (`#090B0F`)
 * - Tactile frosted iOS bottom tab bar on mobile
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
      {/* Clean Frosted Neo-Bank Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab("portfolio")}
            className="solary-press flex items-center gap-2.5 text-left"
          >
            <SolaryBrandMark />
            <span className="font-display text-[17px] font-bold tracking-[-0.03em]">Solary</span>
          </button>

          {/* Centered Floating Pill Navigation (Desktop) */}
          <nav
            className="hidden items-center gap-0.5 rounded-full bg-[var(--solary-soft)] p-1 lg:flex"
            aria-label="Primary navigation"
          >
            {navItems.map(({ id, label, dot }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] transition-colors ${
                    active
                      ? "font-semibold text-[var(--solary-ink)]"
                      : "font-medium text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="solary-desktop-tab"
                      transition={{ type: "spring", stiffness: 500, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--solary-surface)] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                  {dot && (
                    <span
                      className={`relative z-10 h-1.5 w-1.5 rounded-full ${
                        dot === "alert" ? "bg-[var(--solary-red)]" : "bg-[var(--solary-accent)]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Pill Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleLocale}
              aria-label={copy.nav.toggleLocaleAria}
              className="solary-press flex h-9 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3 text-xs font-semibold text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={copy.nav.toggleThemeAria}
              className="solary-press flex h-9 w-9 items-center justify-center rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[var(--solary-accent-vivid)]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenWalletSheet}
              className="solary-press flex h-9 items-center gap-2 rounded-full border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3.5 text-xs font-semibold text-[var(--solary-ink)] shadow-2xs hover:bg-[var(--solary-soft)]"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isLiveMainnet ? "bg-[var(--solary-green-vivid)]" : "bg-[var(--solary-accent)]"
                }`}
              />
              <span className="max-w-[92px] truncate sm:max-w-[140px]">{walletLabel}</span>
              {walletCount > 1 && (
                <span className="hidden text-[11px] font-medium text-[var(--solary-ink-3)] tabular-nums sm:inline">
                  · {walletCount}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
            </button>
          </div>
        </div>
      </header>

      {/* Spacious Bento FinTech Canvas */}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 pb-24 sm:px-6 sm:py-7 lg:pb-10">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </main>

      {/* Quiet FinTech Footer (Desktop) */}
      <footer className="hidden border-t border-[var(--solary-border)] lg:block">
        <div className="mx-auto flex h-12 max-w-[1200px] items-center justify-between px-6 text-xs text-[var(--solary-ink-3)]">
          <span>Solary · Non-custodial Solana Wealth &amp; Risk</span>
          <span className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLiveMainnet ? "bg-[var(--solary-green-vivid)]" : "bg-[var(--solary-accent)]"
              }`}
            />
            {!isLiveMainnet
              ? "Sample showcase portfolio"
              : isDemo
                ? "Live Solana Mainnet · OrbitFlare"
                : "Connected Wallet · OrbitFlare"}
          </span>
        </div>
      </footer>

      {/* Frosted iOS Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/92 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-lg lg:hidden"
      >
        {navItems.map(({ id, label, Icon, dot }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`solary-press relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 ${
                active ? "text-[var(--solary-accent)]" : "text-[var(--solary-ink-3)]"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="solary-mobile-tab"
                  transition={{ type: "spring", stiffness: 500, damping: 36 }}
                  className="absolute inset-x-2 inset-y-0.5 rounded-2xl bg-[var(--solary-accent-soft)]"
                />
              )}
              <span className="relative z-10">
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.75} />
                {dot && (
                  <span
                    className={`absolute -top-0.5 -right-1.5 h-1.5 w-1.5 rounded-full ${
                      dot === "alert" ? "bg-[var(--solary-red)]" : "bg-[var(--solary-accent)]"
                    }`}
                  />
                )}
              </span>
              <span
                className={`relative z-10 text-[11px] ${active ? "font-semibold" : "font-medium"}`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
