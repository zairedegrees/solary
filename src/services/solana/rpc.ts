import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

import { TtlCache } from "@/lib/cache";
import { getServerEnv } from "@/lib/env";
import {
  JITOSOL_MINT,
  KNOWN_MINTS,
  MSOL_MINT,
  NATIVE_SOL_MINT,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@/services/solana/constants";
import type { SpotAsset } from "@/types/portfolio";

const JUPITER_PRICE_V3_URL = "https://api.jup.ag/price/v3";
const MAX_MINTS_PER_PRICE_CALL = 50;
const MIN_VISIBLE_SPOT_USD = 0.05;
const SOL_LST_MINTS = new Set([JITOSOL_MINT, MSOL_MINT]);

const priceCache = new TtlCache<Record<string, number>>(20_000);

let cachedConnection: Connection | null = null;
let cachedRpcUrl: string | null = null;

/**
 * Validates and deduplicates raw Solana Base58 wallet addresses.
 *
 * @param rawAddresses - Array of candidate wallet address strings.
 * @returns Deduplicated canonical Base58 addresses.
 * @throws {Error} When no valid address is provided or an address fails PublicKey validation.
 */
export function validateSolanaAddresses(rawAddresses: string[]): string[] {
  const cleaned = rawAddresses.map((a) => a.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    throw new Error("At least one Solana wallet address is required.");
  }
  if (cleaned.length > 5) {
    throw new Error("At most 5 wallets can be aggregated per request.");
  }

  // POURQUOI: Utilisation d'un Set pour dédupliquer en O(1) après normalisation Base58.
  const unique = new Set<string>();
  for (const candidate of cleaned) {
    try {
      const pubkey = new PublicKey(candidate);
      unique.add(pubkey.toBase58());
    } catch {
      throw new Error(`Invalid Solana wallet address: ${candidate}`);
    }
  }
  return [...unique];
}

/**
 * Returns a shared server-side OrbitFlare Mainnet RPC Connection instance.
 *
 * @returns Configured Solana web3.js Connection pointing to OrbitFlare.
 */
export function getOrbitFlareConnection(): Connection {
  const { ORBITFLARE_RPC_URL } = getServerEnv();
  if (!cachedConnection || cachedRpcUrl !== ORBITFLARE_RPC_URL) {
    cachedConnection = new Connection(ORBITFLARE_RPC_URL, {
      commitment: "confirmed",
      confirmTransactionInitialTimeout: 30_000,
    });
    cachedRpcUrl = ORBITFLARE_RPC_URL;
  }
  return cachedConnection;
}

/**
 * Fetches live USD token prices from Jupiter Price API v3 with 20s caching.
 *
 * SOL is added to the batch when a liquid-staking token is priced, for its underlying price.
 *
 * @param mints - List of SPL token mint addresses.
 * @returns Map of mint address to USD price.
 */
export async function fetchTokenPricesUsd(mints: string[]): Promise<Record<string, number>> {
  const withSol = mints.some((m) => SOL_LST_MINTS.has(m)) ? [...mints, NATIVE_SOL_MINT] : mints;
  const uniqueMints = [...new Set(withSol.filter(Boolean))].sort();
  if (uniqueMints.length === 0) {
    return {};
  }

  const cacheKey = uniqueMints.join(",");
  return priceCache.getOrSet(cacheKey, async () => {
    const { JUPITER_API_KEY } = getServerEnv();
    const prices: Record<string, number> = {};

    for (let i = 0; i < uniqueMints.length; i += MAX_MINTS_PER_PRICE_CALL) {
      const chunk = uniqueMints.slice(i, i + MAX_MINTS_PER_PRICE_CALL);
      const url = `${JUPITER_PRICE_V3_URL}?ids=${encodeURIComponent(chunk.join(","))}`;
      const response = await fetch(url, {
        headers: { "x-api-key": JUPITER_API_KEY },
        signal: AbortSignal.timeout(8_000),
      });

      if (!response.ok) {
        throw new Error(`Jupiter Price API failed with HTTP ${response.status}`);
      }

      const payload = (await response.json()) as Record<string, { usdPrice?: number | string }>;
      for (const mint of chunk) {
        const raw = payload[mint]?.usdPrice;
        const parsed = typeof raw === "number" ? raw : Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          prices[mint] = parsed;
        }
      }
    }

    return prices;
  });
}

interface ParsedTokenAccountInfo {
  mint: string;
  tokenAmount: {
    uiAmount: number | null;
    uiAmountString?: string;
    decimals: number;
  };
}

/**
 * Fetches native SOL plus SPL and Token-2022 spot balances for a wallet via OrbitFlare RPC.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @returns Map of mint address to UI amount.
 */
export async function fetchWalletBalances(walletAddress: string): Promise<Map<string, number>> {
  const conn = getOrbitFlareConnection();
  const owner = new PublicKey(walletAddress);

  const [lamports, splAccounts, token2022Accounts] = await Promise.all([
    conn.getBalance(owner, "confirmed"),
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, "confirmed"),
    conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }, "confirmed"),
  ]);

  const rawBalances = new Map<string, number>();
  const solAmount = lamports / LAMPORTS_PER_SOL;
  if (solAmount > 0) {
    rawBalances.set(NATIVE_SOL_MINT, solAmount);
  }

  const allAccounts = [...splAccounts.value, ...token2022Accounts.value];
  for (const item of allAccounts) {
    const parsed = item.account.data as { parsed?: { info?: ParsedTokenAccountInfo } };
    const info = parsed.parsed?.info;
    if (!info) continue;

    const amount = info.tokenAmount.uiAmount ?? Number(info.tokenAmount.uiAmountString ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    rawBalances.set(info.mint, (rawBalances.get(info.mint) ?? 0) + amount);
  }

  return rawBalances;
}

/**
 * Turns wallet balances into spot assets valued with a Jupiter price map shared by the snapshot.
 * Without prices (`null`), stablecoins stay at $1, other known assets are listed as unpriced
 * and unknown mints stay hidden.
 *
 * @param walletAddress - Owner wallet Base58 address.
 * @param balances - Map of mint address to UI amount.
 * @param prices - Map of mint address to USD price, or `null` when the price API failed.
 * @returns Array of spot assets above dust threshold, plus unpriced known ones.
 */
export function priceSpotAssets(
  walletAddress: string,
  balances: Map<string, number>,
  prices: Record<string, number> | null
): SpotAsset[] {
  const assets: SpotAsset[] = [];
  for (const [mint, amount] of balances.entries()) {
    const known = KNOWN_MINTS[mint];
    const isUnpriced = prices === null && known !== undefined && !known.isStablecoin;
    const priceUsd = prices?.[mint] ?? (known?.isStablecoin ? 1 : 0);
    const valueUsd = amount * priceUsd;
    if (valueUsd < MIN_VISIBLE_SPOT_USD && !isUnpriced) continue;
    const underlyingPriceUsd = SOL_LST_MINTS.has(mint) ? prices?.[NATIVE_SOL_MINT] : undefined;

    assets.push({
      walletAddress,
      mint,
      symbol: known?.symbol ?? `${mint.slice(0, 4)}…${mint.slice(-3)}`,
      amount,
      priceUsd,
      valueUsd,
      isStablecoin: known?.isStablecoin ?? false,
      ...(isUnpriced && { isUnpriced }),
      ...(underlyingPriceUsd !== undefined && { underlyingPriceUsd }),
    });
  }

  return assets.sort((a, b) => b.valueUsd - a.valueUsd);
}
