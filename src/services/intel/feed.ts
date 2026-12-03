import { TtlCache } from "@/lib/cache";
import { fetchAllVenueRates } from "@/services/solana/aggregator";
import {
  fetchPredictionCatalog,
  type PredictionCatalogMarket,
} from "@/services/solana/jupiterPrediction";
import type { IntelFeedResponse, IntelImpact, IntelItem } from "@/types/intel";
import type { VenueCarryRate } from "@/types/portfolio";

interface RssFeedSource {
  name: string;
  url: string;
}

const RSS_NEWS_SOURCES: RssFeedSource[] = [
  { name: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { name: "Decrypt", url: "https://decrypt.co/feed" },
  { name: "Cointelegraph", url: "https://cointelegraph.com/rss" },
];

interface CachedNewsBatch {
  items: Omit<IntelItem, "matchesPortfolio">[];
  sourcesActive: string[];
  warnings: string[];
}

const NEWS_CACHE = new TtlCache<CachedNewsBatch>(5 * 60 * 1000);
const NEWS_FETCH_TIMEOUT_MS = 4_000;
const NEWS_MAX_BYTES = 512 * 1024;

const ASSET_KEYWORD_PATTERNS: Array<{ asset: string; regex: RegExp }> = [
  { asset: "SOL", regex: /\b(solana|sol|jitosol|msol|jupiter|jup|phoenix|solflare|phantom)\b/i },
  { asset: "BTC", regex: /\b(bitcoin|btc|wbtc|satoshi|halving|microstrategy)\b/i },
  { asset: "ETH", regex: /\b(ethereum|eth|ether|vitalik|weth|l2)\b/i },
  { asset: "JUP", regex: /\b(jupiter|jup|jupusd)\b/i },
  { asset: "USDC", regex: /\b(usdc|circle|stablecoin|tether|usdt)\b/i },
  { asset: "MACRO", regex: /\b(fed|fomc|cpi|inflation|sec|etf|treasury|rate cut|powell)\b/i },
];

const BULLISH_REGEX =
  /\b(surges?|rall(?:y|ies)|soars?|record high|ath|approvals?|inflows?|launches|beats|breakouts?|gains?)\b/i;
const BEARISH_REGEX =
  /\b(crash(?:es)?|plunges?|hacks?|exploits?|liquidations?|outflows?|lawsuits?|slumps?|drops?|warnings?|sinks?)\b/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const num = Number(code);
      return Number.isFinite(num) && num >= 32 && num <= 126 ? String.fromCharCode(num) : " ";
    });
}

