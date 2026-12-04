import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { SolaryProviders } from "@/components/providers/SolaryProviders";
import { SolaryApp } from "@/components/SolaryApp";
import { formatUsdExact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
import {
  analyzePerpPosition,
  analyzePortfolio,
  computePortfolioVaR,
  createPresetWorkspace,
  DEFAULT_HEDGE_RULES,
  evaluatePlaybook,
  getPositionContextualRemedies,
  type PortfolioAnalytics,
} from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import { JITOSOL_MINT, NATIVE_SOL_MINT, USDC_MINT } from "@/services/solana/constants";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import { parseJupiterPredictionPosition } from "@/services/solana/jupiterPrediction";
import { priceSpotAssets } from "@/services/solana/rpc";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type {
  KpiId,
  PerpPosition,
  PortfolioSnapshot,
  PredictionPosition,
  SpotAsset,
} from "@/types/portfolio";

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const NOW_MS = Date.parse("2026-12-04T12:00:00.000Z");
const UNKNOWN_MINT = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R";

const snapshotOf = (parts: Partial<PortfolioSnapshot>): PortfolioSnapshot => ({
  wallets: [WALLET],
  isDemo: false,
  timestampIso: new Date(NOW_MS).toISOString(),
  spotAssets: [],
  perpPositions: [],
  predictionPositions: [],
  restingOrders: [],
  venueRates: [],
  ...parts,
});

function renderHome(
  snapshot: PortfolioSnapshot,
  analytics: PortfolioAnalytics,
  enabledKpis: KpiId[],
  locale: AppLocale = "en"
) {
  return render(
    <PortfolioHomeView
      snapshot={snapshot}
      analytics={analytics}
      recommendations={[]}
      enabledKpis={enabledKpis}
      locale={locale}
      onOpenPerpDetail={vi.fn()}
      onOpenPredictionDetail={vi.fn()}
      onOpenProtect={vi.fn()}
      onGoToPlaybook={vi.fn()}
    />
  );
}

const solDownside = (strike: string, buyYesPrice = 0.2): PredictionCatalogMarket => ({
  eventId: "POLY-SOL",
  eventTitle: "What price will Solana hit in December?",
  marketId: `POLY-SOL-${strike}`,
  marketTitle: `↓ ${strike}`,
  provider: "polymarket",
  category: "crypto",
  closeTimeIso: new Date(NOW_MS + 10 * 86_400_000).toISOString(),
  buyYesPrice,
  sellYesPrice: buyYesPrice - 0.01,
  buyNoPrice: 1 - buyYesPrice + 0.01,
  sellNoPrice: 1 - buyYesPrice - 0.01,
  spreadPct: 1,
  volumeUsd: 10_000,
  correlatedAsset: "SOL",
  correlationBeta: -1,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("L1 liquid-staking holders get SOL's own price", () => {
  it("adds SOL to the same price batch and sets it as the LST row's underlying price", async () => {
    vi.resetModules();
    vi.stubEnv("ORBITFLARE_RPC_URL", "https://rpc.example.test");
    vi.stubEnv("JUPITER_API_KEY", "test-key");
    const requested: string[][] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const ids = (new URL(url).searchParams.get("ids") ?? "").split(",");
        requested.push(ids);
        const usd: Record<string, number> = { [JITOSOL_MINT]: 268.4, [NATIVE_SOL_MINT]: 214.7 };
        return new Response(
          JSON.stringify(Object.fromEntries(ids.map((m) => [m, { usdPrice: usd[m] }])))
        );
      })
    );
    const rpc = await import("@/services/solana/rpc");
    const prices = await rpc.fetchTokenPricesUsd([JITOSOL_MINT]);

    expect(requested).toHaveLength(1);
    expect(requested[0]).toContain(NATIVE_SOL_MINT);
    const [jito] = rpc.priceSpotAssets(WALLET, new Map([[JITOSOL_MINT, 10]]), prices);
    expect(jito).toMatchObject({ symbol: "JitoSOL", priceUsd: 268.4, underlyingPriceUsd: 214.7 });
  });

  it("the insurance plan computes its trigger from SOL's price for a JitoSOL-only wallet", () => {
    const spot = priceSpotAssets(WALLET, new Map([[JITOSOL_MINT, 100]]), {
      [JITOSOL_MINT]: 268.4,
      [NATIVE_SOL_MINT]: 214.7,
    });
    const snapshot = snapshotOf({ spotAssets: spot });
    const analytics = analyzePortfolio(snapshot, NOW_MS);
    const plans = evaluatePlaybook(
      analytics,
      createPresetWorkspace("wealth"),
      [solDownside("180")],
      snapshot
    );
    const ins = plans.find((p) => p.kind === "event_insurance")!;
    const expectedPct = (180 / 214.7 - 1) * 100;

    expect(ins.plainSummary).not.toMatch(/Trigger price unknown/);
    expect(ins.stressOverlay).toMatchObject({ kind: "event_insurance" });
    expect((ins.stressOverlay as { triggerShockPct?: number }).triggerShockPct ?? NaN).toBeCloseTo(
      expectedPct,
      6
    );
    expect(ins.plainSummary).toContain(`falls to $180 (${expectedPct.toFixed(1)}%)`);
  });
});

