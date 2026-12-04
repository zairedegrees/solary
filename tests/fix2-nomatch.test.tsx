import { render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { useHedgeExecution } from "@/hooks/useHedgeExecution";
import { analyzePortfolio, type DetailedHedgePlan } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({
    publicKey: { toBase58: () => "BdHBxJjFrR8Ra6wQfp3P5VyinXm7u2EcJ1CRwtN38BBA" },
    signTransaction: vi.fn(),
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

// Shape of buildEventInsurancePlan when the catalog has no live contract
const noMatchPlan: DetailedHedgePlan = {
  id: "event-ins-sol",
  ruleId: "eventConcentrationGuard",
  kind: "event_insurance",
  targetAsset: "SOL",
  severity: "warning",
  venue: "jupiter-prediction",
  title: "Event Insurance: no live SOL contract",
  plainSummary:
    "No live Jupiter Prediction contract on SOL downside closes 3+ days out right now, so there is nothing to buy and no payout is modelled.",
  upfrontCostUsd: 0,
  collateralRequiredUsd: 0,
  projectedProtectionUsd: 0,
  preventsLiquidation: false,
  matchedMarket: {
    marketId: "SIM-SOL-PUT",
    question: "No live SOL downside contract",
    outcome: "YES",
    pricePerShare: 0,
    shares: 0,
    maxPayoutUsd: 0,
  },
};

// Shape of a counter-hedge on a position held on another venue: no Jupiter market behind it
const otherVenuePlan: DetailedHedgePlan = {
  ...noMatchPlan,
  id: "ctx-pred-hedge-world",
  title: "Counter-hedge on the position's own venue",
  plainSummary: "Buy the opposite outcome where the position is held.",
  upfrontCostUsd: 2.8,
  matchedMarket: undefined,
};

describe("Event Insurance plan with no live contract", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);

  function renderSheet(plan: DetailedHedgePlan, isWatchOnly: boolean) {
    return render(
      <ProtectSheet
        plans={[plan]}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={isWatchOnly}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
        onExecutePlan={vi.fn()}
      />
    );
  }

  it.each([
    ["connected wallet", false],
    ["watch-only", true],
  ])("offers nothing to confirm and no 5 USD cost (%s)", (_label, isWatchOnly) => {
    renderSheet(noMatchPlan, isWatchOnly);

    expect(screen.getByText(/nothing to sign/i)).toBeTruthy();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();
    expect(screen.queryByText(/Slide to confirm/)).toBeNull();
    expect(screen.queryByText(/Preview confirmation/)).toBeNull();
    expect(screen.queryByText(/\$5\.00/)).toBeNull();
    expect(screen.queryByText("Jupiter $5 minimum")).toBeNull();
    expect(screen.queryByText(/Infinity|NaN/)).toBeNull();
    expect(screen.queryByText("Pre-flight simulation")).toBeNull();
  });

  it("shows the plan's own cost, not Jupiter's minimum, for a hedge on another venue", () => {
    renderSheet(otherVenuePlan, true);

    expect(screen.getByText(/nothing to sign/i)).toBeTruthy();
    expect(screen.getByText("$2.80")).toBeTruthy();
    expect(screen.queryByText(/Preview confirmation/)).toBeNull();
  });

  it.each([
    ["placeholder market", noMatchPlan],
    ["no matched market", otherVenuePlan],
  ])("the hook refuses to build or sign (%s)", async (_label, plan) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => useHedgeExecution());

    await expect(result.current.executePlan(plan)).rejects.toThrow(/No live/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
