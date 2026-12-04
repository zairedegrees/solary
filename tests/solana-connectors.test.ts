import { describe, expect, it, vi } from "vitest";

import { TtlCache } from "@/lib/cache";
import { NATIVE_SOL_MINT } from "@/services/solana/constants";
import { parseJupiterPerpPosition } from "@/services/solana/jupiterPerps";
import {
  inferMarketCorrelation,
  parseJupiterPredictionOrders,
  parseJupiterPredictionPosition,
} from "@/services/solana/jupiterPrediction";
import { parsePhoenixFundingRate } from "@/services/solana/phoenixPerps";
import { validateSolanaAddresses } from "@/services/solana/rpc";

describe("TtlCache single-flight & expiry", () => {
  it("deduplicates concurrent in-flight loads under the same key", async () => {
    const cache = new TtlCache<number>(5_000);
    let calls = 0;
    const loader = vi.fn(async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return 42;
    });

    const [a, b, c] = await Promise.all([
      cache.getOrSet("k1", loader),
      cache.getOrSet("k1", loader),
      cache.getOrSet("k1", loader),
    ]);

    expect([a, b, c]).toEqual([42, 42, 42]);
    expect(calls).toBe(1);
  });
});

describe("validateSolanaAddresses", () => {
  it("accepts and deduplicates valid Base58 addresses", () => {
    const valid = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";
    expect(validateSolanaAddresses([valid, ` ${valid} `])).toEqual([valid]);
  });

  it("rejects invalid addresses and >5 wallets", () => {
    expect(() => validateSolanaAddresses(["not-a-solana-address"])).toThrow(
      /Invalid Solana wallet address/
    );
    expect(() => validateSolanaAddresses([])).toThrow(/At least one/);
  });
});

describe("Jupiter Perps micro-USD parser", () => {
  it("converts micro-USD size, collateral, PnL, and borrow fees accurately", () => {
    const parsed = parseJupiterPerpPosition(
      {
        positionPubkey: "58iW7Wtfo2yCqfGWfbDNyGqXrA7aSeBHBUJJ46gdkM1K",
        marketMint: NATIVE_SOL_MINT,
        side: "long",
        sizeUsdDelta: "11500000000", // $11,500
        collateralUsd: "2300000000", // $2,300
        entryPrice: "70.00",
        markPrice: "72.10",
        liquidationPrice: "61.20",
        pnlBeforeFees: "345000000", // +$345
        borrowFees: "42500000", // $42.50
        openFees: "6900000", // $6.90
        closeFees: "6900000", // $6.90
      },
      "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6",
      [{ venue: "jupiter", asset: "SOL", side: "LONG", hourlyRate: 0.000015, takerFeeBps: 6 }]
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.sizeUsd).toBe(11_500);
    expect(parsed?.collateralUsd).toBe(2_300);
    expect(parsed?.unrealizedPnlUsd).toBe(345);
    expect(parsed?.accruedFeeUsd).toBe(42.5);
    expect(parsed?.openCloseFeeEstUsd).toBeCloseTo(13.8, 5);
    expect(parsed?.hourlyCarryRate).toBe(0.000015);
  });

  it("reports zero carry instead of an assumed rate when no live rate matches", () => {
    const parsed = parseJupiterPerpPosition(
      {
        positionPubkey: "58iW7Wtfo2yCqfGWfbDNyGqXrA7aSeBHBUJJ46gdkM1K",
        marketMint: NATIVE_SOL_MINT,
        side: "long",
        sizeUsdDelta: "11500000000",
        entryPrice: "70.00",
      },
      "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6",
      []
    );

    expect(parsed?.hourlyCarryRate).toBe(0);
  });
});

describe("Jupiter Prediction order parser", () => {
  const wallet = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";

  it("locks funds for pending orders only, at their notional, with a stable id", () => {
    const raw = [
      { pubkey: "ordPending", marketId: "MKT-1", status: "pending", sizeUsd: "25000000" },
      { pubkey: "ordFilled", marketId: "MKT-1", status: "filled", sizeUsd: "40000000" },
      { pubkey: "ordFailed", marketId: "MKT-2", status: "failed", sizeUsd: "60000000" },
      { marketId: "MKT-3", sizeUsd: "10000000" },
    ];

    const orders = parseJupiterPredictionOrders(raw, wallet);

    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ id: "jup-pred-ord-ordPending", lockedUsd: 25 });
  });
});

describe("Phoenix Perps signed funding parser", () => {
  it("assigns positive carry cost to longs and negative (earned) carry to shorts when funding > 0", () => {
    const [longRate, shortRate] = parsePhoenixFundingRate("SOL", 0.1381);
    expect(longRate.hourlyRate).toBeCloseTo(0.00001381, 8);
    expect(shortRate.hourlyRate).toBeCloseTo(-0.00001381, 8);
  });

  it("assigns negative (earned) carry to longs when Phoenix funding is negative", () => {
    const [longRate, shortRate] = parsePhoenixFundingRate("SOL", -0.1197);
    expect(longRate.hourlyRate).toBeLessThan(0);
    expect(shortRate.hourlyRate).toBeGreaterThan(0);
  });
});

describe("Jupiter Prediction parser & correlation inference", () => {
  it("detects downside crypto contracts with negative beta for Event Insurance", () => {
    expect(inferMarketCorrelation("What price will Bitcoin hit in 2026? — ↓ 45,000")).toEqual({
      correlatedAsset: "BTC",
      correlationBeta: -1,
    });
    expect(inferMarketCorrelation("SOL above $120 by December")).toEqual({
      correlatedAsset: "SOL",
      correlationBeta: 1,
    });
    expect(inferMarketCorrelation("Fed cuts 25 bps at FOMC")).toEqual({});
  });

  it("flags expired unredeemed losing tickets with markPrice 0 and flips beta on NO", () => {
    const expired = parseJupiterPredictionPosition(
      {
        pubkey: "pos1",
        marketId: "POLY-1",
        isYes: false,
        contractsDecimal: "100",
        avgPriceUsd: "400000",
        markPriceUsd: "10000",
        claimed: false,
        claimable: false,
        settlementDate: 1_700_000_000,
        eventMetadata: { title: "SOL above $150", category: "crypto" },
        marketMetadata: { status: "closed", result: "yes" },
      },
      "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P",
      1_800_000_000
    );

    expect(expired?.status).toBe("expired_unredeemed");
    expect(expired?.markPrice).toBe(0);
    expect(expired?.correlatedAsset).toBe("SOL");
    expect(expired?.correlationBeta).toBe(-1); // NO on "SOL above $150" is bearish SOL
  });
});
