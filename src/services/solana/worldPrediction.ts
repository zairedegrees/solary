import { PublicKey } from "@solana/web3.js";

import { KNOWN_MINTS, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/services/solana/constants";
import { getOrbitFlareConnection } from "@/services/solana/rpc";
import type { PredictionPosition } from "@/types/portfolio";

const WORLD_PUBLIC_MARKETS_ENDPOINTS = [
  "https://world.xyz/api/v1/markets",
  "https://api.world.xyz/v1/markets",
];

interface WorldMarketMeta {
  id: string;
  question: string;
  category?: string;
  yesMint?: string;
  noMint?: string;
  yesPrice?: number;
  noPrice?: number;
  resolutionDateIso?: string | null;
}

/**
 * Attempts to read World.xyz public market metadata if accessible, returning an empty map
 * gracefully when gated (circuit-breaker so World.xyz never blocks portfolio aggregation).
 */
async function fetchWorldMarketRegistry(): Promise<
  Map<string, { meta: WorldMarketMeta; isYes: boolean }>
> {
  const byMint = new Map<string, { meta: WorldMarketMeta; isYes: boolean }>();

  for (const endpoint of WORLD_PUBLIC_MARKETS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(3_000) });
      if (!res.ok) continue;
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) continue;

      const json = (await res.json()) as { data?: WorldMarketMeta[]; markets?: WorldMarketMeta[] };
      const list = json.data ?? json.markets ?? [];
      for (const item of list) {
        if (item.yesMint) byMint.set(item.yesMint, { meta: item, isYes: true });
        if (item.noMint) byMint.set(item.noMint, { meta: item, isYes: false });
      }
      if (byMint.size > 0) break;
    } catch {
      // Circuit-breaker: gracefully skip unreachable optional endpoint
    }
  }

  return byMint;
}

/**
 * Scans a Solana wallet's SPL & Token-2022 balances for self-custodial World.xyz YES/NO
 * outcome tokens via OrbitFlare RPC.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @returns Normalized World.xyz prediction positions found in the wallet.
 */
export async function fetchWorldPredictionPositions(
  walletAddress: string
): Promise<PredictionPosition[]> {
  const registry = await fetchWorldMarketRegistry();
  if (registry.size === 0) {
    return [];
  }

  const conn = getOrbitFlareConnection();
  const owner = new PublicKey(walletAddress);
  const [spl, tok22] = await Promise.all([
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, "confirmed"),
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }, "confirmed"),
  ]);

  const positions: PredictionPosition[] = [];
  for (const acc of [...spl.value, ...tok22.value]) {
    const info = (
      acc.account.data as {
        parsed?: { info?: { mint: string; tokenAmount: { uiAmount: number } } };
      }
    ).parsed?.info;
    if (!info || KNOWN_MINTS[info.mint] || info.tokenAmount.uiAmount <= 0) continue;

    const match = registry.get(info.mint);
    if (!match) continue;

    const markPrice = match.isYes ? (match.meta.yesPrice ?? 0.5) : (match.meta.noPrice ?? 0.5);
    positions.push({
      id: `world-${info.mint}`,
      walletAddress,
      venue: "world",
      marketId: match.meta.id,
      question: match.meta.question,
      category: match.meta.category ?? "other",
      outcome: match.isYes ? "YES" : "NO",
      shares: info.tokenAmount.uiAmount,
      avgEntryPrice: markPrice,
      markPrice,
      resolutionDateIso: match.meta.resolutionDateIso ?? null,
      status: "open",
    });
  }

  return positions;
}
