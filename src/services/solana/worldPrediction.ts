import { getServerEnv } from "@/lib/env";
import { inferMarketCorrelation } from "@/services/solana/jupiterPrediction";
import type { PredictionPosition } from "@/types/portfolio";

const WORLD_POSITIONS_URL = "https://api.world.xyz/api/v1/positions";
const BASE_UNITS = 1_000_000;

interface RawWorldPosition {
  marketTicker: string;
  marketTitle: string;
  outcome: string;
  outcomeMint: string;
  size: string;
  avgEntryPrice: string;
  markPrice?: string | null;
}

/**
 * Fetches a wallet's open World.xyz positions from the documented Metadata API
 * (`GET /api/v1/positions`). Returns an empty list without a network call when
 * `WORLD_API_KEY` is not configured.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @returns Normalized World.xyz prediction positions.
 */
export async function fetchWorldPredictionPositions(
  walletAddress: string
): Promise<PredictionPosition[]> {
  const { WORLD_API_KEY } = getServerEnv();
  if (!WORLD_API_KEY) return [];

  const res = await fetch(`${WORLD_POSITIONS_URL}?wallet=${encodeURIComponent(walletAddress)}`, {
    headers: { "x-api-key": WORLD_API_KEY },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`World positions failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { positions?: RawWorldPosition[] };
  const positions: PredictionPosition[] = [];
  for (const p of json.positions ?? []) {
    const shares = Number(p.size) / BASE_UNITS;
    const avgEntryPrice = Number(p.avgEntryPrice);
    if (!(shares > 0) || !Number.isFinite(avgEntryPrice)) continue;

    // An unquoted market omits markPrice: carry it at cost rather than invent a mark.
    const mark = Number(p.markPrice ?? NaN);
    const outcome = p.outcome.toLowerCase() === "no" ? "NO" : "YES";
    const question = p.marketTitle || p.marketTicker;
    const { correlatedAsset, correlationBeta: beta } = inferMarketCorrelation(question);
    positions.push({
      id: `world-${walletAddress}-${p.outcomeMint}`,
      walletAddress,
      venue: "world",
      marketId: p.marketTicker,
      question,
      category: "other",
      outcome,
      shares,
      avgEntryPrice,
      markPrice: Number.isFinite(mark) ? mark : avgEntryPrice,
      resolutionDateIso: null,
      status: "open",
      correlatedAsset,
      correlationBeta: beta !== undefined && outcome === "NO" ? (-beta as -1 | 0 | 1) : beta,
    });
  }

  return positions;
}
