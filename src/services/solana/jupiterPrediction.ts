import { TtlCache } from "@/lib/cache";
import { getServerEnv } from "@/lib/env";
import type {
  PredictionOutcome,
  PredictionPosition,
  PredictionStatus,
  RestingOrder,
} from "@/types/portfolio";

const JUPITER_PREDICTION_API_BASE = "https://api.jup.ag/prediction/v1";
const MICRO_USD = 1_000_000;

export interface PredictionCatalogMarket {
  eventId: string;
  eventTitle: string;
  marketId: string;
  marketTitle: string;
  provider: string;
  category: string;
  closeTimeIso: string | null;
  buyYesPrice: number;
  sellYesPrice: number;
  buyNoPrice: number;
  sellNoPrice: number;
  spreadPct: number;
  volumeUsd: number;
  correlatedAsset?: string;
  correlationBeta?: -1 | 0 | 1;
}

const catalogCache = new TtlCache<PredictionCatalogMarket[]>(60_000);

export interface RawJupiterPredictionPosition {
  pubkey: string;
  marketId: string;
  isYes: boolean;
  contractsDecimal?: string;
  contracts?: string;
  totalCostUsd?: string;
  feesPaidUsd?: string;
  avgPriceUsd?: string;
  markPriceUsd?: string;
  sellPriceUsd?: string;
  payoutUsd?: string;
  claimed?: boolean;
  claimable?: boolean;
  settlementDate?: number | null;
  eventMetadata?: {
    title?: string;
    category?: string;
    subcategory?: string;
    closeTime?: number | null;
    isActive?: boolean;
  };
  marketMetadata?: {
    title?: string;
    provider?: string;
    status?: string;
    result?: string | null;
    closeTime?: number | null;
  };
}

export interface RawJupiterPredictionOrder {
  pubkey?: string;
  marketId?: string;
  sizeUsd?: string;
  status?: string;
}

interface RawJupiterPredictionEvent {
  eventId: string;
  category?: string;
  metadata?: {
    title?: string;
  };
  markets?: Array<{
    marketId: string;
    provider?: string;
    title?: string;
    status?: string;
    closeTime?: number | null;
    pricing?: {
      buyYesPriceUsd?: number;
      sellYesPriceUsd?: number;
      buyNoPriceUsd?: number;
      sellNoPriceUsd?: number;
      volume?: number;
    };
  }>;
}

function toNum(raw: string | number | null | undefined, fallback = 0): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Infers directional crypto correlation (`SOL`, `BTC`, `ETH`) and beta sign (`+1` or `-1`)
 * from event/market text so Solary's Net Delta & Event Insurance matcher can link binary
 * downside/upside contracts accurately.
 *
 * @param title - Event or market title text.
 * @param subcategory - Optional subcategory tag (e.g. "btc", "sol").
 * @returns Correlated asset symbol and directional beta sign.
 */
export function inferMarketCorrelation(
  title: string,
  subcategory = ""
): { correlatedAsset?: string; correlationBeta?: -1 | 0 | 1 } {
  const text = `${title} ${subcategory}`.toLowerCase();
  let asset: string | undefined;

  if (/\bsol\b|solana/.test(text)) asset = "SOL";
  else if (/\bbtc\b|bitcoin/.test(text)) asset = "BTC";
  else if (/\beth\b|ethereum/.test(text)) asset = "ETH";

  if (!asset) {
    return {};
  }

  // WHY: Explicit down markers ("↓", "below", "under", "dip")
  // take precedence over neutral verbs in the parent title such as "hit"
  // ("What price will BTC hit? — ↓ 45,000").
  const isExplicitDown = /↓|\bbelow\b|\bunder\b|\bdrop\b|\bdip\b|\bcrash\b/.test(text);
  const isExplicitUp = /↑|\babove\b|\bover\b|\bath\b|\breach\b/.test(text);

  if (isExplicitDown && !isExplicitUp) {
    return { correlatedAsset: asset, correlationBeta: -1 };
  }
  if (isExplicitUp && !isExplicitDown) {
    return { correlatedAsset: asset, correlationBeta: 1 };
  }
  return { correlatedAsset: asset, correlationBeta: 0 };
}

/**
 * Pure parser transforming a Jupiter Prediction REST position into Solary's normalized
 * `PredictionPosition` contract, explicitly flagging expired unredeemed losing tickets.
 *
 * @param raw - Raw item returned by `/prediction/v1/positions`.
 * @param walletAddress - Owner wallet Base58 address.
 * @param nowSec - Current unix timestamp in seconds (injectable for deterministic tests).
 * @returns Normalized `PredictionPosition` or `null` if zero shares.
 */
