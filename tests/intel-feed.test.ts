import { describe, expect, it } from "vitest";

import {
  buildFundingIntelItems,
  buildPredictionIntelItems,
  extractIntelAssets,
  parseRssXml,
  sanitizeExternalUrl,
} from "@/services/intel/feed";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import type { VenueCarryRate } from "@/types/portfolio";

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title><![CDATA[Solana Perps Volume Surges as Phoenix &amp; Jupiter Compete]]></title>
      <description><![CDATA[<p>SOL perpetuals hit record open interest while Bitcoin ETF inflows rise.</p>]]></description>
      <link>https://www.coindesk.com/markets/solana-perps-surge</link>
      <pubDate>Wed, 02 Dec 2026 18:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Malicious Link Headline Test Case For Security</title>
      <description>Should drop unsafe javascript links cleanly.</description>
      <link>javascript:alert(1)</link>
      <pubDate>Wed, 02 Dec 2026 17:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

describe("Live Intel Feed parsers and signal builders", () => {
  it("parses RSS XML safely, strips HTML, tags SOL/BTC assets, and blocks non-https links", () => {
    const items = parseRssXml(SAMPLE_RSS, "CoinDesk", 5);
    expect(items).toHaveLength(2);

    const first = items[0]!;
    expect(first.title).toContain("Solana Perps Volume Surges");
    expect(first.summary).not.toContain("<p>");
    expect(first.url).toBe("https://www.coindesk.com/markets/solana-perps-surge");
    expect(first.assets).toContain("SOL");
    expect(first.assets).toContain("BTC");
    expect(first.impact).toBe("bullish");

    const second = items[1]!;
    expect(second.url).toBeUndefined();
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizeExternalUrl("http://insecure.example.com")).toBeUndefined();
    expect(sanitizeExternalUrl("https://decrypt.co/123")).toBe("https://decrypt.co/123");
  });

  it("generates live Phoenix vs Jupiter carry spread alerts and sorts by largest APR spread", () => {
    const rates: VenueCarryRate[] = [
      { venue: "jupiter", asset: "SOL", side: "LONG", hourlyRate: 0.00004, takerFeeBps: 6 },
      { venue: "phoenix", asset: "SOL", side: "LONG", hourlyRate: 0.000005, takerFeeBps: 3.5 },
      { venue: "jupiter", asset: "BTC", side: "SHORT", hourlyRate: 0.00001, takerFeeBps: 6 },
      { venue: "phoenix", asset: "BTC", side: "SHORT", hourlyRate: -0.000015, takerFeeBps: 3.5 },
    ];

    const items = buildFundingIntelItems(rates, "2026-12-02T20:00:00.000Z");
    expect(items).toHaveLength(2);
    expect(items[0]!.assets).toEqual(["SOL"]);
    expect(items[0]!.metricBadge).toContain("Save");
    expect(items[1]!.assets).toEqual(["BTC"]);
    expect(items[1]!.metricBadge).toContain("Earn");
  });

  it("ranks live prediction market catalysts by volume and formats implied odds", () => {
    const markets: PredictionCatalogMarket[] = [
      {
        eventId: "e1",
        eventTitle: "Bitcoin price in December",
        marketId: "m1",
        marketTitle: "BTC above $100k",
        provider: "Polymarket",
        category: "crypto",
        closeTimeIso: "2026-12-31T23:59:00.000Z",
        buyYesPrice: 0.64,
        sellYesPrice: 0.63,
        buyNoPrice: 0.37,
        sellNoPrice: 0.36,
        spreadPct: 1.0,
        volumeUsd: 2_400_000,
        correlatedAsset: "BTC",
        correlationBeta: 1,
      },
    ];

    const items = buildPredictionIntelItems(markets, "2026-12-02T20:00:00.000Z");
    expect(items).toHaveLength(1);
    expect(items[0]!.metricBadge).toBe("64% YES · $2.4M vol");
    expect(items[0]!.assets).toContain("BTC");
    expect(extractIntelAssets("Fed rate cut sparks SOL breakout")).toEqual(["SOL", "MACRO"]);
  });
});