function stripHtml(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^<>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Accepts only https:// external URLs to eliminate javascript: or data: injection vectors.
 */
export function sanitizeExternalUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  const clean = decodeHtmlEntities(rawUrl).trim();
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Extracts normalized asset/macro tags mentioned in a headline or market title.
 *
 * @param text - Title and summary text.
 * @returns Deduplicated asset symbols (e.g. `["SOL", "BTC"]`).
 */
export function extractIntelAssets(text: string): string[] {
  const matched: string[] = [];
  for (const entry of ASSET_KEYWORD_PATTERNS) {
    if (entry.regex.test(text)) {
      matched.push(entry.asset);
    }
  }
  return matched;
}

function inferHeadlineImpact(text: string): IntelImpact {
  if (BEARISH_REGEX.test(text)) return "bearish";
  if (BULLISH_REGEX.test(text)) return "bullish";
  return "neutral";
}

function extractXmlTag(block: string, tag: string): string {
  // POURQUOI: Une recherche d'ouverture puis une de fermeture : linéaire sur des balises non fermées.
  const open = new RegExp(`<${tag}(?:\\s[^<>]*)?>`, "i").exec(block);
  if (!open) return "";
  const start = open.index + open[0].length;
  const end = block.slice(start).search(new RegExp(`<\\/${tag}>`, "i"));
  return end === -1 ? "" : block.slice(start, start + end);
}

function extractItemBlocks(xml: string, maxItems: number): string[] {
  const blocks: string[] = [];
  const openItem = /<item\b/gi;
  const closeItem = /<\/item>/gi;
  for (let open = openItem.exec(xml); open && blocks.length < maxItems; open = openItem.exec(xml)) {
    closeItem.lastIndex = openItem.lastIndex;
    if (!closeItem.exec(xml)) break;
    blocks.push(xml.slice(open.index, closeItem.lastIndex));
    openItem.lastIndex = closeItem.lastIndex;
  }
  return blocks;
}

async function readCappedText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  for (let bytes = 0; bytes < maxBytes;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  reader.cancel().catch(() => undefined);
  return text;
}

/**
 * Pure, dependency-free RSS/Atom XML parser for public crypto news feeds.
 *
 * @param xml - Raw RSS/Atom XML payload.
 * @param sourceName - Publisher display label (e.g. `CoinDesk`).
 * @param maxItems - Maximum number of headlines to extract per source.
 * @returns Normalized news intel items without portfolio match flags yet.
 */
export function parseRssXml(
  xml: string,
  sourceName: string,
  maxItems = 8
): Omit<IntelItem, "matchesPortfolio">[] {
  // POURQUOI: Parser RSS sans dépendance externe pour garder un bundle edge/serverless
  // minimal, avec nettoyage HTML strict et validation https:// des liens sortants.
  const items: Omit<IntelItem, "matchesPortfolio">[] = [];
  for (const block of extractItemBlocks(xml, maxItems)) {
    const title = stripHtml(extractXmlTag(block, "title"));
    if (!title || title.length < 12) continue;

    const rawDesc = extractXmlTag(block, "description") || extractXmlTag(block, "summary");
    const cleanDesc = stripHtml(rawDesc);
    const summary =
      cleanDesc.length > 180 ? `${cleanDesc.slice(0, 177).trimEnd()}…` : cleanDesc || title;

    const rawLink = extractXmlTag(block, "link");
    const url = sanitizeExternalUrl(rawLink);

    const rawDate = extractXmlTag(block, "pubDate") || extractXmlTag(block, "dc:date");
    const parsedMs = rawDate ? Date.parse(stripHtml(rawDate)) : NaN;
    const publishedAtIso = Number.isFinite(parsedMs)
      ? new Date(parsedMs).toISOString()
      : new Date().toISOString();

    const combinedText = `${title} ${summary}`;
    const assets = extractIntelAssets(combinedText);

    items.push({
      id: `news-${sourceName.toLowerCase()}-${items.length}-${title.slice(0, 18).replace(/\W+/g, "")}`,
      category: "news",
      source: sourceName,
      title,
      summary,
      publishedAtIso,
      url,
      assets: assets.length > 0 ? assets : ["CRYPTO"],
      impact: inferHeadlineImpact(combinedText),
    });
  }

  return items;
}

/**
 * Turns live Jupiter Borrow vs Phoenix Perps funding rates into concise trader carry signals.
 *
 * @param rates - Live hourly rates across Jupiter and Phoenix.
 * @param nowIso - Timestamp for generated signals.
 * @returns Sorted list of funding/carry intel cards.
 */
export function buildFundingIntelItems(
  rates: VenueCarryRate[],
  nowIso: string
): Omit<IntelItem, "matchesPortfolio">[] {
  const byKey = new Map<string, { jupiter?: VenueCarryRate; phoenix?: VenueCarryRate }>();
  for (const r of rates) {
    const key = `${r.asset}:${r.side}`;
    const pair = byKey.get(key) ?? {};
    pair[r.venue] = r;
    byKey.set(key, pair);
  }

  const items: Array<Omit<IntelItem, "matchesPortfolio"> & { _spreadApr: number }> = [];

  for (const [key, pair] of byKey.entries()) {
    const [asset, side] = key.split(":") as [string, "LONG" | "SHORT"];
    const jup = pair.jupiter;
    const phx = pair.phoenix;
    if (!jup && !phx) continue;

    const jupApr = jup ? jup.hourlyRate * 24 * 365 * 100 : null;
    const phxApr = phx ? phx.hourlyRate * 24 * 365 * 100 : null;

    if (jupApr !== null && phxApr !== null) {
      const spreadApr = jupApr - phxApr;
      const absSpread = Math.abs(spreadApr);
      if (absSpread < 2) continue;

      const phoenixCheaper = spreadApr > 0;
      const sideLabel = side === "LONG" ? "Long" : "Short";
      const earnsOnPhoenix = phxApr < 0;

      const title = earnsOnPhoenix
        ? `${asset}-PERP ${sideLabel}: Phoenix pays ${Math.abs(phxApr).toFixed(1)}% APR funding`
        : phoenixCheaper
          ? `${asset}-PERP ${sideLabel}: Phoenix is ${absSpread.toFixed(1)}% APR cheaper than Jupiter`
          : `${asset}-PERP ${sideLabel}: Jupiter borrow beats Phoenix by ${absSpread.toFixed(1)}% APR`;

      const summary = `Live carry spread: Jupiter ${jupApr >= 0 ? "+" : ""}${jupApr.toFixed(1)}% APR vs Phoenix ${phxApr >= 0 ? "+" : ""}${phxApr.toFixed(1)}% APR. Perp traders holding $10k notional save ~$${Math.round((10_000 * (absSpread / 100)) / 12)}/mo on the cheaper venue.`;

      items.push({
        id: `funding-${asset.toLowerCase()}-${side.toLowerCase()}`,
        category: "funding",
        source: "Phoenix × Jupiter Rates",
        title,
        summary,
        publishedAtIso: nowIso,
        assets: [asset],
        metricBadge: earnsOnPhoenix
          ? `Earn ${Math.abs(phxApr).toFixed(1)}% APR`
          : `Save ${absSpread.toFixed(1)}% APR`,
        impact: earnsOnPhoenix ? "bullish" : absSpread >= 15 ? "alert" : "neutral",
        _spreadApr: absSpread,
      });
    }
  }

  return items
    .sort((a, b) => b._spreadApr - a._spreadApr)
    .slice(0, 6)
    .map(({ _spreadApr: _discard, ...rest }) => rest);
}

function formatCompactVolume(usd: number): string {
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M vol`;
  if (usd >= 1_000) return `$${Math.round(usd / 1_000)}k vol`;
  return `$${Math.round(usd)} vol`;
}

/**
 * Surfaces top live crypto prediction market catalysts (implied odds, liquidity, close date).
 *
 * @param markets - Open markets from Jupiter Prediction API.
 * @param nowIso - Current timestamp.
 * @returns Ranked prediction catalyst intel cards.
 */
export function buildPredictionIntelItems(
  markets: PredictionCatalogMarket[],
  nowIso: string
): Omit<IntelItem, "matchesPortfolio">[] {
  const ranked = [...markets]
    .filter((m) => m.buyYesPrice > 0.02 && m.buyYesPrice < 0.98)
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, 8);

  return ranked.map((m) => {
    const yesPct = Math.round(m.buyYesPrice * 100);
    const fullTitle =
      m.marketTitle && m.marketTitle !== m.eventTitle
        ? `${m.eventTitle} — ${m.marketTitle}`
        : m.eventTitle;
    const detected = extractIntelAssets(fullTitle);
    const assets = m.correlatedAsset
      ? Array.from(new Set([m.correlatedAsset, ...detected]))
      : detected.length > 0
        ? detected
        : ["CRYPTO"];

    const closeLabel = m.closeTimeIso
      ? `Closes ${new Date(m.closeTimeIso).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
      : "Open contract";

    const impact: IntelImpact =
      m.correlationBeta === -1 && yesPct >= 35
        ? "bearish"
        : m.correlationBeta === 1 && yesPct >= 55
          ? "bullish"
          : "neutral";

    return {
      id: `pred-intel-${m.marketId}`,
      category: "prediction",
      source: `Jupiter Prediction · ${m.provider}`,
      title: fullTitle,
      summary: `Live implied odds: ${yesPct}% YES / ${100 - yesPct}% NO · ${formatCompactVolume(m.volumeUsd)} · ${m.spreadPct.toFixed(1)}% spread · ${closeLabel}.`,
      publishedAtIso: nowIso,
      assets,
      metricBadge: `${yesPct}% YES · ${formatCompactVolume(m.volumeUsd)}`,
      impact,
    };
  });
}

