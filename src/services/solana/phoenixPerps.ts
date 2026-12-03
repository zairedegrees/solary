import { createPhoenixClient } from "@ellipsis-labs/rise";

import { TtlCache } from "@/lib/cache";
import { getServerEnvStatus } from "@/lib/env";
import { PHOENIX_TRACKED_ASSETS } from "@/services/solana/constants";
import type { PerpPosition, PositionSide, RestingOrder, VenueCarryRate } from "@/types/portfolio";

const PHOENIX_TAKER_FEE_BPS = 3.5; // Phoenix Perps standard taker fee (~3.5 bps)
const QUOTE_LOTS_TO_USD = 1_000_000;

const phoenixRatesCache = new TtlCache<VenueCarryRate[]>(30_000);
const phoenixLotDecimalsCache = new TtlCache<Record<string, number>>(600_000);

type PhoenixClient = ReturnType<typeof createPhoenixClient>;

let sharedPhoenixClient: PhoenixClient | null = null;

function getPhoenixClient(): PhoenixClient {
  if (!sharedPhoenixClient) {
    const { phoenixApiUrl } = getServerEnvStatus();
    sharedPhoenixClient = createPhoenixClient({ apiUrl: phoenixApiUrl });
  }
  return sharedPhoenixClient;
}

function toNum(raw: unknown, fallback = 0): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : fallback;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }
  if (raw && typeof raw === "object" && "ui" in raw) {
    return toNum((raw as { ui?: unknown }).ui, fallback);
  }
  return fallback;
}

/**
 * Converts Phoenix's `fundingRate` value (verified as basis points per hour:
 * `fundingAmountPerUnit / markPrice * 10_000`) into signed decimal hourly carry rates
 * for both LONG and SHORT sides.
 *
 * Positive hourlyRate means the trader PAYS carry; negative means the trader EARNS carry.
 *
 * @param asset - Underlying market symbol (e.g. "SOL", "BTC", "ETH").
 * @param fundingRateBpsPerHour - Raw Phoenix funding rate in bps/hr (positive = longs pay shorts).
 * @returns Pair of LONG and SHORT `VenueCarryRate` entries.
 */
export function parsePhoenixFundingRate(
  asset: string,
  fundingRateBpsPerHour: number
): [VenueCarryRate, VenueCarryRate] {
  // POURQUOI: Sur Phoenix Perps, fundingRate est exprimé en bps/heure
  // (ex: -0.1197 bps/h = -0.00001197/h). Un taux positif est payé par les LONGS
  // et encaissé par les SHORTS (signe inversé pour le short).
  const longHourlyRate = fundingRateBpsPerHour / 10_000;
  const shortHourlyRate = -longHourlyRate;

  return [
    {
      venue: "phoenix",
      asset,
      side: "LONG",
      hourlyRate: longHourlyRate,
      takerFeeBps: PHOENIX_TAKER_FEE_BPS,
    },
    {
      venue: "phoenix",
      asset,
      side: "SHORT",
      hourlyRate: shortHourlyRate,
      takerFeeBps: PHOENIX_TAKER_FEE_BPS,
    },
  ];
}

/**
 * Fetches live Phoenix Perps hourly funding rates for SOL, BTC, and ETH.
 *
 * @returns Normalized carry rates for LONG and SHORT sides on Phoenix Perps.
 */
export async function fetchPhoenixCarryRates(): Promise<VenueCarryRate[]> {
  return phoenixRatesCache.getOrSet("phoenix-carry-rates", async () => {
    const client = getPhoenixClient();

    const results = await Promise.all(
      PHOENIX_TRACKED_ASSETS.map(async (symbol) => {
        const overview = (await client.api.funding().getFundingOverviewBySymbol(symbol)) as {
          points?: Array<{ fundingRate?: string }>;
        };
        const points = overview.points ?? [];
        const latest = points[points.length - 1];
        const fundingBps = toNum(latest?.fundingRate, 0);
        return parsePhoenixFundingRate(symbol, fundingBps);
      })
    );

    return results.flat();
  });
}

function fetchPhoenixLotDecimals(): Promise<Record<string, number>> {
  return phoenixLotDecimalsCache.getOrSet("phoenix-lot-decimals", async () => {
    const markets = await getPhoenixClient().api.markets().getMarkets();
    return Object.fromEntries(markets.map((m) => [m.symbol, m.baseLotsDecimals]));
  });
}

/**
 * Fetches live Phoenix Perps open positions and resting limit orders for a Solana wallet
 * using `@ellipsis-labs/rise`.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @param preloadedRates - Optional preloaded Phoenix funding rates.
 * @returns Normalized Phoenix perp positions and resting orders.
 */