export function parseJupiterPredictionPosition(
  raw: RawJupiterPredictionPosition,
  walletAddress: string,
  nowSec = Math.floor(Date.now() / 1000)
): PredictionPosition | null {
  const shares = toNum(raw.contractsDecimal ?? raw.contracts, 0);
  if (shares <= 0) {
    return null;
  }

  const outcome: PredictionOutcome = raw.isYes ? "YES" : "NO";
  const avgEntryPrice = toNum(raw.avgPriceUsd, 0) / MICRO_USD;
  const markPrice = toNum(raw.markPriceUsd ?? raw.sellPriceUsd, 0) / MICRO_USD;

  const closeTimeSec =
    raw.settlementDate ?? raw.marketMetadata?.closeTime ?? raw.eventMetadata?.closeTime ?? null;
  const resolutionDateIso =
    closeTimeSec && closeTimeSec > 0 ? new Date(closeTimeSec * 1000).toISOString() : null;

  // A ticket is a loser only once its market resolved against the side held. A closed or
  // paused market with no result yet stays open and is valued at its mark, like upstream.
  const result = raw.marketMetadata?.result?.toLowerCase();
  const won = result === (raw.isYes ? "yes" : "no");
  let status: PredictionStatus = "open";
  if (raw.claimed) {
    status = "resolved";
  } else if (raw.claimable || won) {
    status = "claimable";
  } else if (result === (raw.isYes ? "no" : "yes")) {
    status = "expired_unredeemed";
  }
  const payoutPerShare = toNum(raw.payoutUsd, 0) / MICRO_USD / shares;
  const claimPrice = payoutPerShare > 0 ? payoutPerShare : won && markPrice <= 0 ? 1 : markPrice;

  const eventTitle = raw.eventMetadata?.title?.trim() || raw.marketId;
  const marketTitle = raw.marketMetadata?.title?.trim();
  const question =
    marketTitle && !eventTitle.toLowerCase().includes(marketTitle.toLowerCase())
      ? `${eventTitle} — ${marketTitle}`
      : eventTitle;

  const corr = inferMarketCorrelation(question, raw.eventMetadata?.subcategory ?? "");
  // Flip beta if the trader holds NO instead of YES
  const signedBeta =
    corr.correlationBeta !== undefined
      ? ((outcome === "YES" ? corr.correlationBeta : -corr.correlationBeta) as -1 | 0 | 1)
      : undefined;

  return {
    id: `jup-pred-${raw.pubkey}`,
    walletAddress,
    venue: "jupiter-prediction",
    marketId: raw.marketId,
    question,
    category: raw.eventMetadata?.category ?? "other",
    outcome,
    shares,
    avgEntryPrice,
    markPrice:
      status === "expired_unredeemed" ? 0 : status === "claimable" ? claimPrice : markPrice,
    resolutionDateIso,
    status,
    won,
    correlatedAsset: corr.correlatedAsset,
    correlationBeta: signedBeta,
  };
}

/**
 * Pure parser keeping only the orders that still lock funds. Jupiter returns the whole order
 * history (`pending`, `filled`, `failed`): a filled order is already a position and a failed
 * one locks nothing, so only `pending` orders count, at their notional.
 *
 * @param raw - Items returned by `/prediction/v1/orders`.
 * @param walletAddress - Owner wallet Base58 address.
 * @returns Pending orders as locked resting orders.
 */
export function parseJupiterPredictionOrders(
  raw: RawJupiterPredictionOrder[],
  walletAddress: string
): RestingOrder[] {
  const restingOrders: RestingOrder[] = [];
  raw.forEach((ord, i) => {
    if (ord.status?.toLowerCase() !== "pending") return;
    const lockedUsd = toNum(ord.sizeUsd, 0) / MICRO_USD;
    if (lockedUsd <= 0.01) return;
    restingOrders.push({
      id: `jup-pred-ord-${ord.pubkey ?? `${ord.marketId ?? "market"}-${i}`}`,
      walletAddress,
      venue: "jupiter-prediction",
      label: `Pending prediction order (${ord.marketId ?? "market"})`,
      lockedUsd,
    });
  });
  return restingOrders;
}

/**
 * Fetches live Jupiter Prediction positions and active resting limit orders for a wallet.
 *
 * @param walletAddress - Validated Solana Base58 wallet address.
 * @returns Normalized prediction positions and locked resting orders.
 */
