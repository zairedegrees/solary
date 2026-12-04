import { fireEvent, render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { GET as getPredictionMarkets } from "@/app/api/prediction-markets/route";
import { VarDistributionChart } from "@/components/charts/VarDistributionChart";
import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { PositionDetailSheet } from "@/components/portfolio/PositionDetailSheet";
import { formatSignedPct, formatUsdCompact, formatUsdExact } from "@/lib/format";
import type { AppLocale } from "@/lib/i18n";
import {
  analyzePortfolio,
  createPresetWorkspace,
  evaluatePlaybook,
  type AnalyzedPredictionPosition,
  type PortfolioAnalytics,
} from "@/lib/quant";
import {
  fetchPredictionCatalog,
  parseJupiterPredictionPosition,
  type PredictionCatalogMarket,
  type RawJupiterPredictionPosition,
} from "@/services/solana/jupiterPrediction";
import type { KpiId, PortfolioSnapshot, PredictionPosition } from "@/types/portfolio";

vi.mock("@/services/solana/jupiterPrediction", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/jupiterPrediction")>()),
  fetchPredictionCatalog: vi.fn(),
}));

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const NOW_SEC = 1_796_400_000;

// Trimmed from GET /prediction/v1/positions (prediction preset wallet, 2026-12-03).
const wonTicket = {
  pubkey: "EKx3kY4Qcwxhkv2M5kC2NVwt1nJZA7UjerXjXLyaTtNL",
  marketId: "POLY-7536633-1",
  isYes: true,
  contractsDecimal: "1535.92",
  totalCostUsd: "1477631199",
  avgPriceUsd: "962049",
  markPriceUsd: "1000000",
  claimed: false,
  claimable: true,
  payoutUsd: "1535920000",
  settlementDate: 1796326800,
  eventMetadata: {
    title: "Counter-Strike: Aurora Gaming vs NIP (BO3) - PGL Major Singapore Stage 3",
    category: "esports",
    subcategory: "cs2",
    closeTime: 1796326800,
    isActive: false,
  },
  marketMetadata: {
    title: "NIP",
    provider: "polymarket",
    status: "closed",
    result: "yes",
    closeTime: 1796326800,
  },
} satisfies RawJupiterPredictionPosition & { payoutUsd: string };

const openTicket = {
  pubkey: "H8wXrcZajSWpLtuApKBKPdFPBpnUbCcbVHAoXt1SMg6a",
  marketId: "POLY-7553798-0",
  isYes: true,
  contractsDecimal: "106.27",
  totalCostUsd: "97642131",
  avgPriceUsd: "918811",
  markPriceUsd: "999000",
  sellPriceUsd: "999000",
  claimed: false,
  claimable: false,
  payoutUsd: "106270000",
  settlementDate: 1796925600,
  eventMetadata: {
    title: "M15 San Diego, CA: Hugo Hashimoto vs Aleksi Lofman",
    category: "sports",
    subcategory: "itf",
    closeTime: 1796925600,
    isActive: true,
  },
  marketMetadata: {
    title: "Hugo Hashimoto",
    provider: "polymarket",
    status: "open",
    result: null,
    closeTime: 1796925600,
  },
} satisfies RawJupiterPredictionPosition & { payoutUsd: string };

// Same market after close, before the result is published (never seen live; shape from the open one).
const closedNoResult = {
  ...openTicket,
  pubkey: "ClosedNoResu1t111111111111111111111111111111",
  markPriceUsd: "620000",
  sellPriceUsd: "620000",
  settlementDate: 1796300000,
  eventMetadata: { ...openTicket.eventMetadata, isActive: false, closeTime: 1796300000 },
  marketMetadata: { ...openTicket.marketMetadata, status: "closed", closeTime: 1796300000 },
};
const UPSTREAM_CLOSED_NO_RESULT_VALUE = 106.27 * 0.62;

