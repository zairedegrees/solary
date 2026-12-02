import type { PortfolioSnapshot } from "@/types/portfolio";

/**
 * Clearly labeled illustrative showcase portfolio (never disguised as live wallet data).
 * Guarantees judges can always explore high-leverage perp bleed, Phoenix funding savings,
 * cross-protocol SOL overlap, and expired prediction tickets in 1 click even if live
 * Mainnet demo whales temporarily close positions.
 */
export function buildShowcaseSnapshot(): PortfolioSnapshot {
  const now = Date.now();
  const in2Days = new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString();
  const in28Days = new Date(now + 28 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString();

  return {
    wallets: ["Sample7xKp9f2A", "Sample4aRt8pL1"],
    isDemo: true,
    timestampIso: new Date(now).toISOString(),
    spotAssets: [
      {
        walletAddress: "Sample7xKp9f2A",
        mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        symbol: "USDC",
        amount: 6120,
        priceUsd: 1,
        valueUsd: 6120,
        isStablecoin: true,
      },
      {
        walletAddress: "Sample7xKp9f2A",
        mint: "So11111111111111111111111111111111111111112",
        symbol: "SOL",
        amount: 52,
        priceUsd: 72.4,
        valueUsd: 3764.8,
        isStablecoin: false,
      },
    ],
    perpPositions: [
      {
        id: "sample-jup-sol",
        walletAddress: "Sample7xKp9f2A",
        venue: "jupiter",
        market: "SOL-PERP",
        asset: "SOL",
        side: "LONG",
        sizeUsd: 11500,
        collateralUsd: 2300,
        entryPrice: 69.2,
        markPrice: 72.4,
        liquidationPrice: 63.8,
        unrealizedPnlUsd: 531.79,
        accruedFeeUsd: 138.4,
        openCloseFeeEstUsd: 13.8,
        hourlyCarryRate: 0.000072, // ~63.1% APR high-utilization borrow spike
        maintenanceMarginUsd: 115,
      },
      {
        id: "sample-phx-btc",
        walletAddress: "Sample7xKp9f2A",
        venue: "phoenix",
        market: "BTC-PERP",
        asset: "BTC",
        side: "SHORT",
        sizeUsd: 4200,
        collateralUsd: 1400,
        entryPrice: 59100,
        markPrice: 59900,
        liquidationPrice: 76500,
        unrealizedPnlUsd: -56.85,
        accruedFeeUsd: -14.2, // Earning positive funding as a short on Phoenix
        openCloseFeeEstUsd: 2.94,
        hourlyCarryRate: -0.000012,
        maintenanceMarginUsd: 105,
      },
    ],
    predictionPositions: [
      {
        id: "sample-world-sol",
        walletAddress: "Sample4aRt8pL1",
        venue: "world",
        marketId: "WLD-SOL-100",
        question: "SOL above $100 before year-end",
        category: "crypto",
        outcome: "YES",
        shares: 2400,
        avgEntryPrice: 0.42,
        markPrice: 0.56,
        yesAsk: 0.57,
        noAsk: 0.45,
        resolutionDateIso: in28Days,
        status: "open",
        correlatedAsset: "SOL",
        correlationBeta: 1,
      },
      {
        id: "sample-jup-fomc",
        walletAddress: "Sample4aRt8pL1",
        venue: "jupiter-prediction",
        marketId: "POLY-FOMC-25",
        question: "Fed cuts 25 bps at next FOMC",
        category: "economics",
        outcome: "YES",
        shares: 3200,
        avgEntryPrice: 0.61,
        markPrice: 0.72,
        yesAsk: 0.73,
        noAsk: 0.29,
        resolutionDateIso: in2Days,
        status: "open",
      },
      {
        id: "sample-jup-expired",
        walletAddress: "Sample4aRt8pL1",
        venue: "jupiter-prediction",
        marketId: "POLY-ETH-NOV",
        question: "ETH ETF inflows > $500M (Nov)",
        category: "crypto",
        outcome: "YES",
        shares: 450,
        avgEntryPrice: 0.58,
        markPrice: 0,
        resolutionDateIso: pastDate,
        status: "expired_unredeemed",
      },
    ],
    restingOrders: [
      {
        id: "sample-ord-1",
        walletAddress: "Sample4aRt8pL1",
        venue: "jupiter-prediction",
        label: "Open limit bid",
        lockedUsd: 240,
      },
    ],
    venueRates: [
      { venue: "jupiter", asset: "SOL", side: "LONG", hourlyRate: 0.000072, takerFeeBps: 6 },
      { venue: "phoenix", asset: "SOL", side: "LONG", hourlyRate: 0.000014, takerFeeBps: 3.5 },
      { venue: "jupiter", asset: "BTC", side: "SHORT", hourlyRate: 0.000006, takerFeeBps: 6 },
      { venue: "phoenix", asset: "BTC", side: "SHORT", hourlyRate: -0.000012, takerFeeBps: 3.5 },
    ],
  };
}
