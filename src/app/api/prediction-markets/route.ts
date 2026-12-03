import { NextRequest, NextResponse } from "next/server";

import { fetchPredictionCatalog } from "@/services/solana/jupiterPrediction";

export const dynamic = "force-dynamic";

/**
 * GET /api/prediction-markets?category=crypto&query=SOL&limit=20&events=20
 *
 * Returns liquid open prediction markets from Jupiter Prediction API (Polymarket/Kalshi/Forecast)
 * enriched with live spread (vig) and directional crypto correlation for Event Insurance matching.
 * `limit` caps the markets returned (by volume); `events` sets the upstream event window
 * (defaults to `limit`, max 40).
 */
export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const category = params.get("category") ?? "crypto";
    const query = params.get("query") ?? "";
    const rawLimit = Number(params.get("limit") ?? 20);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : 20;
    const rawEvents = Number(params.get("events") ?? limit);
    const events = Number.isFinite(rawEvents) && rawEvents > 0 ? Math.min(rawEvents, 40) : 20;

    const markets = (await fetchPredictionCatalog({ category, query, limit: events })).slice(
      0,
      limit
    );

    return NextResponse.json(
      {
        timestampIso: new Date().toISOString(),
        count: markets.length,
        markets,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error: unknown) {
    console.error("[Solary /api/prediction-markets] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load prediction catalog." },
      { status: 500 }
    );
  }
}