function analyze(raws: RawJupiterPredictionPosition[], spot: PortfolioSnapshot["spotAssets"] = []) {
  const positions = raws
    .map((raw) => parseJupiterPredictionPosition(raw, WALLET, NOW_SEC))
    .filter((p): p is PredictionPosition => p !== null);
  const snapshot: PortfolioSnapshot = {
    wallets: [WALLET],
    isDemo: false,
    timestampIso: new Date(NOW_SEC * 1000).toISOString(),
    spotAssets: spot,
    perpPositions: [],
    predictionPositions: positions,
    restingOrders: [],
    venueRates: [],
  };
  return { positions, snapshot, analytics: analyzePortfolio(snapshot, NOW_SEC * 1000) };
}

function renderSheet(position: AnalyzedPredictionPosition, locale: AppLocale = "en") {
  return render(
    <PositionDetailSheet
      selected={{ kind: "prediction", position }}
      contextualRemedies={[]}
      locale={locale}
      onClose={vi.fn()}
      onOpenProtect={vi.fn()}
    />
  );
}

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

describe("A1: closed markets without a result, payout valuation and Won wording", () => {
  it("does not label a closed market with no result a loser and values it like upstream", () => {
    const { positions, analytics } = analyze([closedNoResult]);
    expect(positions[0]!.status).not.toBe("expired_unredeemed");
    expect(analytics.predictions[0]!.markValueUsd).toBeCloseTo(UPSTREAM_CLOSED_NO_RESULT_VALUE, 6);
    expect(analytics.predictionExpiredLossUsd).toBe(0);

    renderSheet(analytics.predictions[0]!);
    expect(screen.queryByText(/losing position/)).toBeNull();
  });

  it("does not label a paused market or a past-close market without metadata a loser", () => {
    const paused = {
      ...closedNoResult,
      marketMetadata: { ...closedNoResult.marketMetadata, status: "paused" },
    };
    const noMeta = { ...closedNoResult, marketMetadata: undefined };
    const { positions, analytics } = analyze([paused, noMeta]);
    expect(positions.map((p) => p.status)).not.toContain("expired_unredeemed");
    expect(analytics.predictionExpiredLossUsd).toBe(0);
    expect(analytics.predictionMarkValueUsd).toBeCloseTo(2 * UPSTREAM_CLOSED_NO_RESULT_VALUE, 6);
  });

  it("values a claimable ticket at its payout when the mark is missing or 0", () => {
    const noMark = {
      ...wonTicket,
      pubkey: "NoMark",
      markPriceUsd: undefined,
      sellPriceUsd: "0",
    };
    const zeroMark = { ...wonTicket, pubkey: "ZeroMark", markPriceUsd: "0" };
    const { analytics } = analyze([noMark, zeroMark]);
    for (const pr of analytics.predictions) {
      expect(pr.status).toBe("claimable");
      expect(pr.markValueUsd).toBeCloseTo(1535.92, 6);
    }
  });

  it("says Won only when the market result matches the side held", () => {
    const voidRefund = {
      ...wonTicket,
      pubkey: "VoidRefund",
      markPriceUsd: "500000",
      payoutUsd: "767960000",
      marketMetadata: { ...wonTicket.marketMetadata, result: "void" },
    };
    const { analytics } = analyze([wonTicket, voidRefund]);
    const [won, refund] = analytics.predictions;

    const first = renderSheet(won!);
    expect(screen.getByText(/Won · \$1,535\.92/)).toBeTruthy();
    first.unmount();

    renderSheet(refund!);
    expect(refund!.status).toBe("claimable");
    expect(screen.queryByText(/Won/)).toBeNull();
    expect(screen.getAllByText(/Claimable/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\$767\.96 claimable payout/)).toBeTruthy();
  });
});

