"use client";

import {
  ArrowUpRight,
  Flame,
  Newspaper,
  Radio,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";

import { getCopy, type AppLocale } from "@/lib/i18n";
import type { IntelCategory, IntelFeedResponse, IntelItem } from "@/types/intel";

interface IntelFeedViewProps {
  feed: IntelFeedResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  heldAssets: string[];
  locale: AppLocale;
  onRefresh: () => void;
}

type IntelFilter = "holdings" | "all" | IntelCategory;

function formatRelativeTime(iso: string, copy: ReturnType<typeof getCopy>["intel"]): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return copy.justNow;
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 2) return copy.justNow;
  if (diffMin < 60) return copy.minutesAgo(diffMin);
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return copy.hoursAgo(diffHr);
  return copy.daysAgo(Math.floor(diffHr / 24));
}

function CategoryIcon({ category }: { category: IntelCategory }) {
  if (category === "funding") {
    return <TrendingUp className="h-3.5 w-3.5 text-[var(--solary-amber)]" />;
  }
  if (category === "prediction") {
    return <Flame className="h-3.5 w-3.5 text-[var(--solary-green)]" />;
  }
  return <Newspaper className="h-3.5 w-3.5 text-[var(--solary-ink-2)]" />;
}

function impactBadgeClasses(impact: IntelItem["impact"]): string {
  if (impact === "bullish") {
    return "bg-[var(--solary-green-soft)] text-[var(--solary-green)]";
  }
  if (impact === "bearish" || impact === "alert") {
    return "bg-[var(--solary-red-soft)] text-[var(--solary-red)]";
  }
  return "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]";
}

/**
 * Full Live Market Intel tab: combines live Phoenix vs Jupiter Perps carry spreads,
 * Jupiter Prediction crypto catalysts, and public Solana/Crypto RSS headlines filtered
 * against the active portfolio's held assets.
 */
export function IntelFeedView({
  feed,
  isLoading,
  isFetching,
  error,
  heldAssets,
  locale,
  onRefresh,
}: IntelFeedViewProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<IntelFilter>("all");

  const items = useMemo(() => feed?.items ?? [], [feed]);

  const counts = useMemo(() => {
    let holdings = 0;
    let funding = 0;
    let prediction = 0;
    let news = 0;
    for (const item of items) {
      if (item.matchesPortfolio) holdings += 1;
      if (item.category === "funding") funding += 1;
      if (item.category === "prediction") prediction += 1;
      if (item.category === "news") news += 1;
    }
    return { holdings, all: items.length, funding, prediction, news };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "holdings") return items.filter((item) => item.matchesPortfolio);
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  const filterTabs: ReadonlyArray<{ id: IntelFilter; label: string; count: number }> = [
    { id: "all", label: copy.intel.filterAll, count: counts.all },
    { id: "holdings", label: copy.intel.filterHoldings, count: counts.holdings },
    { id: "funding", label: copy.intel.filterFunding, count: counts.funding },
    { id: "prediction", label: copy.intel.filterPredictions, count: counts.prediction },
    { id: "news", label: copy.intel.filterNews, count: counts.news },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Active Holdings Strip */}
      <section className="solary-hero-card rounded-[28px] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="solary-live-dot h-2 w-2 rounded-full bg-[var(--solary-amber-vivid)]" />
              <Radio className="h-4 w-4 text-[var(--solary-amber-vivid)]" />
              <h1 className="text-lg font-extrabold tracking-tight">{copy.intel.heading}</h1>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--solary-ink-2)]">
              {copy.intel.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isFetching}
            className="solary-press inline-flex items-center gap-1.5 rounded-full border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3 py-1.5 text-xs font-semibold text-[var(--solary-ink)] hover:bg-[var(--solary-soft)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>{locale === "fr" ? "Actualiser" : "Refresh"}</span>
          </button>
        </div>

        {/* Filter Chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--solary-ink)] text-[var(--solary-on-ink)]"
                    : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="opacity-75 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        {/* Tracked Assets + Sources footer */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-3 text-[11px] text-[var(--solary-ink-3)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{copy.intel.filterHoldings}:</span>
            {heldAssets.length > 0 ? (
              heldAssets.slice(0, 6).map((asset) => (
                <span
                  key={asset}
                  className="rounded-md bg-[var(--solary-soft)] px-1.5 py-0.5 font-semibold text-[var(--solary-ink-2)]"
                >
                  {asset}
                </span>
              ))
            ) : (
              <span>SOL, BTC, MACRO</span>
            )}
          </div>
          {feed && feed.sourcesActive.length > 0 && (
            <span className="truncate">
              {copy.intel.sourcesActive}: {feed.sourcesActive.join(" · ")}
            </span>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-[var(--solary-red)]/25 bg-[var(--solary-red-soft)] px-4 py-3 text-xs font-medium text-[var(--solary-red)]">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)]"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-3xl border border-[var(--solary-border)] bg-[var(--solary-surface)] px-6 py-10 text-center text-xs text-[var(--solary-ink-2)]">
          {filter === "holdings" ? copy.intel.emptyHoldings : copy.intel.emptyCategory}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleItems.map((item) => (
            <article
              key={item.id}
              className="solary-card flex flex-col justify-between rounded-3xl p-4 transition-colors hover:border-[var(--solary-ink-3)]/45"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--solary-ink-2)]">
                    <CategoryIcon category={item.category} />
                    <span>{item.source}</span>
                    <span className="text-[var(--solary-ink-3)]">·</span>
                    <span className="font-normal text-[var(--solary-ink-3)]">
                      {formatRelativeTime(item.publishedAtIso, copy.intel)}
                    </span>
                  </div>

                  {item.matchesPortfolio && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--solary-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--solary-amber)]">
                      <Sparkles className="h-2.5 w-2.5" />
                      {copy.intel.matchingBadge}
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-sm font-semibold leading-snug text-[var(--solary-ink)]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--solary-ink-2)]">
                  {item.summary}
                </p>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.metricBadge && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${impactBadgeClasses(item.impact)}`}
                    >
                      {item.metricBadge}
                    </span>
                  )}
                  {item.assets.slice(0, 3).map((asset) => (
                    <span
                      key={asset}
                      className="rounded-md bg-[var(--solary-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--solary-ink-2)]"
                    >
                      {asset}
                    </span>
                  ))}
                </div>

                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--solary-ink)] hover:opacity-75"
                  >
                    <span>{copy.intel.readSource}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
