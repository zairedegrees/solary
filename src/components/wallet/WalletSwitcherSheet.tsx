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
 * Swiss Instrument Wallet & Profile selector sheet:
 * Non-custodial Solflare/Phantom connection, multi-wallet Watch-Only, and 1-tap Mainnet/Showcase profiles.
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] lg:items-center lg:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Wallets and Demo Presets"
        onClick={(e) => e.stopPropagation()}
        className="solary-sheet-in max-h-[88vh] w-full overflow-y-auto border-t border-[var(--solary-border)] bg-[var(--solary-surface)] lg:max-w-md lg:border"
      >
        <div className="flex items-center justify-between border-b border-[var(--solary-border)] px-5 py-3.5">
          <div>
            <span className="font-tech-label block text-[var(--solary-accent)]">
              WALLET // SOURCE
            </span>
            <h2 className="text-base font-bold tracking-tight">Wallets &amp; Profiles</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="solary-press flex h-8 w-8 items-center justify-center border border-[var(--solary-border)] bg-[var(--solary-ground)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-[var(--solary-border)]">
          {/* 1. Connected Wallet (Solflare + Phantom) */}
          <section className="space-y-3 p-5">
            <div className="font-tech-label text-[var(--solary-ink-2)]">
              01 // Connect Wallet (Non-Custodial)
            </div>

            {connected && publicKey ? (
              <div className="flex items-center justify-between border border-[var(--solary-border)] bg-[var(--solary-ground)] p-3.5">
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
                    <div className="font-mono-num text-xs font-bold">
                      {wallet?.adapter.name ?? "Wallet"} ({shortenAddress(publicKey.toBase58())})
                    </div>
                    <div className="font-mono-num text-[10px] text-[var(--solary-green)] uppercase">
                      {walletMode === "connected" ? "Active · Signing enabled" : "Tap to activate"}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void disconnect()}
                  className="font-mono-num border border-[var(--solary-border)] px-2.5 py-1 text-[10px] font-bold uppercase text-[var(--solary-ink-2)] hover:bg-[var(--solary-soft)]"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {wallets.slice(0, 4).map((w) => (
                  <button
                    key={w.adapter.name}
                    type="button"
                    onClick={() => void handleConnectWallet(w.adapter.name)}
                    className="solary-press font-mono-num flex items-center justify-center gap-2 bg-[var(--solary-ink)] px-3 py-3 text-[11px] font-bold tracking-[0.06em] text-[var(--solary-on-ink)] uppercase hover:opacity-90"
                  >
                    <Wallet className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
                    <span>{w.adapter.name}</span>
                  </button>
                ))}
              </div>
            )}

            {connectError && <p className="text-xs text-[var(--solary-red)]">{connectError}</p>}
          </section>

          {/* 2. Multi-Wallet Watch-Only */}
          <section className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="font-tech-label text-[var(--solary-ink-2)]">
                02 // Watch-Only Multi-Wallet
              </span>
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-ink-3)]">
                [{watchWallets.length}/5]
              </span>
            </div>

            <form onSubmit={handleAddWatch} className="flex">
              <input
                type="text"
                value={inputAddr}
                onChange={(e) => {
                  setInputAddr(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Paste any Solana Base58 address…"
                className="font-mono-num min-w-0 flex-1 border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3 py-2.5 text-xs text-[var(--solary-ink)] outline-none focus:border-[var(--solary-accent)]"
              />
              <button
                type="submit"
                className="solary-press font-mono-num flex items-center gap-1 border border-l-0 border-[var(--solary-border)] bg-[var(--solary-ink)] px-3.5 py-2.5 text-[11px] font-bold tracking-[0.08em] text-[var(--solary-on-ink)] uppercase hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
            {inputError && <p className="text-xs text-[var(--solary-red)]">{inputError}</p>}

            {watchWallets.length > 0 && (
              <div className="divide-y divide-[var(--solary-divider)] border border-[var(--solary-border)]">
                {watchWallets.map((addr) => (
                  <div
                    key={addr}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-mono-num flex items-center gap-2 font-semibold">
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
          <section className="space-y-3 p-5">
            <div className="font-tech-label text-[var(--solary-ink-2)]">
              03 // Live Mainnet &amp; Showcase (1 Tap)
            </div>
            <div className="divide-y divide-[var(--solary-divider)] border border-[var(--solary-border)]">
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
                      <div className="text-sm font-bold">{preset.label}</div>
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
                    ? "bg-[var(--solary-accent-soft)]"
                    : "hover:bg-[var(--solary-ground)]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-[var(--solary-accent)]" />
                  <div>
                    <div className="text-sm font-bold">Stress-Test Showcase (Sample)</div>
                    <div className="text-xs text-[var(--solary-ink-3)]">
                      High-bleed SOL Perp + Phoenix arb + FOMC + expired bet
                    </div>
                  </div>
                </div>
                {walletMode === "showcase" && (
                  <Check className="h-4 w-4 text-[var(--solary-accent)]" />
                )}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
