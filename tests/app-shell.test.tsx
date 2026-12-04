import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Adapter } from "@solana/wallet-adapter-base";
import { WalletProvider } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SolarHorizonInstrument } from "@/components/charts/SolarHorizonInstrument";
import { SolaryProviders } from "@/components/providers/SolaryProviders";
import { SolaryApp } from "@/components/SolaryApp";
import { WalletSwitcherSheet } from "@/components/wallet/WalletSwitcherSheet";
import { analyzePortfolio, createPresetWorkspace, evaluatePlaybook } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import { useWorkspaceStore } from "@/stores/workspaceStore";

const STORE_KEY = "solary-workspace-v1";
const ADDRESS = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";
const ROOT = path.resolve(__dirname, "..");

// Wallet Standard mock (same shape as tests/wallet-connect.test.tsx) with a connect we resolve by hand.
const CHAINS = ["solana:mainnet", "solana:devnet", "solana:testnet"];
const account = {
  address: ADDRESS,
  publicKey: new PublicKey(ADDRESS).toBytes(),
  chains: CHAINS,
  features: ["solana:signTransaction"],
  label: "Mock",
};
const calls: string[] = [];
let accounts: (typeof account)[] = [];
let settleConnect: ((fail: boolean) => void) | null = null;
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
      connect: () =>
        new Promise((resolve, reject) => {
          calls.push("connect");
          settleConnect = (fail) => {
            if (fail) return reject(new Error(""));
            accounts = [account];
            emit("change", { accounts: accounts.slice() });
            resolve({ accounts: accounts.slice() });
          };
        }),
    },
    "standard:disconnect": {
      version: "1.0.0",
      disconnect: async () => {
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const SHOWCASE_BODY = () => ({
  snapshot: JSON.parse(JSON.stringify(buildShowcaseSnapshot())),
  warnings: [],
  rpcProvider: "orbitflare",
});

function stubFetch(portfolio: () => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("/api/portfolio")) return portfolio();
    if (url.startsWith("/api/prediction-markets")) return json({ markets: [] });
    if (url.startsWith("/api/intel")) return json({ items: [] });
    return json({ error: "unexpected" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const renderApp = () =>
  render(
    <SolaryProviders>
      <SolaryApp />
    </SolaryProviders>
  );

async function reloadStore(raw: string) {
  localStorage.setItem(STORE_KEY, raw);
  await useWorkspaceStore.persist.rehydrate();
}

beforeEach(() => {
  useWorkspaceStore.setState({
    activeTab: "portfolio",
    walletMode: "preset",
    activeDemoPreset: "hybrid",
    watchWallets: [],
    config: createPresetWorkspace("wealth"),
    hasManualConfig: false,
    theme: "light",
    locale: "en",
  });
  localStorage.clear();
  calls.length = 0;
  accounts = [];
  settleConnect = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("F1 persisted workspace survives schema drift and reloads", () => {
  it("drops an unknown KPI id from storage and the app renders", async () => {
    await reloadStore(
      JSON.stringify({
        state: {
          watchWallets: [],
          config: { activePreset: "custom", enabledKpis: ["var95", "legacyKpi"], hedgeRules: {} },
          hasManualConfig: true,
          theme: "light",
          locale: "en",
        },
        version: 0,
      })
    );
    expect(useWorkspaceStore.getState().config.enabledKpis).toEqual(["var95"]);

    stubFetch(() => json(SHOWCASE_BODY()));
    renderApp();
    expect(await screen.findByText("True Net Worth", {}, { timeout: 4000 })).toBeTruthy();
  });

  it("falls back to no watch wallets when watchWallets is not an array", async () => {
    await reloadStore(
      JSON.stringify({
        state: { watchWallets: ADDRESS, walletMode: "watch", theme: "light", locale: "en" },
        version: 0,
      })
    );
    expect(useWorkspaceStore.getState().watchWallets).toEqual([]);
    expect(useWorkspaceStore.getState().walletMode).toBe("preset");

    stubFetch(() => json(SHOWCASE_BODY()));
    renderApp();
    expect(await screen.findByText("True Net Worth", {}, { timeout: 4000 })).toBeTruthy();
  });

  it("keeps the chosen demo preset across a reload", async () => {
    useWorkspaceStore.getState().selectDemoPreset("perp");
    const saved = localStorage.getItem(STORE_KEY)!;
    useWorkspaceStore.setState({ walletMode: "preset", activeDemoPreset: "hybrid" });

    await reloadStore(saved);
    expect(useWorkspaceStore.getState().walletMode).toBe("preset");
    expect(useWorkspaceStore.getState().activeDemoPreset).toBe("perp");
  });

  it("keeps a watch-only address active across a reload", async () => {
    useWorkspaceStore.getState().addWatchWallet(ADDRESS);
    const saved = localStorage.getItem(STORE_KEY)!;
    useWorkspaceStore.setState({ walletMode: "preset", watchWallets: [] });

    await reloadStore(saved);
    expect(useWorkspaceStore.getState().walletMode).toBe("watch");
    expect(useWorkspaceStore.getState().watchWallets).toEqual([ADDRESS]);
  });
});

describe("F2 portfolio API failure shows an error with Retry", () => {
  it("replaces the skeleton with a Retry action on HTTP 500, and Retry loads the portfolio", async () => {
    let fail = true;
    const fetchMock = stubFetch(() =>
      fail ? json({ error: "Failed to aggregate portfolio." }, 500) : json(SHOWCASE_BODY())
    );
    renderApp();

    const retry = await screen.findByRole("button", { name: "Retry" }, { timeout: 4000 });
    expect(screen.getByText("Failed to aggregate portfolio.")).toBeTruthy();
    expect(document.querySelector(".animate-pulse")).toBeNull();

    fail = false;
    fireEvent.click(retry);
    expect(await screen.findByText("True Net Worth", {}, { timeout: 4000 })).toBeTruthy();
    const portfolioCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).startsWith("/api/portfolio")
    );
    expect(portfolioCalls.length).toBe(3);
  });

  it("shows a readable message instead of a JSON parser error for an HTML 502", async () => {
    stubFetch(
      () =>
        new Response("<html><body>Bad gateway</body></html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        })
    );
    renderApp();

    expect(await screen.findByRole("button", { name: "Retry" }, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText("Portfolio API error (502)")).toBeTruthy();
    expect(screen.queryByText(/Unexpected token|not valid JSON/)).toBeNull();
  });

  it("translates the error state in French", async () => {
    useWorkspaceStore.setState({ locale: "fr" });
    stubFetch(() => json({ error: "Failed to aggregate portfolio." }, 500));
    renderApp();
    expect(
      await screen.findByRole("button", { name: "Réessayer" }, { timeout: 4000 })
    ).toBeTruthy();
  });
});

describe("F3 accessibility", () => {
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("moves focus into the drawer, traps it, and returns it to the trigger on close", async () => {
    // Real browsers have matchMedia, so SolaryDrawer renders Vaul (not the jsdom fallback).
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <WalletProvider wallets={NO_ADAPTERS} autoConnect={false}>
          <button type="button" onClick={() => setOpen(true)}>
            Open wallets
          </button>
          <button type="button">Background action</button>
          <WalletSwitcherSheet open={open} onClose={() => setOpen(false)} />
        </WalletProvider>
      );
    }
    render(<Harness />);

    const trigger = screen.getByRole("button", { name: "Open wallets" });
    const background = screen.getByRole("button", { name: "Background action" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    act(() => background.focus());
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("lets the keyboard change the Solar Horizon shock and exposes its value", () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const recs = evaluatePlaybook(analytics, createPresetWorkspace("wealth"), []);
    const onReadoutChange = vi.fn();
    render(
      <SolarHorizonInstrument
        snapshot={snapshot}
        analytics={analytics}
        recommendations={recs}
        onReadoutChange={onReadoutChange}
      />
    );

    const slider = screen.getByRole("slider", { name: /What if .* moves\?/ }) as HTMLInputElement;
    expect(slider.tabIndex).toBe(0);
    expect(slider.min).toBe("-30");
    expect(slider.max).toBe("30");
    expect(slider.value).toBe("0");
    expect(slider.getAttribute("aria-valuetext")).toMatch(/0%/);

    fireEvent.change(slider, { target: { value: "-10" } });
    expect(slider.value).toBe("-10");
    expect(slider.getAttribute("aria-valuetext")).toMatch(/-10(\.0)?%/);
    expect(onReadoutChange).toHaveBeenLastCalledWith(expect.objectContaining({ shockPct: -10 }));
  });

  it("gives light-theme secondary text at least 4.5:1 contrast", () => {
    const css = readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
    const token = (name: string) => {
      const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
      if (!m) throw new Error(`missing --${name}`);
      return m[1]!;
    };
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };

    for (const bg of ["solary-surface", "solary-ground", "solary-soft"]) {
      expect(ratio(token("solary-ink-3"), token(bg))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(token("solary-green"), token(bg))).toBeGreaterThanOrEqual(4.5);
      expect(ratio(token("solary-red"), token(bg))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("F4 fonts respect their licences", () => {
  it("self-hosts the OFL fonts with their licence text and loads no Google font", () => {
    const layout = readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layout).not.toMatch(/next\/font\/google/);
    for (const file of [
      "DMSans-Variable.woff2",
      "JetBrainsMono-Variable.woff2",
      "OFL-DMSans.txt",
      "OFL-JetBrainsMono.txt",
    ]) {
      expect(existsSync(path.join(ROOT, "src/app/fonts", file))).toBe(true);
      expect(layout.includes(file) || file.startsWith("OFL")).toBe(true);
    }
  });

  it("never commits Satoshi, whose licence forbids redistribution: Fontshare serves it", () => {
    const layout = readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
    expect(layout).toMatch(/api\.fontshare\.com\/v2\/css\?f\[\]=satoshi/);
    expect(readdirSync(path.join(ROOT, "src/app/fonts")).filter((f) => /satoshi/i.test(f))).toEqual(
      []
    );
  });
});

describe("F5 a second click while a wallet connect is pending", () => {
  function renderSheet() {
    const onClose = vi.fn();
    render(
      <WalletProvider wallets={NO_ADAPTERS} autoConnect={false}>
        <WalletSwitcherSheet open onClose={onClose} />
      </WalletProvider>
    );
    return onClose;
  }

  async function doubleClickMockWallet() {
    const button = await screen.findByRole("button", { name: "MockWallet" });
    fireEvent.click(button);
    await waitFor(() => expect(calls).toEqual(["connect"]));
    fireEvent.click(button);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }

  it("keeps the sheet open until the wallet actually connects", async () => {
    const onClose = renderSheet();
    await doubleClickMockWallet();

    expect(onClose).not.toHaveBeenCalled();
    expect(useWorkspaceStore.getState().walletMode).toBe("preset");

    await act(async () => settleConnect?.(false));
    expect(await screen.findByText("MockWallet (Hdf9…iXf6)")).toBeTruthy();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(useWorkspaceStore.getState().walletMode).toBe("connected");
    expect(calls).toEqual(["connect"]);
  });

  it("shows the connect error on the open sheet when the pending connect fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onClose = renderSheet();
    await doubleClickMockWallet();

    await act(async () => settleConnect?.(true));
    expect(await screen.findByText("Could not connect wallet.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(useWorkspaceStore.getState().walletMode).toBe("preset");
  });
});