describe("L2 unpriced assets", () => {
  it("during a price outage lists known assets as unpriced and keeps unknown mints hidden", () => {
    const assets = priceSpotAssets(
      WALLET,
      new Map([
        [NATIVE_SOL_MINT, 3],
        [USDC_MINT, 50],
        [UNKNOWN_MINT, 12_345],
      ]),
      null
    );
    expect(assets.map((a) => a.mint).sort()).toEqual([NATIVE_SOL_MINT, USDC_MINT].sort());
    expect(assets.find((a) => a.mint === NATIVE_SOL_MINT)).toMatchObject({ isUnpriced: true });
  });

  const unpricedSol: SpotAsset = {
    walletAddress: WALLET,
    mint: NATIVE_SOL_MINT,
    symbol: "SOL",
    amount: 3,
    priceUsd: 0,
    valueUsd: 0,
    isStablecoin: false,
    isUnpriced: true,
  };
  const usdc: SpotAsset = {
    walletAddress: WALLET,
    mint: USDC_MINT,
    symbol: "USDC",
    amount: 50,
    priceUsd: 1,
    valueUsd: 50,
    isStablecoin: true,
  };

  it.each([
    ["en", "Unpriced"],
    ["fr", "Non coté"],
  ] as const)("Home marks the row as unpriced with no $0.00 (%s)", (locale, mark) => {
    const snapshot = snapshotOf({ spotAssets: [usdc, unpricedSol] });
    renderHome(snapshot, analyzePortfolio(snapshot, NOW_MS), ["freeCash"], locale);
    const row = screen.getByText(mark).closest(".rounded-2xl")!;
    expect(row.textContent).toContain("SOL");
    expect(row.textContent).not.toContain("$0.00");
    expect(row.textContent).not.toMatch(/\$0(?![\d.,])/);
  });
});

describe("L3 empty wallet Net Delta tile", () => {
  it.each(["en", "fr"] as const)("does not claim 100%% cash at a net worth of 0 (%s)", (locale) => {
    const snapshot = snapshotOf({});
    renderHome(snapshot, analyzePortfolio(snapshot, NOW_MS), ["netDelta"], locale);
    expect(document.body.textContent).not.toMatch(/100% cash/);
  });
});

describe("L4 won ticket without payout or mark", () => {
  it("values a claimable winner at 1 USD per share", () => {
    const pos = parseJupiterPredictionPosition(
      {
        pubkey: "WonNoPayout",
        marketId: "POLY-7536633-1",
        isYes: false,
        contractsDecimal: "250.5",
        avgPriceUsd: "400000",
        markPriceUsd: "0",
        claimed: false,
        claimable: true,
        eventMetadata: { title: "Will it rain?", category: "weather" },
        marketMetadata: { title: "Rain", status: "closed", result: "no" },
      },
      WALLET
    )!;
    const analytics = analyzePortfolio(snapshotOf({ predictionPositions: [pos] }), NOW_MS);
    expect(pos.status).toBe("claimable");
    expect(analytics.predictions[0]!.markValueUsd).toBeCloseTo(250.5, 9);
  });
});

