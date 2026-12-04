import { NextRequest, NextResponse } from "next/server";

import { getServerEnvStatus } from "@/lib/env";
import { fetchAggregatedPortfolio } from "@/services/solana/aggregator";
import { LIVE_DEMO_PRESETS } from "@/services/solana/constants";

export const dynamic = "force-dynamic";

const LIVE_DATA_OFF =
  "Live data is off: set ORBITFLARE_RPC_URL and JUPITER_API_KEY in .env.local, or open the Showcase portfolio from the wallet menu to explore sample data.";

/**
 * GET /api/portfolio?wallets=addr1,addr2  OR  GET /api/portfolio?preset=hybrid|perp|prediction
 *
 * Aggregates live Solana Mainnet Spot, Jupiter Perps, Phoenix Perps, Jupiter Prediction,
 * and World.xyz positions server-side using OrbitFlare RPC + Jupiter API.
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const presetParam = searchParams.get("preset");
    const walletsParam = searchParams.get("wallets");

    let rawWallets: string[] = [];
    let isDemo = false;

    if (presetParam) {
      const preset = LIVE_DEMO_PRESETS.find((p) => p.id === presetParam);
      if (!preset) {
        return NextResponse.json(
          { error: `Unknown preset "${presetParam}". Valid options: hybrid, perp, prediction.` },
          { status: 400 }
        );
      }
      rawWallets = preset.wallets;
      isDemo = true;
    } else if (walletsParam) {
      rawWallets = walletsParam
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean);
    } else {
      return NextResponse.json(
        { error: 'Missing required query parameter: provide either "wallets" or "preset".' },
        { status: 400 }
      );
    }

    const env = getServerEnvStatus();
    if (!env.hasOrbitFlareRpc || !env.hasJupiterApiKey) {
      return NextResponse.json({ error: LIVE_DATA_OFF }, { status: 503 });
    }

    const data = await fetchAggregatedPortfolio(rawWallets, isDemo);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": isDemo
          ? "public, s-maxage=15, stale-while-revalidate=30"
          : "private, max-age=10, stale-while-revalidate=20",
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to aggregate portfolio.";
    const isClientError =
      message.includes("Invalid Solana wallet address") ||
      message.includes("At least one") ||
      message.includes("At most 5");

    if (!isClientError) {
      console.error("[Solary /api/portfolio] error:", error);
    }

    return NextResponse.json({ error: message }, { status: isClientError ? 400 : 500 });
  }
}