async function fetchLiveCryptoNews(): Promise<CachedNewsBatch> {
  return NEWS_CACHE.getOrSet("rss:all", async () => {
    const warnings: string[] = [];
    const sourcesActive: string[] = [];
    const rawItems: Omit<IntelItem, "matchesPortfolio">[] = [];

    const settled = await Promise.allSettled(
      RSS_NEWS_SOURCES.map(async (source) => {
        const response = await fetch(source.url, {
          headers: {
            "User-Agent": "SolaryIntelBot/1.0 (+https://solary-app-dun.vercel.app)",
            Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
          },
          signal: AbortSignal.timeout(NEWS_FETCH_TIMEOUT_MS),
        });
        if (!response.ok) {
          throw new Error(`${source.name} RSS returned HTTP ${response.status}`);
        }
        const xml = await readCappedText(response, NEWS_MAX_BYTES);
        return { source: source.name, parsed: parseRssXml(xml, source.name, 7) };
      })
    );

    for (const res of settled) {
      if (res.status === "fulfilled" && res.value.parsed.length > 0) {
        sourcesActive.push(res.value.source);
        rawItems.push(...res.value.parsed);
      } else if (res.status === "rejected") {
        warnings.push(
          res.reason instanceof Error ? res.reason.message : "News RSS temporarily unavailable"
        );
      }
    }

    // Deduplicate by normalized headline prefix and sort newest first
    const seen = new Set<string>();
    const deduped = rawItems
      .sort((a, b) => Date.parse(b.publishedAtIso) - Date.parse(a.publishedAtIso))
      .filter((item) => {
        const key = item.title.toLowerCase().slice(0, 48);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 14);

    return { items: deduped, sourcesActive, warnings };
  });
}

/**
 * Aggregates the complete Portfolio-Aware Live Intel Feed from 3 real sources:
 * 1) Live Phoenix vs Jupiter Perps funding/carry spreads,
 * 2) Live Jupiter Prediction crypto catalysts & implied odds,
 * 3) Public Solana/Crypto RSS headlines filtered and prioritized for the user's holdings.
 *
 * @param heldAssets - Asset symbols held in the active portfolio (e.g. `["SOL", "BTC"]`).
 * @returns Ranked `IntelFeedResponse` with `matchesPortfolio` badges.
 */
export async function fetchLiveIntelFeed(heldAssets: string[]): Promise<IntelFeedResponse> {
  const nowIso = new Date().toISOString();
  const heldSet = new Set(
    heldAssets
      .map((a) => a.trim().toUpperCase())
      .filter((a) => a.length > 0 && a !== "USDC" && a !== "USDT" && a !== "JUPUSD")
  );
  // Always consider MACRO relevant if the user holds any asset
  if (heldSet.size > 0) {
    heldSet.add("MACRO");
  }

  const [ratesRes, catalogRes, newsRes] = await Promise.allSettled([
    fetchAllVenueRates(),
    fetchPredictionCatalog({ category: "crypto", limit: 18 }),
    fetchLiveCryptoNews(),
  ]);

  const warnings: string[] = [];
  const sourcesActive: string[] = [];
  const combined: Omit<IntelItem, "matchesPortfolio">[] = [];

  if (ratesRes.status === "fulfilled") {
    const fundingItems = buildFundingIntelItems(ratesRes.value.rates, nowIso);
    if (fundingItems.length > 0) {
      sourcesActive.push("Phoenix & Jupiter Perps");
      combined.push(...fundingItems);
    }
  } else {
    warnings.push("Carry rate signals temporarily unavailable.");
  }

  if (catalogRes.status === "fulfilled") {
    const predItems = buildPredictionIntelItems(catalogRes.value, nowIso);
    if (predItems.length > 0) {
      sourcesActive.push("Jupiter Prediction");
      combined.push(...predItems);
    }
  } else {
    warnings.push("Prediction catalyst feed temporarily unavailable.");
  }

  if (newsRes.status === "fulfilled") {
    sourcesActive.push(...newsRes.value.sourcesActive);
    combined.push(...newsRes.value.items);
    if (newsRes.value.items.length === 0 && newsRes.value.warnings.length > 0) {
      warnings.push("External RSS headlines unavailable; showing live on-chain signals.");
    }
  }

  const enriched: IntelItem[] = combined.map((item) => ({
    ...item,
    matchesPortfolio: item.assets.some((asset) => heldSet.has(asset)),
  }));

  // Rank portfolio-matching items first, then preserve recency/signal strength across categories
  enriched.sort((a, b) => {
    if (a.matchesPortfolio !== b.matchesPortfolio) {
      return a.matchesPortfolio ? -1 : 1;
    }
    if (a.impact === "alert" && b.impact !== "alert") return -1;
    if (b.impact === "alert" && a.impact !== "alert") return 1;
    return Date.parse(b.publishedAtIso) - Date.parse(a.publishedAtIso);
  });

  return {
    timestampIso: nowIso,
    items: enriched,
    sourcesActive: Array.from(new Set(sourcesActive)),
    warnings,
  };
}