describe("L5 persisted hedge rules with bad values", () => {
  const STORE_KEY = "solary-workspace-v1";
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
  });

  it("falls back to each rule's default and the app renders", async () => {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        state: {
          watchWallets: [],
          hasManualConfig: true,
          config: {
            activePreset: "custom",
            enabledKpis: ["var95"],
            hedgeRules: {
              liquidationGuard: null,
              varCapGuard: { id: "varCapGuard", enabled: true, threshold: "12%" },
              feeBleedGuard: { id: "feeBleedGuard", enabled: "yes", threshold: 30 },
              eventConcentrationGuard: { enabled: false, threshold: null },
              resolutionCountdownGuard: 7,
            },
          },
        },
        version: 0,
      })
    );
    await useWorkspaceStore.persist.rehydrate();

    const rules = useWorkspaceStore.getState().config.hedgeRules;
    expect(rules.liquidationGuard).toEqual(DEFAULT_HEDGE_RULES.liquidationGuard);
    expect(rules.varCapGuard).toEqual(DEFAULT_HEDGE_RULES.varCapGuard);
    expect(rules.feeBleedGuard).toEqual({ ...DEFAULT_HEDGE_RULES.feeBleedGuard, threshold: 30 });
    expect(rules.eventConcentrationGuard).toEqual({
      ...DEFAULT_HEDGE_RULES.eventConcentrationGuard,
      enabled: false,
    });
    expect(rules.resolutionCountdownGuard).toEqual(DEFAULT_HEDGE_RULES.resolutionCountdownGuard);
    expect(rules.deltaNeutralizer).toEqual(DEFAULT_HEDGE_RULES.deltaNeutralizer);

    const body = { snapshot: buildShowcaseSnapshot(), warnings: [], rpcProvider: "orbitflare" };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const payload = url.startsWith("/api/portfolio")
          ? body
          : url.startsWith("/api/prediction-markets")
            ? { markets: [] }
            : { items: [] };
        return new Response(JSON.stringify(payload), {
          headers: { "Content-Type": "application/json" },
        });
      })
    );
    render(
      <SolaryProviders>
        <SolaryApp />
      </SolaryProviders>
    );
    expect(await screen.findByText("True Net Worth", {}, { timeout: 4000 })).toBeTruthy();
  });
});

describe("L6 Jupiter perp delta at mark", () => {
  const jupLong: PerpPosition = {
    id: "jup-sol",
    walletAddress: WALLET,
    venue: "jupiter",
    market: "SOL-PERP",
    asset: "SOL",
    side: "LONG",
    sizeUsd: 11_500,
    collateralUsd: 5_000,
    entryPrice: 178.4,
    markPrice: 186.2,
    liquidationPrice: 0,
    unrealizedPnlUsd: 502.8,
    accruedFeeUsd: 0,
    openCloseFeeEstUsd: 0,
    hourlyCarryRate: 0,
    maintenanceMarginUsd: 0,
  };
  const markNotional = (11_500 / 178.4) * 186.2;

  it.each(["LONG", "SHORT"] as const)(
    "Net Delta equals sign x size / entry x mark (%s)",
    (side) => {
      const sign = side === "LONG" ? 1 : -1;
      const snapshot = snapshotOf({
        perpPositions: [{ ...jupLong, side, unrealizedPnlUsd: sign * 502.8 }],
      });
      const delta = analyzePortfolio(snapshot, NOW_MS).assetDeltas[0]!.netDeltaUsd;
      expect(Math.abs(delta / (sign * markNotional) - 1)).toBeLessThan(0.001);
    }
  );

  it("VaR matches the same exposure held as a Phoenix perp sized at mark", () => {
    const nw = 10_000;
    const jup = snapshotOf({ perpPositions: [jupLong] });
    const phxPos: PerpPosition = { ...jupLong, venue: "phoenix", sizeUsd: markNotional };
    const phx = snapshotOf({ perpPositions: [phxPos] });
    const jupVar = computePortfolioVaR(jup, [analyzePerpPosition(jupLong, [])], [], nw);
    const phxVar = computePortfolioVaR(phx, [analyzePerpPosition(phxPos, [])], [], nw);
    expect(jupVar.var95Usd24h).toBeGreaterThan(0);
    expect(jupVar.var95Usd24h).toBeCloseTo(phxVar.var95Usd24h, 6);
  });

  it("the position's delta hedge starts from the same mark delta", () => {
    const snapshot = snapshotOf({ perpPositions: [jupLong] });
    const analytics = analyzePortfolio(snapshot, NOW_MS);
    const [ctxDelta] = getPositionContextualRemedies(
      { kind: "perp", position: analytics.perps[0]! },
      analytics
    ).filter((p) => p.kind === "phoenix_delta_hedge");
    expect(ctxDelta!.linearOrder!.deltaBeforeUsd).toBeCloseTo(markNotional, 6);
  });
});