describe("A2: claimable tickets collapse into one expandable Home row", () => {
  const claimables = Array.from({ length: 13 }, (_, i) => ({
    ...wonTicket,
    pubkey: `Claim${i}`,
    marketId: `POLY-75366${i}-1`,
    contractsDecimal: String(100 * (i + 1)),
    totalCostUsd: String(90_000_000 * (i + 1)),
    avgPriceUsd: "900000",
    payoutUsd: String(100_000_000 * (i + 1)),
    eventMetadata: { ...wonTicket.eventMetadata, title: `Esports final ${i + 1}` },
    marketMetadata: { ...wonTicket.marketMetadata, title: `Team ${String.fromCharCode(65 + i)}` },
  }));
  const questions = claimables.map(
    (_, i) => `Esports final ${i + 1} — Team ${String.fromCharCode(65 + i)}`
  );
  const claimableTotal = 100 * ((13 * 14) / 2);

  it("shows one collapsed row with count and total, expands to list them, keeps them in net worth", () => {
    const { snapshot, analytics } = analyze([openTicket, ...claimables]);
    renderHome(snapshot, analytics, createPresetWorkspace("prediction").enabledKpis);

    const row = screen.getByRole("button", { name: /claimable tickets/ });
    expect(screen.getAllByText(/claimable tickets \(included in Net Worth\)/)).toHaveLength(1);
    expect(row.textContent).toContain("13");
    expect(row.textContent).toContain(formatUsdCompact(claimableTotal));
    for (const q of questions) expect(screen.queryByText(q)).toBeNull();
    expect(
      screen.getAllByText("M15 San Diego, CA: Hugo Hashimoto vs Aleksi Lofman").length
    ).toBeGreaterThan(0);

    fireEvent.click(row);
    for (const q of questions) expect(screen.getAllByText(q).length).toBeGreaterThan(0);

    expect(analytics.trueNetWorthUsd).toBeCloseTo(claimableTotal + 106.27 * 0.999, 6);
    expect(document.body.textContent).toContain(formatUsdExact(analytics.trueNetWorthUsd));
  });

  it("labels the claimable row in French", () => {
    const { snapshot, analytics } = analyze([openTicket, ...claimables]);
    renderHome(snapshot, analytics, createPresetWorkspace("prediction").enabledKpis, "fr");
    const row = screen.getByRole("button", { name: /tickets à réclamer/ });
    expect(row.textContent).toContain("13");
    expect(
      screen.getAllByText(/tickets à réclamer \(inclus dans le patrimoine net\)/)
    ).toHaveLength(1);
  });
});

describe("A3 (ui-4): empty and zero states", () => {
  const emptySnapshot: PortfolioSnapshot = {
    wallets: ["7D1CXMnJ5k5wbx2dx5CNVr2P1WHZBquN3QwUykkjWz2r"],
    isDemo: false,
    timestampIso: new Date(NOW_SEC * 1000).toISOString(),
    spotAssets: [],
    perpPositions: [],
    predictionPositions: [],
    restingOrders: [],
    venueRates: [],
  };

  it("an empty wallet shows no 100% bucket, no 100/100 score and no -$0.00", () => {
    const analytics = analyzePortfolio(emptySnapshot, NOW_SEC * 1000);
    const config = createPresetWorkspace("wealth");
    render(
      <PortfolioHomeView
        snapshot={emptySnapshot}
        analytics={analytics}
        recommendations={evaluatePlaybook(analytics, config, [])}
        enabledKpis={config.enabledKpis}
        onOpenPerpDetail={vi.fn()}
        onOpenPredictionDetail={vi.fn()}
        onOpenProtect={vi.fn()}
        onGoToPlaybook={vi.fn()}
      />
    );
    expect(screen.queryByText("100%")).toBeNull();
    expect(screen.queryByText("100/100")).toBeNull();
    expect(document.body.textContent).not.toMatch(/-\$0\.00/);
  });

  it("the Simulate VaR breakdown prints no -$0.00 without exposure", () => {
    const analytics = analyzePortfolio(emptySnapshot, NOW_SEC * 1000);
    render(<VarDistributionChart varMetrics={analytics.varMetrics} />);
    expect(document.body.textContent).not.toMatch(/-\$0\.00/);
  });

  it("formatters never print a negative zero", () => {
    expect(formatUsdExact(-1e-9)).toBe("$0.00");
    expect(formatUsdExact(-1e-9, true)).toBe("+$0.00");
    expect(formatUsdCompact(-0.001)).toBe("$0.00");
    expect(formatUsdCompact(-0.001, true)).toBe("+$0.00");
    expect(formatSignedPct(-1e-9, 2)).toBe("+0.00%");
    expect(formatSignedPct(-0.04, 1)).toBe("+0.0%");
    expect(formatUsdExact(-0.01)).toBe("-$0.01");
    expect(formatSignedPct(-0.05, 1)).toBe("-0.1%");
  });

  it("six KPIs fill whole rows instead of leaving an orphan tile", () => {
    const analytics = analyzePortfolio(emptySnapshot, NOW_SEC * 1000);
    const kpis = createPresetWorkspace("perp").enabledKpis;
    expect(kpis).toHaveLength(6);
    const { container } = renderHome(emptySnapshot, analytics, kpis);
    const grid = container.querySelector("section.solary-bento > div.grid.grid-cols-2");
    expect(grid?.className).not.toContain("md:grid-cols-5");
    expect(grid?.className).toContain("md:grid-cols-3");
  });

  it("a flat Solar Horizon curve does not stack its Y labels on top of each other", () => {
    const analytics = analyzePortfolio(emptySnapshot, NOW_SEC * 1000);
    const { container } = renderHome(emptySnapshot, analytics, ["var95"]);
    const ys = [
      ...container.querySelectorAll(
        'svg[aria-label="Solar Horizon interactive risk curve"] text[x="638"]'
      ),
    ].map((t) => Number(t.getAttribute("y")));
    expect(ys.length).toBeGreaterThan(0);
    for (let i = 1; i < ys.length; i++) {
      expect(Math.abs(ys[i]! - ys[i - 1]!)).toBeGreaterThanOrEqual(12);
    }
  });

  it("a 9/100 diversification score is not labelled Balanced", () => {
    const { snapshot, analytics } = analyze([openTicket]);
    renderHome(snapshot, { ...analytics, diversificationScore: 9, overlappingAssets: [] }, [
      "diversification",
    ]);
    expect(screen.getByText("9/100")).toBeTruthy();
    expect(screen.queryByText("Balanced")).toBeNull();
  });
});

