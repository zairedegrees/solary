"use client";

import type { WalletName } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { Check, Eye, Plus, Sparkles, Trash2, Wallet, X } from "lucide-react";
import { useState } from "react";

import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";
import { useWorkspaceStore } from "@/stores/workspaceStore";

interface WalletSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
}

function shortenAddress(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}

/**
 * Tactile bottom sheet (centered modal on desktop) for connecting Solflare or Phantom,
 * adding multiple Watch-Only Solana wallets, or switching between 3 live Mainnet demos
 * and the offline Stress-Test Showcase.
 */
export function WalletSwitcherSheet({ open, onClose }: WalletSwitcherSheetProps) {
  const { wallets, select, connect, disconnect, connected, publicKey, wallet } = useWallet();
  const walletMode = useWorkspaceStore((s) => s.walletMode);
  const activeDemoPreset = useWorkspaceStore((s) => s.activeDemoPreset);
  const watchWallets = useWorkspaceStore((s) => s.watchWallets);
  const selectDemoPreset = useWorkspaceStore((s) => s.selectDemoPreset);
  const selectShowcase = useWorkspaceStore((s) => s.selectShowcase);
  const useConnectedWallet = useWorkspaceStore((s) => s.useConnectedWallet);
  const addWatchWallet = useWorkspaceStore((s) => s.addWatchWallet);
  const removeWatchWallet = useWorkspaceStore((s) => s.removeWatchWallet);

  const [inputAddr, setInputAddr] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);

  if (!open) return null;

  const handleConnectWallet = async (name: WalletName) => {
    setConnectError(null);
    try {
      select(name);
      await connect();
      useConnectedWallet();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not connect wallet.";
      setConnectError(msg);
    }
  };

  const handleAddWatch = (e: React.FormEvent) => {
    e.preventDefault();
    setInputError(null);
    const trimmed = inputAddr.trim();
    if (!trimmed) return;
    try {
      const canonical = new PublicKey(trimmed).toBase58();
      addWatchWallet(canonical);
      setInputAddr("");
      onClose();
    } catch {
      setInputError("Please enter a valid Solana Base58 address.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] lg:items-center lg:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Wallets and Demo Presets"
        onClick={(e) => e.stopPropagation()}
        className="solary-sheet-in max-h-[88vh] w-full overflow-y-auto rounded-t-[26px] border-t border-[var(--solary-border)] bg-[var(--solary-surface)] px-5 pt-3 pb-7 lg:max-w-md lg:rounded-3xl lg:border"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--solary-border)] lg:hidden" />

        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight">Wallets &amp; Profiles</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* 1. Connected Wallet (Solflare + Phantom) */}
          <section className="space-y-2.5">
            <div className="text-xs font-semibold text-[var(--solary-ink-2)]">
              Connect Wallet (Non-Custodial)
            </div>

            {connected && publicKey ? (
              <div className="flex items-center justify-between rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
                <button
                  type="button"
                  onClick={() => {
                    useConnectedWallet();
                    onClose();
                  }}
                  className="flex items-center gap-2.5 text-left"
                >
                  <Wallet className="h-4 w-4 text-[var(--solary-green)]" />
                  <div>
                    <div className="text-sm font-semibold">
                      {wallet?.adapter.name ?? "Wallet"} ({shortenAddress(publicKey.toBase58())})
                    </div>
                    <div className="text-xs text-[var(--solary-green)]">
                      {walletMode === "connected" ? "Active · Signing enabled" : "Tap to activate"}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void disconnect()}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)]"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {wallets.slice(0, 4).map((w) => (
                  <button
                    key={w.adapter.name}
                    type="button"
                    onClick={() => void handleConnectWallet(w.adapter.name)}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--solary-ink)] px-3.5 py-3 text-xs font-semibold text-[var(--solary-on-ink)] transition-opacity hover:opacity-90"
                  >
                    <Wallet className="h-3.5 w-3.5 text-[#F59E0B]" />
                    <span>{w.adapter.name}</span>
                  </button>
                ))}
              </div>
            )}

            {connectError && <p className="text-xs text-[var(--solary-red)]">{connectError}</p>}
          </section>

          {/* 2. Multi-Wallet Watch-Only */}
          <section className="space-y-2.5 border-t border-[var(--solary-divider)] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--solary-ink-2)]">
                Watch-Only Multi-Wallet (Read-Only)
              </span>
              <span className="text-[11px] text-[var(--solary-ink-3)]">
                {watchWallets.length}/5 wallets
              </span>
            </div>

            <form onSubmit={handleAddWatch} className="flex gap-2">
              <input
                type="text"
                value={inputAddr}
                onChange={(e) => {
                  setInputAddr(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Paste any Solana Base58 address…"
                className="min-w-0 flex-1 rounded-xl border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3.5 py-2.5 text-xs text-[var(--solary-ink)] outline-none focus:border-[var(--solary-ink)]"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-xl border border-[var(--solary-border)] bg-[var(--solary-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--solary-ink)] hover:bg-[var(--solary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
            {inputError && <p className="text-xs text-[var(--solary-red)]">{inputError}</p>}

            {watchWallets.length > 0 && (
              <div className="divide-y divide-[var(--solary-divider)] rounded-2xl border border-[var(--solary-border)]">
                {watchWallets.map((addr) => (
                  <div
                    key={addr}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium tabular-nums">
                      <Eye className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                      {shortenAddress(addr)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeWatchWallet(addr)}
                      aria-label={`Remove ${addr}`}
                      className="text-[var(--solary-ink-3)] hover:text-[var(--solary-red)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Curated Live Mainnet Demos + Sample Showcase */}
          <section className="space-y-2.5 border-t border-[var(--solary-divider)] pt-5">
            <div className="text-xs font-semibold text-[var(--solary-ink-2)]">
              Live Mainnet Demo Profiles (1 tap)
            </div>
            <div className="divide-y divide-[var(--solary-divider)] overflow-hidden rounded-2xl border border-[var(--solary-border)]">
              {LIVE_DEMO_PRESETS.map((preset) => {
                const isActive = walletMode === "preset" && activeDemoPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      selectDemoPreset(preset.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                      isActive ? "bg-[var(--solary-ground)]" : "hover:bg-[var(--solary-ground)]"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{preset.label}</div>
                      <div className="text-xs text-[var(--solary-ink-3)]">{preset.description}</div>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-[var(--solary-green)]" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  selectShowcase();
                  onClose();
                }}
                className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                  walletMode === "showcase"
                    ? "bg-[var(--solary-amber-soft)]/60"
                    : "hover:bg-[var(--solary-ground)]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-[var(--solary-amber-vivid)]" />
                  <div>
                    <div className="text-sm font-semibold">Stress-Test Showcase (Sample)</div>
                    <div className="text-xs text-[var(--solary-ink-3)]">
                      High-bleed SOL Perp + Phoenix arb + FOMC + expired bet
                    </div>
                  </div>
                </div>
                {walletMode === "showcase" && (
                  <Check className="h-4 w-4 text-[var(--solary-amber)]" />
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
