export type IntelCategory = "funding" | "prediction" | "news";

export type IntelImpact = "bullish" | "bearish" | "neutral" | "alert";

export interface IntelItem {
  id: string;
  category: IntelCategory;
  source: string;
  title: string;
  summary: string;
  publishedAtIso: string;
  /** Strictly validated https:// URL when linking to an external article or venue. */
  url?: string;
  /** Normalized tickers related to this intel item (e.g. ["SOL", "BTC"]). */
  assets: string[];
  /** Compact quantitative pill displayed in the UI (e.g. "68% YES · $1.8M vol" or "Save 14.2% APR"). */
  metricBadge?: string;
  impact: IntelImpact;
  /** True when at least one tagged asset overlaps with the active portfolio holdings. */
  matchesPortfolio: boolean;
}

export interface IntelFeedResponse {
  timestampIso: string;
  items: IntelItem[];
  sourcesActive: string[];
  warnings: string[];
}
