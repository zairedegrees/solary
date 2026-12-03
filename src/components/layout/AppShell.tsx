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
 * Geometric Dieter Rams / Leica solar reticle mark.
 */
function SolaryReticleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="var(--solary-accent)" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeOpacity="0.45"
      />
      <path d="M12 0.5V4M12 20V23.5M0.5 12H4M20 12H23.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Zero-Sidebar Swiss Instrument Shell (Teenage Engineering × Braun × Leica):
 * - Eliminates generic SaaS sidebar templates in favor of a full-width 1px architectural top rail
 *   divided into crisp mechanical cells (Brand | 01–04 Index Nav | EN/FR · Theme · Wallet)
 * - Full-bleed max-w-[1360px] chassis container framed by vertical 1px hairlines on wide screens
 * - Tactile bottom instrument strip on mobile with 2px International Solar Orange active rail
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
    index: string;
    label: string;
    Icon: typeof Home;
    badge?: number;
    badgeTone?: "alert" | "accent";
  }> = [
    { id: "portfolio", index: "01", label: copy.nav.portfolio, Icon: Home },
    { id: "simulate", index: "02", label: copy.nav.simulate, Icon: Activity },
    {
      id: "intel",
      index: "03",
      label: copy.nav.intel,
      Icon: Radio,
      badge: intelMatchCount > 0 ? intelMatchCount : undefined,
      badgeTone: "accent",
    },
    {
      id: "playbook",
      index: "04",
      label: copy.nav.playbook,
      Icon: SlidersHorizontal,
      badge: alertCount > 0 ? alertCount : undefined,
      badgeTone: "alert",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--solary-ground)] text-[var(--solary-ink)]">
      {/* Top Swiss Instrument Bar — Full-width 1px architectural header, ZERO SaaS sidebar */}
      <header className="sticky top-0 z-30 border-b border-[var(--solary-border)] bg-[var(--solary-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1360px] items-stretch justify-between lg:border-x lg:border-[var(--solary-border)]">
          {/* Left: Brand Cell */}
          <button
            type="button"
            onClick={() => onSelectTab("portfolio")}
            className="flex items-center gap-2.5 border-r border-[var(--solary-border)] px-4 text-left transition-colors hover:bg-[var(--solary-soft)]/50 lg:px-5"
          >
            <SolaryReticleMark />
            <div className="flex items-baseline gap-2">
              <span className="text-[15px] font-bold tracking-[0.14em] uppercase">SOLARY</span>
              <span className="font-mono-num hidden text-[10px] font-medium text-[var(--solary-ink-3)] xl:inline">
                {isLiveMainnet ? "MAINNET // FRA1" : "SAMPLE // SIM"}
              </span>
            </div>
          </button>

          {/* Center: Numbered Horizontal Navigation (Desktop) */}
          <nav className="hidden flex-1 items-stretch lg:flex" aria-label="Primary navigation">
            {navItems.map(({ id, index, label, badge, badgeTone }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`solary-press relative flex items-center gap-2 border-r border-[var(--solary-border)] px-5 text-xs font-semibold tracking-[0.06em] uppercase transition-colors ${
                    active
                      ? "bg-[var(--solary-surface-elevated)] text-[var(--solary-ink)]"
                      : "text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)]/50 hover:text-[var(--solary-ink)]"
                  }`}
                >
                  <span
                    className={`font-mono-num text-[10px] ${
                      active
                        ? "text-[var(--solary-accent)] font-bold"
                        : "text-[var(--solary-ink-3)]"
                    }`}
                  >
                    {index}
                  </span>
                  <span>{label}</span>
                  {badge !== undefined && (
                    <span
                      className={`font-mono-num px-1.5 py-0.2 text-[10px] font-bold ${
                        badgeTone === "alert"
                          ? "bg-[var(--solary-red)] text-white"
                          : "bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--solary-accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Mechanical Control Cells (EN/FR · Theme · Refresh · Wallet) */}
          <div className="flex items-stretch">
            <button
              type="button"
              onClick={onToggleLocale}
              aria-label={copy.nav.toggleLocaleAria}
              title={copy.nav.toggleLocaleAria}
              className="solary-press font-mono-num flex items-center justify-center border-l border-[var(--solary-border)] px-3 text-[11px] font-semibold text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={copy.nav.toggleThemeAria}
              title={copy.nav.toggleThemeAria}
              className="solary-press flex w-10 items-center justify-center border-l border-[var(--solary-border)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)]"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isFetching}
              aria-label={copy.nav.refreshAria}
              className="solary-press hidden w-10 items-center justify-center border-l border-[var(--solary-border)] text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)] hover:text-[var(--solary-ink)] disabled:opacity-40 sm:flex"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={onOpenWalletSheet}
              className="solary-press flex items-center gap-2 border-l border-[var(--solary-border)] bg-[var(--solary-surface-elevated)] px-3 text-xs font-semibold text-[var(--solary-ink)] hover:bg-[var(--solary-soft)] sm:px-4"
            >
              <span
                className={`solary-live-dot h-2 w-2 shrink-0 rounded-full ${
                  isLiveMainnet ? "bg-[var(--solary-green-vivid)]" : "bg-[var(--solary-accent)]"
                }`}
              />
              <span className="font-mono-num max-w-[92px] truncate text-[11px] uppercase sm:max-w-[136px]">
                {walletLabel}
              </span>
              {walletCount > 1 && (
                <span className="font-mono-num hidden text-[10px] text-[var(--solary-ink-3)] sm:inline">
                  [{walletCount}]
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--solary-ink-3)]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Architectural 1px Chassis Container */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 pb-20 lg:border-x lg:border-[var(--solary-border)] lg:pb-0">
        <div key={activeTab} className="solary-fade-in">
          {children}
        </div>
      </main>

      {/* Technical Status Footer Strip (Desktop) */}
      <footer className="hidden border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:block">
        <div className="font-mono-num mx-auto flex h-9 max-w-[1360px] items-center justify-between px-5 text-[10px] uppercase tracking-[0.12em] text-[var(--solary-ink-3)] lg:border-x lg:border-[var(--solary-border)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--solary-ink-2)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--solary-green-vivid)]" />
              ORBITFLARE RPC · FRA1
            </span>
            <span>JUPITER PERPS · PHOENIX RISE · JUPITER PREDICTION · WORLD.XYZ</span>
          </div>
          <span>
            {!isLiveMainnet
              ? "MODE: SHOWCASE STRESS DATASET"
              : isDemo
                ? "MODE: LIVE MAINNET WATCH-ONLY"
                : "MODE: NON-CUSTODIAL WALLET"}
          </span>
        </div>
      </footer>

      {/* Mobile Instrument Bottom Strip (4 crisp numbered cells with 2px Solar Orange top bar) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--solary-border)] bg-[var(--solary-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden"
      >
        {navItems.map(({ id, index, label, Icon, badge, badgeTone }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`solary-press relative flex flex-col items-center justify-center gap-1 border-r border-[var(--solary-divider)] py-2.5 last:border-r-0 ${
                active
                  ? "bg-[var(--solary-surface-elevated)] text-[var(--solary-ink)]"
                  : "text-[var(--solary-ink-3)]"
              }`}
            >
              {active && (
                <span className="absolute inset-x-0 top-0 h-[2px] bg-[var(--solary-accent)]" />
              )}
              <span className="relative flex items-center gap-1">
                <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.75} />
                {badge !== undefined && (
                  <span
                    className={`font-mono-num px-1 text-[9px] font-bold leading-4 ${
                      badgeTone === "alert"
                        ? "bg-[var(--solary-red)] text-white"
                        : "bg-[var(--solary-accent)] text-[var(--solary-on-accent)]"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </span>
              <span className="font-mono-num text-[9px] font-semibold tracking-[0.08em] uppercase">
                <span className="mr-0.5 opacity-60">{index}</span>
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
