import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { ProtectSheet } from "@/components/protect/ProtectSheet";
import type { PhoenixOnboarding } from "@/hooks/useHedgeExecution";
import { analyzePortfolio, type DetailedHedgePlan } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import { middleware } from "@/middleware";

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ publicKey: null, signTransaction: undefined }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

const deltaPlan: DetailedHedgePlan = {
  id: "ctx-delta-sol",
  ruleId: "deltaNeutralizer",
  kind: "phoenix_delta_hedge",
  targetAsset: "SOL",
  severity: "warning",
  venue: "phoenix",
  title: "Short SOL-PERP on Phoenix (50% Delta)",
  plainSummary: "Linear hedge on Phoenix Perps.",
  upfrontCostUsd: 0.0012,
  collateralRequiredUsd: 1.17,
  projectedProtectionUsd: 0.7,
  preventsLiquidation: false,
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

describe("Phoenix onboarding step whose answer was lost", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);
  const built = {
    transactionBase64: "AA==",
    simulation: { ok: true, unitsConsumed: 24_623, error: null, solDebit: 0.027889 },
  };

  function renderSheet(states: Awaited<ReturnType<PhoenixOnboarding["readAccount"]>>[]) {
    const readAccount = vi.fn(async () => states.shift() ?? "no_account");
    const onboarding: PhoenixOnboarding = {
      readAccount,
      prepare: vi.fn(async () => built),
      run: vi.fn(async () => {
        throw new Error("Sent but not confirmed yet.");
      }),
    };
    render(
      <ProtectSheet
        plans={[deltaPlan]}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={false}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
        onExecutePlan={vi.fn()}
        phoenixOnboarding={onboarding}
      />
    );
    return { readAccount };
  }

  it("moves on when the account shows the step landed", async () => {
    const { readAccount } = renderSheet(["no_account", "no_collateral"]);

    const createBtn = await screen.findByRole("button", { name: "Create Phoenix account" });
    await act(async () => fireEvent.click(createBtn));

    expect(await screen.findByRole("button", { name: "Deposit collateral" })).toBeTruthy();
    expect(screen.getByText("Done")).toBeTruthy();
    expect(screen.queryByText("Failed")).toBeNull();
    expect(readAccount).toHaveBeenCalledTimes(2);
  });

  it("stays failed, with the reason, when the account did not change", async () => {
    renderSheet(["no_account", "no_account"]);

    const createBtn = await screen.findByRole("button", { name: "Create Phoenix account" });
    await act(async () => fireEvent.click(createBtn));

    expect(await screen.findByText("Failed")).toBeTruthy();
    expect(screen.getByText(/Sent but not confirmed yet/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Phoenix account" })).toBeTruthy();
  });
});

describe("hedge rate-limit budget", () => {
  it("lets a full onboarding with retries through (about 9 calls per attempt)", async () => {
    const codes: number[] = [];
    for (let i = 0; i < 27; i += 1) {
      const res = await middleware(
        new NextRequest("http://localhost/api/hedge/build", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.77" },
        })
      );
      codes.push(res.status);
    }
    expect(codes.includes(429)).toBe(false);
  });
});