describe("L8 plan cost wording keeps cents", () => {
  const openPred: PredictionPosition = {
    id: "pred-1",
    walletAddress: WALLET,
    venue: "jupiter-prediction",
    marketId: "POLY-1",
    question: "Will the final go to overtime?",
    category: "sports",
    outcome: "YES",
    shares: 100,
    avgEntryPrice: 0.4,
    markPrice: 0.56,
    resolutionDateIso: new Date(NOW_MS + 2 * 86_400_000).toISOString(),
    status: "open",
  };

  it("a counter-hedge title and a resolution summary show cents when the cost is not whole", () => {
    const snapshot = snapshotOf({ predictionPositions: [openPred] });
    const analytics = analyzePortfolio(snapshot, NOW_MS);
    const [, hedge] = getPositionContextualRemedies(
      { kind: "prediction", position: analytics.predictions[0]! },
      analytics
    );
    expect(hedge!.upfrontCostUsd).toBeCloseTo(17.6, 9);
    expect(hedge!.title).toBe("Buy 40 NO shares ($17.60)");

    const resSoon = evaluatePlaybook(
      analytics,
      createPresetWorkspace("prediction"),
      [],
      snapshot
    ).find((p) => p.id.startsWith("res-soon-"))!;
    expect(resSoon.plainSummary).toContain(`(${formatUsdExact(resSoon.upfrontCostUsd)})`);
  });

  it("an insurance summary shows cents when the cost is not whole, and whole dollars stay plain", () => {
    const usdcCash: SpotAsset = {
      walletAddress: WALLET,
      mint: USDC_MINT,
      symbol: "USDC",
      amount: 100,
      priceUsd: 1,
      valueUsd: 100,
      isStablecoin: true,
    };
    const sol: SpotAsset = {
      walletAddress: WALLET,
      mint: NATIVE_SOL_MINT,
      symbol: "SOL",
      amount: 100,
      priceUsd: 200,
      valueUsd: 20_000,
      isStablecoin: false,
    };
    const snapshot = snapshotOf({ spotAssets: [usdcCash, sol] });
    const analytics = analyzePortfolio(snapshot, NOW_MS);
    const insFor = (price: number) =>
      evaluatePlaybook(
        analytics,
        createPresetWorkspace("wealth"),
        [solDownside("160", price)],
        snapshot
      ).find((p) => p.kind === "event_insurance")!;

    const cents = insFor(0.183);
    expect(cents.upfrontCostUsd % 1).not.toBe(0);
    const exact = formatUsdExact(cents.upfrontCostUsd);
    expect(cents.plainSummary).toContain(`Pay ${exact} USDC`);
    expect(cents.plainSummary).toContain(`max loss is ${exact}.`);

    const whole = insFor(0.2);
    expect(whole.upfrontCostUsd).toBe(Math.round(whole.upfrontCostUsd));
    expect(whole.plainSummary).toContain(`Pay $${whole.upfrontCostUsd} USDC`);
  });
});
