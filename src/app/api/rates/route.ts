import { NextResponse } from "next/server";

import { fetchAllVenueRates } from "@/services/solana/aggregator";

export const dynamic = "force-dynamic";

/**
 * GET /api/rates
 *
 * Returns live hourly carry rates across Jupiter Perps (borrow fees) and
 * Phoenix Perps (signed funding rates) for SOL, BTC, and ETH.
 */
export async function GET() {
  try {
    const result = await fetchAllVenueRates();
    return NextResponse.json(
      {
        timestampIso: new Date().toISOString(),
        ...result,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
        },
      }
    );
  } catch (error: unknown) {
    console.error("[Solary /api/rates] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch carry rates." },
      { status: 500 }
    );
  }
}