describe("A4 (submission-6): /api/prediction-markets honours limit as a market count", () => {
  const market: PredictionCatalogMarket = {
    eventId: "POLY-1",
    eventTitle: "What price will Solana hit in December?",
    marketId: "M",
    marketTitle: "↓ 120",
    provider: "polymarket",
    category: "crypto",
    closeTimeIso: null,
    buyYesPrice: 0.2,
    sellYesPrice: 0.19,
    buyNoPrice: 0.81,
    sellNoPrice: 0.8,
    spreadPct: 1,
    volumeUsd: 1000,
  };
  const catalog = Array.from({ length: 300 }, (_, i) => ({ ...market, marketId: `M${i}` }));

  it("returns at most limit markets", async () => {
    vi.mocked(fetchPredictionCatalog).mockResolvedValue(catalog);
    const res = await getPredictionMarkets(
      new NextRequest("http://localhost/api/prediction-markets?limit=5")
    );
    const body = (await res.json()) as { count: number; markets: unknown[] };
    expect(body.markets.length).toBeLessThanOrEqual(5);
    expect(body.count).toBe(body.markets.length);
  });

  it("returns at most 20 markets by default", async () => {
    vi.mocked(fetchPredictionCatalog).mockResolvedValue(catalog);
    const res = await getPredictionMarkets(
      new NextRequest("http://localhost/api/prediction-markets")
    );
    const body = (await res.json()) as { count: number };
    expect(body.count).toBeLessThanOrEqual(20);
  });

  it("lets the client keep the whole event window for Event Insurance matching", async () => {
    vi.mocked(fetchPredictionCatalog).mockResolvedValue(catalog);
    const res = await getPredictionMarkets(
      new NextRequest("http://localhost/api/prediction-markets?category=crypto&events=25&limit=500")
    );
    const body = (await res.json()) as { count: number };
    expect(vi.mocked(fetchPredictionCatalog)).toHaveBeenLastCalledWith({
      category: "crypto",
      query: "",
      limit: 25,
    });
    expect(body.count).toBe(300);
  });
});
