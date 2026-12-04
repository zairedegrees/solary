import { TtlCache } from "@/lib/cache";
import { getServerEnv } from "@/lib/env";
import { JUPITER_PERP_MARKETS, KNOWN_MINTS } from "@/services/solana/constants";
import type { PerpPosition, PositionSide, VenueCarryRate } from "@/types/portfolio";

const JUPITER_PERPS_API_BASE = "https://perps-api.jup.ag/v1";
const MICRO_USD = 1_000_000;
const JUPITER_MAINTENANCE_MARGIN_RATIO = 0.01; // 1% standard JLP maintenance margin floor

const poolRatesCache = new TtlCache<VenueCarryRate[]>(30_000);

export interface RawJupiterPerpPosition {
  positionPubkey: string;
  marketMint: string;
  side: string;
  sizeUsdDelta?: string;
  collateralUsd?: string;
  entryPrice?: string;
  markPrice?: string;
  liquidationPrice?: string;
  pnlBeforeFees?: string;
  borrowFees?: string;
  openFees?: string;
  closeFees?: string;
}

interface RawJupiterPoolInfo {
  longBorrowRatePercent?: string;
  shortBorrowRatePercent?: string;
  openFeePercent?: string;
}

function toNumber(raw: string | number | undefined, fallback = 0): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Pure parser transforming a raw Jupiter Perps REST position + live pool carry rates
 * into Solary's normalized `PerpPosition` model.
 *
 * @param raw - Raw position item from `perps-api.jup.ag/v1/positions`.
 * @param walletAddress - Owner wallet Base58 address.
 * @param rates - Live Jupiter borrow rates used to attach current hourly carry rate.
 * @returns Normalized `PerpPosition` or `null` if position size is zero.
 */
export function parseJupiterPerpPosition(
  raw: RawJupiterPerpPosition,
  walletAddress: string,
  rates: VenueCarryRate[]
): PerpPosition | null {
  // WHY: The Jupiter Perps API encodes sizeUsdDelta, collateralUsd, pnlBeforeFees,
  // borrowFees, openFees and closeFees in micro-USD (1e6 = $1.00), whereas entryPrice,
  // markPrice and liquidationPrice are already in decimal USD.
  const sizeUsd = toNumber(raw.sizeUsdDelta) / MICRO_USD;
  if (sizeUsd <= 0) {
    return null;
  }

  const asset = KNOWN_MINTS[raw.marketMint]?.symbol ?? raw.marketMint.slice(0, 4);
  const side: PositionSide = raw.side.toLowerCase() === "short" ? "SHORT" : "LONG";
  const collateralUsd = toNumber(raw.collateralUsd) / MICRO_USD;
  const entryPrice = toNumber(raw.entryPrice);
  const markPrice = toNumber(raw.markPrice, entryPrice);
  const liquidationPrice = toNumber(raw.liquidationPrice);
  const unrealizedPnlUsd = toNumber(raw.pnlBeforeFees) / MICRO_USD;
  const accruedFeeUsd = toNumber(raw.borrowFees) / MICRO_USD;
  const openCloseFeeEstUsd = (toNumber(raw.openFees) + toNumber(raw.closeFees)) / MICRO_USD;
  // WHY: Maintenance margin is the equity left at the liquidation price published
  // by Jupiter (≈ size / maxLeverage + closing fees), not a fixed ratio.
  const sign = side === "LONG" ? 1 : -1;
  const maintenanceMarginUsd =
    liquidationPrice > 0 && entryPrice > 0
      ? Math.max(
          0,
          collateralUsd +
            sign * sizeUsd * ((liquidationPrice - entryPrice) / entryPrice) -
            accruedFeeUsd
        )
      : sizeUsd * JUPITER_MAINTENANCE_MARGIN_RATIO;

  const matchingRate = rates.find(
    (r) => r.venue === "jupiter" && r.asset === asset && r.side === side
  );

  return {
    id: `jup-${raw.positionPubkey}`,
    walletAddress,
    venue: "jupiter",
    market: `${asset}-PERP`,
    asset,
    side,
    sizeUsd,
    collateralUsd,
    entryPrice,
    markPrice,
    liquidationPrice,
    unrealizedPnlUsd,
    accruedFeeUsd,
    openCloseFeeEstUsd,
    // WHY: With no live rate the carry is unknown, so it stays at zero (as on Phoenix) instead of
    // an assumed borrow rate that would feed daily cost, runway and venue-switch figures.
    hourlyCarryRate: matchingRate?.hourlyRate ?? 0,
    maintenanceMarginUsd,
  };
}

/**
 * Fetches live Jupiter Perps hourly borrow rates and open fee bps for SOL, BTC, and ETH.
 *
 * @returns Normalized carry rates for long and short sides on Jupiter Perps.
 */
export async function fetchJupiterPerpRates(): Promise<VenueCarryRate[]> {
  return poolRatesCache.getOrSet("jupiter-perp-rates", async () => {
    const { JUPITER_API_KEY } = getServerEnv();
    const results = await Promise.all(
      JUPITER_PERP_MARKETS.map(async ({ asset, mint }) => {
        const res = await fetch(`${JUPITER_PERPS_API_BASE}/pool-info?mint=${mint}`, {
          headers: { "x-api-key": JUPITER_API_KEY },
          signal: AbortSignal.timeout(8_000),
        });
        if (!res.ok) {
          throw new Error(`Jupiter pool-info failed for ${asset}: HTTP ${res.status}`);
        }
        const info = (await res.json()) as RawJupiterPoolInfo;
        // longBorrowRatePercent "0.0015" means 0.0015% per hour => 0.000015 decimal/hr.
        const longHourly = toNumber(info.longBorrowRatePercent) / 100;
        const shortHourly = toNumber(info.shortBorrowRatePercent) / 100;
        const takerFeeBps = toNumber(info.openFeePercent, 0.06) * 100;

        return [
          {
            venue: "jupiter" as const,
            asset,
            side: "LONG" as const,
            hourlyRate: longHourly,
            takerFeeBps,
          },
          {
            venue: "jupiter" as const,
            asset,
            side: "SHORT" as const,
            hourlyRate: shortHourly,
            takerFeeBps,
          },
        ];
      })
    );

    return results.flat();
  });
}

/**
 * Fetches active Jupiter Perps positions for a Solana wallet.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @param preloadedRates - Optional preloaded carry rates to avoid duplicate requests.
 * @returns Normalized list of open Jupiter Perps positions.
 */
export async function fetchJupiterPerpPositions(
  walletAddress: string,
  preloadedRates?: VenueCarryRate[]
): Promise<PerpPosition[]> {
  const { JUPITER_API_KEY } = getServerEnv();
  const [rates, response] = await Promise.all([
    preloadedRates ? Promise.resolve(preloadedRates) : fetchJupiterPerpRates(),
    fetch(
      `${JUPITER_PERPS_API_BASE}/positions?walletAddress=${encodeURIComponent(walletAddress)}`,
      {
        headers: { "x-api-key": JUPITER_API_KEY },
        signal: AbortSignal.timeout(8_000),
      }
    ),
  ]);

  if (!response.ok) {
    throw new Error(`Jupiter Perps positions failed with HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { dataList?: RawJupiterPerpPosition[] };
  const rawList = payload.dataList ?? [];

  return rawList
    .map((item) => parseJupiterPerpPosition(item, walletAddress, rates))
    .filter((pos): pos is PerpPosition => pos !== null);
}
