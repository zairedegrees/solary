"use client";

import type { WalletName } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { Check, Eye, Plus, Sparkles, Trash2, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";

import { SolaryDrawer } from "@/components/ui/SolaryDrawer";
import { getCopy } from "@/lib/i18n";
import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";
import { useWorkspaceStore } from "@/stores/workspaceStore";

interface WalletSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
}

const SIGNING_WALLETS = ["Solflare", "Phantom"];
const MAX_WALLET_CHOICES = 4;

/** Wallets to offer, Solflare then Phantom first so other installed wallets never push them out. */
export function orderWalletChoices<T extends { adapter: { name: string } }>(wallets: T[]): T[] {
  const rank = (name: string) => {
    const i = SIGNING_WALLETS.indexOf(name);
    return i === -1 ? SIGNING_WALLETS.length : i;
  };
  return [...wallets]
    .sort((a, b) => rank(a.adapter.name) - rank(b.adapter.name))
    .slice(0, MAX_WALLET_CHOICES);
}

function shortenAddress(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}

/**
 * Wallet & Profile selector drawer (Vaul):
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
  const { wallet: copy, nav } = getCopy(useWorkspaceStore((s) => s.locale));
  const connectFailed = copy.connectFailed;

  const [inputAddr, setInputAddr] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [pendingWallet, setPendingWallet] = useState<WalletName | null>(null);

  // WHY: select() only updates the wallet on the next render; connect() must wait for that render.
  // connect() also returns without doing anything if a connection is already in progress: only
  // adapter.connected proves the wallet is connected.
  useEffect(() => {
    if (!pendingWallet || wallet?.adapter.name !== pendingWallet) return;
    setPendingWallet(null);
    connect()
      .then(() => {
        if (!wallet.adapter.connected) return;
        useConnectedWallet();
        onClose();
      })
      .catch((err: unknown) => {
        setConnectError(err instanceof Error && err.message ? err.message : connectFailed);
      });
  }, [pendingWallet, wallet, connect, useConnectedWallet, onClose, connectFailed]);

  const handleConnectWallet = (name: WalletName) => {
    setConnectError(null);
    select(name);
    setPendingWallet(name);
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
      setInputError(copy.invalidAddress);
    }
  };

  return (
    <SolaryDrawer
      open={open}
      onClose={onClose}
      title={copy.drawerTitle}
      description={copy.drawerDesc}
      maxWidthClass="md:max-w-md"
    >
      <div className="flex items-center justify-between border-b border-[var(--solary-divider)] px-5 py-4">
        <h2 className="text-base font-bold tracking-tight">{copy.heading}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={nav.close}
          className="solary-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="divide-y divide-[var(--solary-divider)]">
        {/* Connect Wallet (Non-Custodial) */}
        <section className="space-y-3 p-5">
          <div className="text-xs font-semibold text-[var(--solary-ink-2)]">
            {copy.connectHeading}
          </div>

          {connected && publicKey ? (
            <div className="flex items-center justify-between rounded-2xl border border-[var(--solary-border)] bg-[var(--solary-ground)]/70 p-3.5">
              <button
                type="button"
                onClick={() => {
                  useConnectedWallet();
                  onClose();
                }}
                className="flex items-center gap-2.5 text-left"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--solary-green-soft)] text-[var(--solary-green)]">
                  <Wallet className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-code text-xs font-bold">
                    {wallet?.adapter.name ?? "Wallet"} ({shortenAddress(publicKey.toBase58())})
                  </div>
                  <div className="text-[11px] font-medium text-[var(--solary-green)]">
                    {walletMode === "connected" ? copy.activeSigning : copy.tapToActivate}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => void disconnect()}
                className="rounded-full bg-[var(--solary-soft)] px-3 py-1 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
              >
                {copy.disconnect}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {orderWalletChoices(wallets).map((w) => (
                <button
                  key={w.adapter.name}
                  type="button"
                  onClick={() => handleConnectWallet(w.adapter.name)}
                  className="solary-press flex items-center justify-center gap-2 rounded-full bg-[var(--solary-ink)] px-3 py-2.5 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>{w.adapter.name}</span>
                </button>
              ))}
            </div>
          )}

          {connectError && <p className="text-xs text-[var(--solary-red)]">{connectError}</p>}
        </section>

        {/* Multi-Wallet Watch-Only */}
        <section className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--solary-ink-2)]">
              {copy.watchHeading}
            </span>
            <span className="rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--solary-ink-3)] tabular-nums">
              {watchWallets.length}/5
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
              placeholder={copy.watchPlaceholder}
              className="font-code min-w-0 flex-1 rounded-full border border-[var(--solary-border)] bg-[var(--solary-ground)] px-4 py-2.5 text-xs text-[var(--solary-ink)] outline-none focus:border-[var(--solary-accent)]"
            />
            <button
              type="submit"
              className="solary-press flex items-center gap-1 rounded-full bg-[var(--solary-ink)] px-4 py-2.5 text-xs font-semibold text-[var(--solary-on-ink)] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{copy.add}</span>
            </button>
          </form>
          {inputError && <p className="text-xs text-[var(--solary-red)]">{inputError}</p>}

          {watchWallets.length > 0 && (
            <div className="divide-y divide-[var(--solary-divider)] overflow-hidden rounded-2xl border border-[var(--solary-border)]">
              {watchWallets.map((addr) => (
                <div key={addr} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <span className="font-code flex items-center gap-2 font-semibold">
                    <Eye className="h-3.5 w-3.5 text-[var(--solary-ink-3)]" />
                    {shortenAddress(addr)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeWatchWallet(addr)}
                    aria-label={copy.removeAria(addr)}
                    className="text-[var(--solary-ink-3)] hover:text-[var(--solary-red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Curated Live Mainnet Demos + Sample Showcase */}
        <section className="space-y-3 p-5">
          <div className="text-xs font-semibold text-[var(--solary-ink-2)]">{copy.livePresets}</div>
          <div className="space-y-2">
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
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all ${
                    isActive
                      ? "border-[var(--solary-accent)] bg-[var(--solary-accent-soft)]"
                      : "border-[var(--solary-border)] bg-[var(--solary-ground)]/50 hover:bg-[var(--solary-soft)]"
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{copy.presets[preset.id].label}</div>
                    <div className="text-xs text-[var(--solary-ink-3)]">
                      {copy.presets[preset.id].description}
                    </div>
                  </div>
                  {isActive && <Check className="h-4 w-4 text-[var(--solary-accent)]" />}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                selectShowcase();
                onClose();
              }}
              className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all ${
                walletMode === "showcase"
                  ? "border-[var(--solary-accent)] bg-[var(--solary-accent-soft)]"
                  : "border-[var(--solary-border)] bg-[var(--solary-ground)]/50 hover:bg-[var(--solary-soft)]"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--solary-accent-soft)] text-[var(--solary-accent)]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-semibold">{copy.showcaseTitle}</div>
                  <div className="text-xs text-[var(--solary-ink-3)]">{copy.showcaseDesc}</div>
                </div>
              </div>
              {walletMode === "showcase" && (
                <Check className="h-4 w-4 text-[var(--solary-accent)]" />
              )}
            </button>
          </div>
        </section>
      </div>
    </SolaryDrawer>
  );
}
