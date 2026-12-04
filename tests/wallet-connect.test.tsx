import type { Adapter } from "@solana/wallet-adapter-base";
import { WalletProvider } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { orderWalletChoices, WalletSwitcherSheet } from "@/components/wallet/WalletSwitcherSheet";
import { useWorkspaceStore } from "@/stores/workspaceStore";

// Wallet Standard wallet trimmed from the browser mock used to reproduce the bug live.
const ADDRESS = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";
const CHAINS = ["solana:mainnet", "solana:devnet", "solana:testnet"];
const account = {
  address: ADDRESS,
  publicKey: new PublicKey(ADDRESS).toBytes(),
  chains: CHAINS,
  features: ["solana:signTransaction"],
  label: "Mock",
};
const calls: string[] = [];
let connectError: Error | null = null;
let accounts: (typeof account)[] = [];
const listeners: Record<string, ((payload: unknown) => void)[]> = {};
const emit = (event: string, payload: unknown) =>
  (listeners[event] ?? []).forEach((fn) => fn(payload));

const mockWallet = {
  version: "1.0.0",
  name: "MockWallet",
  icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnLz4=",
  chains: CHAINS,
  get accounts() {
    return accounts.slice();
  },
  features: {
    "standard:connect": {
      version: "1.0.0",
      connect: async () => {
        calls.push("connect");
        if (connectError) throw connectError;
        accounts = [account];
        emit("change", { accounts: accounts.slice() });
        return { accounts: accounts.slice() };
      },
    },
    "standard:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
        calls.push("disconnect");
        accounts = [];
        emit("change", { accounts: [] });
      },
    },
    "standard:events": {
      version: "1.0.0",
      on: (event: string, fn: (payload: unknown) => void) => {
        (listeners[event] ??= []).push(fn);
        return () => {
          listeners[event] = (listeners[event] ?? []).filter((f) => f !== fn);
        };
      },
    },
    "solana:signTransaction": {
      version: "1.0.0",
      supportedTransactionVersions: ["legacy", 0],
      signTransaction: async () => {
        throw new Error("Mock wallet: user rejected the request");
      },
    },
  },
};

type RegisterApi = { register: (wallet: unknown) => void };
window.dispatchEvent(
  new CustomEvent("wallet-standard:register-wallet", {
    detail: ({ register }: RegisterApi) => register(mockWallet),
  })
);
window.addEventListener("wallet-standard:app-ready", (event) =>
  ((event as CustomEvent).detail as RegisterApi).register(mockWallet)
);

const NO_ADAPTERS: Adapter[] = [];

function renderSheet() {
  const onClose = vi.fn();
  render(
    <WalletProvider wallets={NO_ADAPTERS} autoConnect={false}>
      <WalletSwitcherSheet open onClose={onClose} />
    </WalletProvider>
  );
  return onClose;
}

const clickMockWallet = async () =>
  fireEvent.click(await screen.findByRole("button", { name: "MockWallet" }));

describe("WalletSwitcherSheet wallet connection", () => {
  beforeEach(() => {
    localStorage.clear();
    calls.length = 0;
    connectError = null;
    accounts = [];
    useWorkspaceStore.setState({ walletMode: "preset" });
  });

  it("W1: connects on the first click on a wallet", async () => {
    const onClose = renderSheet();
    await clickMockWallet();

    expect(await screen.findByText("MockWallet (Hdf9…iXf6)")).toBeTruthy();
    expect(calls).toEqual(["connect"]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useWorkspaceStore.getState().walletMode).toBe("connected");
  });

  it("W2: shows a fallback message when the connection error has an empty message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    connectError = new Error("");
    const onClose = renderSheet();
    await clickMockWallet();

    expect(await screen.findByText("Could not connect wallet.")).toBeTruthy();
    expect(calls.filter((c) => c === "connect")).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("W3: reconnects with one click after a disconnect", async () => {
    renderSheet();
    await clickMockWallet();
    await screen.findByText("MockWallet (Hdf9…iXf6)");

    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await clickMockWallet();

    expect(await screen.findByText("MockWallet (Hdf9…iXf6)")).toBeTruthy();
    expect(calls).toEqual(["connect", "disconnect", "connect"]);
  });

  it("W3: connects a wallet that is already selected", async () => {
    localStorage.setItem("walletName", JSON.stringify("MockWallet"));
    renderSheet();
    await clickMockWallet();

    expect(await screen.findByText("MockWallet (Hdf9…iXf6)")).toBeTruthy();
    expect(calls).toEqual(["connect"]);
  });
});

describe("wallet choices", () => {
  it("keeps Solflare and Phantom on the list when four other wallets are installed first", () => {
    const installed = ["Backpack", "Glow", "Coin98", "Trust", "Phantom", "Solflare"].map(
      (name) => ({
        adapter: { name },
      })
    );
    expect(orderWalletChoices(installed).map((w) => w.adapter.name)).toEqual([
      "Solflare",
      "Phantom",
      "Backpack",
      "Glow",
    ]);
  });
});
