import { NextRequest, NextResponse } from "next/server";

import { fetchLiveIntelFeed } from "@/services/intel/feed";

export const dynamic = "force-dynamic";

const ASSET_REGEX = /^[A-Z0-9]{2,12}$/;

/**
 * GET /api/intel?assets=SOL,BTC,ETH
 *
 * Returns a portfolio-aware live intelligence feed combining:
 * - Phoenix vs Jupiter Perps live carry spreads,
 * - Jupiter Prediction crypto catalysts & implied odds,
 * - Public Solana / Crypto RSS headlines tagged by asset.
 */
export async function GET(request: NextRequest) {
  try {
    const rawAssets = request.nextUrl.searchParams.get("assets") ?? "";
    const assets = rawAssets
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s) => ASSET_REGEX.test(s))
      .slice(0, 10);

    const feed = await fetchLiveIntelFeed(assets);

    return NextResponse.json(feed, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    });
  } catch (error: unknown) {
    console.error("[Solary /api/intel] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load live intel feed." },
      { status: 500 }
    );
  }
}