export async function fetchPhoenixPositions(
  walletAddress: string,
  preloadedRates?: VenueCarryRate[]
): Promise<{ positions: PerpPosition[]; restingOrders: RestingOrder[] }> {
  const client = getPhoenixClient();
  const [rates, snapshotResponse, lotDecimals] = await Promise.all([
    preloadedRates ? Promise.resolve(preloadedRates) : fetchPhoenixCarryRates(),
    client.api.traders().getTraderStateSnapshot(walletAddress),
    fetchPhoenixLotDecimals(),
  ]);

  const subaccounts = snapshotResponse.snapshot?.subaccounts ?? [];
  const positions: PerpPosition[] = [];
  const restingOrders: RestingOrder[] = [];

  for (const sub of subaccounts) {
    const subPositions: PerpPosition[] = [];

    for (const pos of sub.positions) {
      const lots = toNum(pos.basePositionLots, 0);
      if (lots === 0) continue;
      const decimals = lotDecimals[pos.symbol];
      if (decimals === undefined)
        throw new Error(`Phoenix market config missing for ${pos.symbol}`);

      const units = lots / 10 ** decimals;
      const side: PositionSide = units > 0 ? "LONG" : "SHORT";
      const entryPrice = toNum(pos.entryPriceUsd, 0);
      const marginInfo = sub.margin?.positions?.[pos.symbol];
      const positionValue = toNum(marginInfo?.positionValue, 0);
      const markPrice = positionValue !== 0 ? Math.abs(positionValue / units) : entryPrice;
      const sizeUsd = Math.abs(units) * markPrice;
      const unrealizedPnlUsd =
        units * markPrice + toNum(pos.virtualQuotePositionLots, 0) / QUOTE_LOTS_TO_USD;

      const fundingPaidUsd =
        -(toNum(pos.accumulatedFundingQuoteLots, 0) + toNum(pos.unsettledFundingQuoteLots, 0)) /
        QUOTE_LOTS_TO_USD;

      const maintenanceMarginUsd = toNum(marginInfo?.maintenanceMargin, sizeUsd * 0.025);
      const liquidationPrice = toNum(marginInfo?.liquidationPrice, 0);

      const rateEntry = rates.find(
        (r) => r.venue === "phoenix" && r.asset === pos.symbol && r.side === side
      );

      subPositions.push({
        id: `phx-${walletAddress.slice(0, 6)}-${sub.subaccountIndex}-${pos.symbol}`,
        walletAddress,
        venue: "phoenix",
        market: `${pos.symbol}-PERP`,
        asset: pos.symbol,
        side,
        sizeUsd,
        collateralUsd: 0,
        entryPrice,
        markPrice,
        liquidationPrice,
        unrealizedPnlUsd,
        accruedFeeUsd: fundingPaidUsd,
        openCloseFeeEstUsd: sizeUsd * (PHOENIX_TAKER_FEE_BPS / 10_000) * 2,
        hourlyCarryRate: rateEntry?.hourlyRate ?? 0,
        maintenanceMarginUsd,
      });
    }

    // POURQUOI: Marge croisée — chaque perte est couverte, puis la portfolioValue restante est
    // répartie au prorata du notionnel, pour que Σ(collatéral + PnL net) = portfolioValue.
    const portfolioValue = toNum(
      sub.margin?.portfolioValue,
      toNum(sub.collateral, 0) / QUOTE_LOTS_TO_USD
    );
    const spareEquityUsd = subPositions.reduce(
      (sum, p) => sum - Math.max(0, p.unrealizedPnlUsd - p.accruedFeeUsd),
      portfolioValue
    );
    const totalSizeUsd = subPositions.reduce((sum, p) => sum + p.sizeUsd, 0);
    for (const p of subPositions) {
      p.collateralUsd =
        Math.max(0, p.accruedFeeUsd - p.unrealizedPnlUsd) +
        (totalSizeUsd > 0 ? (spareEquityUsd * p.sizeUsd) / totalSizeUsd : 0);
    }
    positions.push(...subPositions);

    for (const orderGroup of sub.orders) {
      const marginForOrders = toNum(
        sub.margin?.positions?.[orderGroup.symbol]?.limitOrderMargin,
        0
      );
      if (marginForOrders > 0.01) {
        restingOrders.push({
          id: `phx-ord-${sub.subaccountIndex}-${orderGroup.symbol}`,
          walletAddress,
          venue: "phoenix",
          label: `Phoenix ${orderGroup.symbol} limit orders (${orderGroup.orders.length})`,
          lockedUsd: marginForOrders,
        });
      }
    }
  }

  return { positions, restingOrders };
}
