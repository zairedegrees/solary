import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { PositionDetailSheet } from "@/components/portfolio/PositionDetailSheet";
import {
  analyzePortfolio,
  createPresetWorkspace,
  evaluatePlaybook,
  runStressTest,
} from "@/lib/quant";
import { parseJupiterPredictionPosition } from "@/services/solana/jupiterPrediction";
import type { PortfolioSnapshot, PredictionPosition } from "@/types/portfolio";

const WALLET = "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P";
const NOW_SEC = 1_796_400_000;

// Trimmed from GET /prediction/v1/positions (prediction preset wallet).
const claimableWinner = {
  pubkey: "EKx3kY4Qcwxhkv2M5kC2NVwt1nJZA7UjerXjXLyaTtNL",
  marketId: "POLY-7536633-1",
  isYes: true,
  contractsDecimal: "1535.92",
  totalCostUsd: "1477631199",
  avgPriceUsd: "962049",
  markPriceUsd: "1000000",
  valueUsd: "1535920000",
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
};

const openPastClose = {
  pubkey: "C1ujkRGtv1Fcjnfx3xh2VENj8qZC9xJ9BvKqQtKk6kNn",
  marketId: "POLY-2695678",
  isYes: false,
  contractsDecimal: "2114.15",
  totalCostUsd: "1955588750",
  avgPriceUsd: "925000",
  markPriceUsd: "995000",
  sellPriceUsd: "995000",
  valueUsd: "2103579250",
  claimed: false,
  claimable: false,
  payoutUsd: "2114150000",
  settlementDate: 1796014740,
  eventMetadata: {
    title: "Next Prime Minister of Spain?",
    category: "politics",
    subcategory: "",
    closeTime: 1796014740,
    isActive: true,
  },
  marketMetadata: {
    title: "Pedro Sánchez",
    provider: "polymarket",
    status: "open",
    result: null,
    closeTime: 1796014740,
  },
};

// Real resolved-market shape with the losing side held (NO on a market that resolved YES).
const resolvedLoser = {
  pubkey: "FrodqxmDi4JFG7EWTh7vpQMN5TS4W66AJSoAAL4mnogf",
  marketId: "POLY-7547154-0",
  isYes: false,
  contractsDecimal: "1582.01",
  totalCostUsd: "116240000",
  avgPriceUsd: "73477",
  markPriceUsd: "0",
  valueUsd: "0",
  claimed: false,
  claimable: false,
  payoutUsd: "0",
  settlementDate: 1796310000,
  eventMetadata: {
    title: "Counter-Strike: FORZE Reload vs MOUZ NXT (BO3) - CCT Europe Group Stage",
    category: "esports",
    subcategory: "cs2",
    closeTime: 1796310000,
    isActive: false,
  },
  marketMetadata: {
    title: "FORZE Reload",
    provider: "polymarket",
    status: "closed",
    result: "yes",
    closeTime: 1796310000,
  },
};

function buildFixture() {
  const positions = [claimableWinner, openPastClose, resolvedLoser]
    .map((raw) => parseJupiterPredictionPosition(raw, WALLET, NOW_SEC))
    .filter((p): p is PredictionPosition => p !== null);
  const snapshot: PortfolioSnapshot = {
    wallets: [WALLET],
    isDemo: false,
    timestampIso: new Date(NOW_SEC * 1000).toISOString(),
    spotAssets: [],
    perpPositions: [],
    predictionPositions: positions,
    restingOrders: [],
    venueRates: [],
  };
  return { positions, snapshot, analytics: analyzePortfolio(snapshot, NOW_SEC * 1000) };
}

describe("Jupiter Prediction claimable winners and open markets past closeTime", () => {
  it("P1: gives winner, open and loser distinct statuses and values them at payout, mark and 0", () => {
    const { positions, analytics } = buildFixture();
    const [winner, open, loser] = analytics.predictions;

    expect(positions.map((p) => p.status)).toEqual(["claimable", "open", "expired_unredeemed"]);

    expect(winner!.markValueUsd).toBeCloseTo(1535.92, 6);
    expect(open!.markValueUsd).toBeCloseTo(2114.15 * 0.995, 6);
    expect(loser!.markValueUsd).toBe(0);

    expect(analytics.predictionMarkValueUsd).toBeCloseTo(1535.92 + 2103.57925, 6);
    expect(analytics.trueNetWorthUsd).toBeCloseTo(1535.92 + 2103.57925, 6);
    expect(analytics.predictionOpenCount).toBe(1);
    expect(winner!.truePnlUsd).toBeGreaterThan(0);
    expect(analytics.predictionExpiredLossUsd).toBeCloseTo(loser!.costBasisUsd, 6);
  });

  it("keeps the claimable payout in a zero-shock stress projection", () => {
    const { snapshot, analytics } = buildFixture();
    const result = runStressTest(snapshot, analytics, { priceShocksPct: {} });
    expect(result.projectedNetWorthUsd).toBeCloseTo(analytics.trueNetWorthUsd, 6);
  });

  it("P3: detail sheet does not describe a claimable winner as a losing position", () => {
    const { analytics } = buildFixture();
    const [winner, , loser] = analytics.predictions;

    const { unmount } = render(
      <PositionDetailSheet
        selected={{ kind: "prediction", position: winner! }}
        contextualRemedies={[]}
        onClose={vi.fn()}
        onOpenProtect={vi.fn()}
      />
    );
    expect(screen.queryByText(/losing position/i)).toBeNull();
    expect(screen.queryByText(/Settled at \$0\.00/)).toBeNull();
    expect(screen.queryByText("Expired", { exact: false })).toBeNull();
    expect(screen.getByText(/Won · \$1,535\.92 claimable/)).toBeTruthy();
    unmount();

    render(
      <PositionDetailSheet
        selected={{ kind: "prediction", position: loser! }}
        contextualRemedies={[]}
        onClose={vi.fn()}
        onOpenProtect={vi.fn()}
      />
    );
    expect(screen.getByText(/unredeemed losing position/)).toBeTruthy();
  });

  it("P3: Home keeps claimable winners out of the collapsed expired row", () => {
    const { snapshot, analytics } = buildFixture();
    const config = createPresetWorkspace("prediction");

    render(
      <PortfolioHomeView
        snapshot={snapshot}
        analytics={analytics}
        recommendations={evaluatePlaybook(analytics, config, [])}
        enabledKpis={config.enabledKpis}
        onOpenPerpDetail={vi.fn()}
        onOpenPredictionDetail={vi.fn()}
        onOpenProtect={vi.fn()}
        onGoToPlaybook={vi.fn()}
      />
    );

    expect(screen.getByText("expired position (included in True PnL)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /claimable ticket/ }));
    expect(
      screen.getAllByText(
        "Counter-Strike: Aurora Gaming vs NIP (BO3) - PGL Major Singapore Stage 3"
      ).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Claimable").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Next Prime Minister of Spain? — Pedro Sánchez").length
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText("Counter-Strike: FORZE Reload vs MOUZ NXT (BO3) - CCT Europe Group Stage")
    ).toBeNull();
  });
});
