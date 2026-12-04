import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProtectSheet } from "@/components/protect/ProtectSheet";
import type { PhoenixOnboarding } from "@/hooks/useHedgeExecution";
import { analyzePortfolio, type DetailedHedgePlan } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import { useWorkspaceStore } from "@/stores/workspaceStore";

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: null, signTransaction: undefined }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

afterEach(() => {
  useWorkspaceStore.setState({ locale: "en" });
});

const base = {
  severity: "warning" as const,
  upfrontCostUsd: 0,
  collateralRequiredUsd: 0,
  projectedProtectionUsd: 0,
  preventsLiquidation: false,
};

// Plans the playbook produces as guidance: nothing in the app can sign them.
const topUpPlan: DetailedHedgePlan = {
  ...base,
  id: "liq-guard-jup-sol",
  ruleId: "liquidationGuard",
  kind: "margin_topup",
  targetAsset: "SOL",
  venue: "jupiter",
  title: "Add $1,600 margin to SOL-PERP",
  plainSummary: "Top up collateral to restore a 25% liquidation buffer.",
  upfrontCostUsd: 1600,
  preventsLiquidation: true,
};

const takeProfitPlan: DetailedHedgePlan = {
  ...base,
  id: "take-profit-1",
  ruleId: "resolutionCountdownGuard",
  kind: "prediction_take_profit",
  venue: "jupiter-prediction",
  title: "Sell 50% of the position",
  plainSummary: "Lock in part of the gain before resolution.",
};

const deltaPlan: DetailedHedgePlan = {
  ...base,
  id: "ctx-delta-sol",
  ruleId: "deltaNeutralizer",
  kind: "phoenix_delta_hedge",
  targetAsset: "SOL",
  venue: "phoenix",
  title: "Short SOL-PERP on Phoenix (50% Delta)",
  plainSummary: "Linear hedge on Phoenix Perps.",
  collateralRequiredUsd: 1.17,
  linearOrder: {
    market: "SOL-PERP",
    side: "SHORT",
    sizeUsd: 3.5,
    leverage: 3,
    collateralRequiredUsd: 1.17,
    deltaBeforeUsd: 7,
    deltaAfterUsd: 3.5,
  },
};

describe("Protect sheet for plans that are guidance only", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);

  function renderSheet(
    plan: DetailedHedgePlan,
    isWatchOnly: boolean,
    phoenixOnboarding?: PhoenixOnboarding
  ) {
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
        phoenixOnboarding={phoenixOnboarding}
      />
    );
  }

  it.each([
    ["margin top-up, connected wallet", topUpPlan, false],
    ["margin top-up, watch-only", topUpPlan, true],
    ["take profit, connected wallet", takeProfitPlan, false],
    ["take profit, watch-only", takeProfitPlan, true],
  ])("offers nothing to sign or preview (%s)", (_label, plan, isWatchOnly) => {
    renderSheet(plan, isWatchOnly);

    expect(screen.getByText(/Guidance only/)).toBeTruthy();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();
    expect(screen.queryByLabelText("Slide to confirm in Wallet")).toBeNull();
    expect(screen.queryByText(/Preview confirmation/)).toBeNull();
    expect(screen.queryByText("Pre-flight simulation")).toBeNull();
  });

  it("says so in French", () => {
    useWorkspaceStore.setState({ locale: "fr" });
    renderSheet(topUpPlan, false);
    expect(screen.getByText(/Conseil uniquement/)).toBeTruthy();
  });

  it("blocks the hedge and offers a retry when the Phoenix account cannot be read", async () => {
    const readAccount = vi
      .fn<PhoenixOnboarding["readAccount"]>()
      .mockRejectedValueOnce(new Error("Could not read the Phoenix account (HTTP 503)."))
      .mockResolvedValueOnce("ready");
    renderSheet(deltaPlan, false, { readAccount, prepare: vi.fn(), run: vi.fn() });

    expect(await screen.findByText(/HTTP 503/)).toBeTruthy();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry" })));

    expect(await screen.findByText("Confirm & Sign in Wallet")).toBeTruthy();
    expect(screen.queryByText(/HTTP 503/)).toBeNull();
    expect(readAccount).toHaveBeenCalledTimes(2);
  });
});
