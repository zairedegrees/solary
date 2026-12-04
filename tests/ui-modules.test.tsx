import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { IntelFeedView } from "@/components/intel/IntelFeedView";
import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { SimulateView } from "@/components/simulate/SimulateView";
import { analyzePortfolio, createPresetWorkspace, evaluatePlaybook } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import type { IntelFeedResponse } from "@/types/intel";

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

    // Verify The Solar Horizon proprietary risk instrument & Braun overlay toggle
    expect(screen.getByRole("img", { name: /Solar Horizon/i })).toBeTruthy();
    const overlaySwitch = screen.getByRole("switch", { name: /Overlay hedge/i });
    fireEvent.click(overlaySwitch);
    expect(screen.getByRole("switch", { name: /Protected ON/i })).toBeTruthy();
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

  it("shows the Watch-Only guard, then a demo preview that claims no simulation and offers no share", async () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const recs = evaluatePlaybook(analytics, createPresetWorkspace("wealth"), []);

    render(
      <ProtectSheet
        plans={recs}
        initialIndex={recs.findIndex((r) => r.kind === "phoenix_delta_hedge")}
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

    expect(await screen.findByText("Demo preview: nothing built or signed")).toBeTruthy();
    expect(screen.queryByText("Share on X")).toBeNull();
    expect(screen.queryByText(/OrbitFlare/)).toBeNull();
  });

  it("renders 24h VaR KPI, sleek Home Intel preview, FR copy, and filterable IntelFeedView", () => {
    const snapshot = buildShowcaseSnapshot();
    const analytics = analyzePortfolio(snapshot);
    const config = createPresetWorkspace("wealth");
    const recs = evaluatePlaybook(analytics, config, []);
    const onGoToIntel = vi.fn();

    const sampleFeed: IntelFeedResponse = {
      timestampIso: "2026-12-02T20:00:00.000Z",
      sourcesActive: ["Phoenix & Jupiter Perps", "CoinDesk"],
      warnings: [],
      items: [
        {
          id: "f-sol",
          category: "funding",
          source: "Phoenix × Jupiter Rates",
          title: "SOL-PERP Long: Phoenix is 18.2% APR cheaper than Jupiter",
          summary: "Live carry spread alert.",
          publishedAtIso: "2026-12-02T19:55:00.000Z",
          assets: ["SOL"],
          metricBadge: "Save 18.2% APR",
          impact: "alert",
          matchesPortfolio: true,
        },
        {
          id: "n-eth",
          category: "news",
          source: "CoinDesk",
          title: "Ethereum Layer 2 activity climbs",
          summary: "Unrelated asset news item.",
          publishedAtIso: "2026-12-02T19:30:00.000Z",
          url: "https://www.coindesk.com/example",
          assets: ["ETH"],
          impact: "neutral",
          matchesPortfolio: false,
        },
      ],
    };

    const { unmount } = render(
      <PortfolioHomeView
        snapshot={snapshot}
        analytics={analytics}
        recommendations={recs}
        enabledKpis={config.enabledKpis}
        intelItems={sampleFeed.items}
        locale="fr"
        onOpenPerpDetail={vi.fn()}
        onOpenPredictionDetail={vi.fn()}
        onOpenProtect={vi.fn()}
        onGoToPlaybook={vi.fn()}
        onGoToIntel={onGoToIntel}
      />
    );

    expect(screen.getByText("Patrimoine Net Total")).toBeTruthy();
    expect(screen.getByText("VaR 24h (95%)")).toBeTruthy();
    fireEvent.click(screen.getByText("Voir tout"));
    expect(onGoToIntel).toHaveBeenCalledTimes(1);
    unmount();

    render(
      <IntelFeedView
        feed={sampleFeed}
        isLoading={false}
        isFetching={false}
        error={null}
        heldAssets={["SOL", "BTC"]}
        locale="en"
        onRefresh={vi.fn()}
      />
    );

    expect(screen.getByText("Live Market Intel")).toBeTruthy();
    expect(screen.getByText(/Phoenix is 18.2% APR cheaper/)).toBeTruthy();
    expect(screen.getByText(/Ethereum Layer 2 activity climbs/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /For my holdings/i }));
    expect(screen.getByText(/Phoenix is 18.2% APR cheaper/)).toBeTruthy();
    expect(screen.queryByText(/Ethereum Layer 2 activity climbs/)).toBeNull();
  });
});