export async function fetchJupiterPredictionPositions(
  walletAddress: string
): Promise<{ positions: PredictionPosition[]; restingOrders: RestingOrder[] }> {
  const { JUPITER_API_KEY } = getServerEnv();
  const headers = { "x-api-key": JUPITER_API_KEY };

  const [posRes, ordRes] = await Promise.all([
    fetch(
      `${JUPITER_PREDICTION_API_BASE}/positions?ownerPubkey=${encodeURIComponent(walletAddress)}`,
      { headers, signal: AbortSignal.timeout(8_000) }
    ),
    fetch(
      `${JUPITER_PREDICTION_API_BASE}/orders?ownerPubkey=${encodeURIComponent(walletAddress)}`,
      {
        headers,
        signal: AbortSignal.timeout(8_000),
      }
    ),
  ]);

  if (!posRes.ok) {
    throw new Error(`Jupiter Prediction positions failed with HTTP ${posRes.status}`);
  }

  const posJson = (await posRes.json()) as { data?: RawJupiterPredictionPosition[] };
  const positions = (posJson.data ?? [])
    .map((item) => parseJupiterPredictionPosition(item, walletAddress))
    .filter((p): p is PredictionPosition => p !== null);

  let restingOrders: RestingOrder[] = [];
  if (ordRes.ok) {
    const ordJson = (await ordRes.json()) as { data?: RawJupiterPredictionOrder[] };
    restingOrders = parseJupiterPredictionOrders(ordJson.data ?? [], walletAddress);
  }

  return { positions, restingOrders };
}

/**
 * Fetches live open prediction markets from Jupiter Prediction API (cached 60s),
 * computing live market spread (vig) and crypto correlation for Event Insurance matching.
 *
 * @param options - Optional category or search query filters.
 * @returns Sorted list of liquid open binary markets.
 */
export async function fetchPredictionCatalog(options?: {
  category?: string;
  query?: string;
  limit?: number;
}): Promise<PredictionCatalogMarket[]> {
  const category = options?.category ?? "crypto";
  const query = options?.query?.trim() ?? "";
  const limit = Math.min(options?.limit ?? 20, 40);
  const cacheKey = `${category}:${query}:${limit}`;

  return catalogCache.getOrSet(cacheKey, async () => {
    const { JUPITER_API_KEY } = getServerEnv();
    const url = query
      ? `${JUPITER_PREDICTION_API_BASE}/events/search?query=${encodeURIComponent(query)}&includeMarkets=true&limit=${limit}`
      : `${JUPITER_PREDICTION_API_BASE}/events?category=${encodeURIComponent(category)}&includeMarkets=true&limit=${limit}`;

    const res = await fetch(url, {
      headers: { "x-api-key": JUPITER_API_KEY },
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      throw new Error(`Jupiter Prediction catalog failed with HTTP ${res.status}`);
    }

    const json = (await res.json()) as { data?: RawJupiterPredictionEvent[] };
    const markets: PredictionCatalogMarket[] = [];

    for (const ev of json.data ?? []) {
      const eventTitle = ev.metadata?.title ?? ev.eventId;
      for (const m of ev.markets ?? []) {
        if ((m.status ?? "").toLowerCase() !== "open" || !m.pricing) continue;
        const buyYes = toNum(m.pricing.buyYesPriceUsd, 0) / MICRO_USD;
        const sellYes = toNum(m.pricing.sellYesPriceUsd, 0) / MICRO_USD;
        const buyNo = toNum(m.pricing.buyNoPriceUsd, 0) / MICRO_USD;
        const sellNo = toNum(m.pricing.sellNoPriceUsd, 0) / MICRO_USD;
        if (buyYes <= 0 || buyNo <= 0) continue;

        const spreadPct = Math.max(0, (buyYes + buyNo - 1) * 100);
        const fullTitle = m.title ? `${eventTitle} — ${m.title}` : eventTitle;
        const corr = inferMarketCorrelation(fullTitle, ev.category ?? "");

        markets.push({
          eventId: ev.eventId,
          eventTitle,
          marketId: m.marketId,
          marketTitle: m.title ?? eventTitle,
          provider: m.provider ?? "polymarket",
          category: ev.category ?? category,
          closeTimeIso: m.closeTime ? new Date(m.closeTime * 1000).toISOString() : null,
          buyYesPrice: buyYes,
          sellYesPrice: sellYes,
          buyNoPrice: buyNo,
          sellNoPrice: sellNo,
          spreadPct,
          volumeUsd: toNum(m.pricing.volume, 0),
          correlatedAsset: corr.correlatedAsset,
          correlationBeta: corr.correlationBeta,
        });
      }
    }

    return markets.sort((a, b) => b.volumeUsd - a.volumeUsd);
  });
}
