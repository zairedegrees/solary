import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { SimulateView } from "@/components/simulate/SimulateView";
import { analyzePortfolio, createPresetWorkspace, evaluatePlaybook } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";

describe("Solary UI Modules (Home, Simulate, Protect)", () => {
  it("renders reconciled True Net Worth, allocation bar, and holdings on PortfolioHomeView", () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const config = createPresetWorkspace("wealth");
    const recs = evaluatePlaybook(analytics, config, []);

    render(
      <PortfolioHomeView
        snapshot={snapshot}
        analytics={analytics}
        recommendations={recs}
        enabledKpis={config.enabledKpis}
        onOpenPerpDetail={vi.fn()}
        onOpenPredictionDetail={vi.fn()}
        onOpenProtect={vi.fn()}
        onGoToPlaybook={vi.fn()}
      />
    );

    expect(screen.getByText("True Net Worth")).toBeTruthy();
    expect(screen.getByText("SOL-PERP")).toBeTruthy();
    expect(screen.getByText("BTC-PERP")).toBeTruthy();
    expect(screen.getByText("Fed cuts 25 bps at next FOMC")).toBeTruthy();
    expect(screen.getAllByText("USDC").length).toBeGreaterThanOrEqual(1);
  });

  it("renders interactive YES/NO switches and Resolution Calendar in SimulateView", () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const recs = evaluatePlaybook(analytics, createPresetWorkspace("wealth"), []);

    render(
      <SimulateView
        snapshot={snapshot}
        analytics={analytics}
        recommendations={recs}
        onOpenProtect={vi.fn()}
      />
    );

    expect(screen.getByText("Projected Net Worth")).toBeTruthy();
    expect(screen.getByText("Resolution Calendar")).toBeTruthy();
    const noButtons = screen.getAllByRole("button", { name: "NO" });
    expect(noButtons.length).toBeGreaterThan(0);
    fireEvent.click(noButtons[0]!);
    expect(screen.getByText("Projected Net Worth")).toBeTruthy();
  });

  it("shows Watch-Only guard and transitions to shareable Protected Receipt Card on demo preview", async () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const recs = evaluatePlaybook(analytics, createPresetWorkspace("wealth"), []);

    render(
      <ProtectSheet
        plans={recs}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={true}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
      />
    );

    expect(screen.getByText("Connect Solflare or Phantom to execute")).toBeTruthy();
    const demoBtn = screen.getByText(/Preview confirmation & Receipt Card/i);
    fireEvent.click(demoBtn);

    expect(await screen.findByText("Share on X")).toBeTruthy();
  });
});
