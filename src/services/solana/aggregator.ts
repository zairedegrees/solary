import { TtlCache } from "@/lib/cache";
import { fetchJupiterPerpPositions, fetchJupiterPerpRates } from "@/services/solana/jupiterPerps";
import { fetchJupiterPredictionPositions } from "@/services/solana/jupiterPrediction";
import { fetchPhoenixCarryRates, fetchPhoenixPositions } from "@/services/solana/phoenixPerps";
import {
  fetchTokenPricesUsd,
  fetchWalletBalances,
  priceSpotAssets,
  validateSolanaAddresses,
} from "@/services/solana/rpc";
import { fetchWorldPredictionPositions } from "@/services/solana/worldPrediction";
import type {
  PerpPosition,
  PortfolioSnapshot,
  PredictionPosition,
  RestingOrder,
  SpotAsset,
  VenueCarryRate,
} from "@/types/portfolio";

export interface AggregatedPortfolioResponse {
  snapshot: PortfolioSnapshot;
  warnings: string[];
  rpcProvider: "orbitflare";
}

const portfolioCache = new TtlCache<AggregatedPortfolioResponse>(15_000);

/**
 * Fetches live venue carry rates across Jupiter Perps (borrow fees) and Phoenix Perps (funding).
 *
 * @returns Combined `VenueCarryRate` array and any non-fatal warnings.
 */
export async function fetchAllVenueRates(): Promise<{
  rates: VenueCarryRate[];
  warnings: string[];
}> {
  const warnings: string[] = [];
  const [jupRes, phxRes] = await Promise.allSettled([
    fetchJupiterPerpRates(),
    fetchPhoenixCarryRates(),
  ]);

  const rates: VenueCarryRate[] = [];
  if (jupRes.status === "fulfilled") {
    rates.push(...jupRes.value);
  } else {
    warnings.push(`Jupiter Perps rates unavailable: ${String(jupRes.reason)}`);
  }

  if (phxRes.status === "fulfilled") {
    rates.push(...phxRes.value);
  } else {
    warnings.push(`Phoenix Perps funding rates unavailable: ${String(phxRes.reason)}`);
  }

  return { rates, warnings };
}

/**
 * Aggregates live Solana Mainnet Spot, Jupiter Perps, Phoenix Perps, Jupiter Prediction,
 * and World.xyz positions across one or more wallets (multi-wallet watch-only support).
 *
 * Results are cached for 15 seconds per canonical wallet set to stay well within
 * OrbitFlare's 50 RPS Developer plan budget.
 *
 * @param rawWallets - One to five Solana Base58 wallet addresses.
 * @param isDemo - Whether the request comes from a curated demo preset.
 * @returns Normalized `PortfolioSnapshot` plus non-fatal connector warnings.
 */
export async function fetchAggregatedPortfolio(
  rawWallets: string[],
  isDemo = false
): Promise<AggregatedPortfolioResponse> {
  const wallets = validateSolanaAddresses(rawWallets);
  const cacheKey = `${wallets.slice().sort().join(",")}:${isDemo ? "demo" : "live"}`;

  return portfolioCache.getOrSet(cacheKey, async () => {
    const { rates: venueRates, warnings } = await fetchAllVenueRates();

    const spotBalances: Array<[string, Map<string, number>]> = [];
    const spotAssets: SpotAsset[] = [];
    const perpPositions: PerpPosition[] = [];
    const predictionPositions: PredictionPosition[] = [];
    const restingOrders: RestingOrder[] = [];

    // POURQUOI: Promise.allSettled isole chaque connecteur par wallet afin qu'un
    // timeout ponctuel sur un protocole (ex: Phoenix ou World) ne bloque jamais
    // l'affichage du reste du patrimoine.
    await Promise.all(
      wallets.map(async (wallet) => {
        const [spotR, jupPerpR, phxPerpR, jupPredR, worldR] = await Promise.allSettled([
          fetchWalletBalances(wallet),
          fetchJupiterPerpPositions(wallet, venueRates),
          fetchPhoenixPositions(wallet, venueRates),
          fetchJupiterPredictionPositions(wallet),
          fetchWorldPredictionPositions(wallet),
        ]);

        if (spotR.status === "fulfilled") spotBalances.push([wallet, spotR.value]);
        else warnings.push(`Spot RPC (${wallet.slice(0, 4)}…): ${String(spotR.reason)}`);

        if (jupPerpR.status === "fulfilled") perpPositions.push(...jupPerpR.value);
        else warnings.push(`Jupiter Perps (${wallet.slice(0, 4)}…): ${String(jupPerpR.reason)}`);

        if (phxPerpR.status === "fulfilled") {
          perpPositions.push(...phxPerpR.value.positions);
          restingOrders.push(...phxPerpR.value.restingOrders);
          for (const w of phxPerpR.value.warnings) {
            warnings.push(`Phoenix Perps (${wallet.slice(0, 4)}…): ${w}`);
          }
        } else {
          warnings.push(`Phoenix Perps (${wallet.slice(0, 4)}…): ${String(phxPerpR.reason)}`);
        }

        if (jupPredR.status === "fulfilled") {
          predictionPositions.push(...jupPredR.value.positions);
          restingOrders.push(...jupPredR.value.restingOrders);
        } else {
          warnings.push(`Jupiter Prediction (${wallet.slice(0, 4)}…): ${String(jupPredR.reason)}`);
        }

        if (worldR.status === "fulfilled") predictionPositions.push(...worldR.value);
        else warnings.push(`World.xyz (${wallet.slice(0, 4)}…): ${String(worldR.reason)}`);
      })
    );

    // POURQUOI: Un seul appel de prix pour l'union des mints, pour qu'un actif ait le même
    // prix dans tous les wallets du snapshot.
    const prices = await fetchTokenPricesUsd(
      spotBalances.flatMap(([, balances]) => [...balances.keys()])
    ).catch((error: unknown) => {
      warnings.push(`Jupiter Price API (non-stablecoin spot unpriced): ${String(error)}`);
      return null;
    });
    for (const [wallet, balances] of spotBalances) {
      spotAssets.push(...priceSpotAssets(wallet, balances, prices));
    }

    return {
      snapshot: {
        wallets,
        isDemo,
        timestampIso: new Date().toISOString(),
        spotAssets,
        perpPositions,
        predictionPositions,
        restingOrders,
        venueRates,
      },
      warnings,
      rpcProvider: "orbitflare",
    };
  });
}
