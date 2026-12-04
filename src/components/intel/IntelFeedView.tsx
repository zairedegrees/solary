"use client";

import { ArrowUpRight, RefreshCw } from "lucide-react";
import { motion } from "motion/react";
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

function impactTone(impact: IntelItem["impact"]): string {
  if (impact === "bullish") return "bg-[var(--solary-green-soft)] text-[var(--solary-green)]";
  if (impact === "bearish" || impact === "alert")
    return "bg-[var(--solary-red-soft)] text-[var(--solary-red)]";
  return "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]";
}

/**
 * Neo-Bank Portfolio-Aware Live Market Intel Feed — Bento filter header & 2-column card stream.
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
      {/* Header Bento Card */}
      <section className="solary-bento p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[var(--solary-accent)]" />
              <h1 className="text-xl font-bold tracking-tight">{copy.intel.heading}</h1>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--solary-ink-2)]">
              {copy.intel.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isFetching}
            className="solary-press inline-flex items-center gap-1.5 rounded-full bg-[var(--solary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)] disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>{locale === "fr" ? "Actualiser" : "Refresh"}</span>
          </button>
        </div>

        {/* Rounded Spring Filter Pills */}
        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "text-[var(--solary-on-ink)]"
                    : "bg-[var(--solary-soft)] text-[var(--solary-ink-2)] hover:text-[var(--solary-ink)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="intel-filter-pill"
                    transition={{ type: "spring", stiffness: 500, damping: 36 }}
                    className="absolute inset-0 rounded-full bg-[var(--solary-ink)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                <span className="relative z-10 text-[11px] opacity-70 tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-3.5 text-xs text-[var(--solary-ink-3)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{copy.intel.tracking}</span>
            {(heldAssets.length > 0 ? heldAssets.slice(0, 6) : ["SOL", "BTC", "MACRO"]).map(
              (asset) => (
                <span
                  key={asset}
                  className="rounded-full bg-[var(--solary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-ink-2)]"
                >
                  {asset}
                </span>
              )
            )}
          </div>
          {feed && feed.sourcesActive.length > 0 && (
            <span className="text-[11px]">{feed.sourcesActive.join(" · ")}</span>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-[var(--solary-red-soft)] px-4 py-3 text-xs font-semibold text-[var(--solary-red)]">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="solary-card h-36 animate-pulse" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="solary-bento px-6 py-12 text-center text-xs text-[var(--solary-ink-2)]">
          {filter === "holdings" ? copy.intel.emptyHoldings : copy.intel.emptyCategory}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((item) => (
            <article key={item.id} className="solary-card flex flex-col justify-between p-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-[var(--solary-ink-3)]">
                    <span className="rounded-full bg-[var(--solary-soft)] px-2.5 py-0.5 font-semibold text-[var(--solary-ink-2)]">
                      {item.category === "funding"
                        ? copy.intel.categoryCarry
                        : item.category === "prediction"
                          ? copy.intel.categoryOdds
                          : copy.intel.categoryNews}
                    </span>
                    <span className="font-medium text-[var(--solary-ink-2)]">{item.source}</span>
                    <span>· {formatRelativeTime(item.publishedAtIso, copy.intel)}</span>
                  </div>

                  {item.matchesPortfolio && (
                    <span className="rounded-full bg-[var(--solary-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--solary-accent)]">
                      {copy.intel.matchingBadge}
                    </span>
                  )}
                </div>

                <h2 className="mt-3 text-[15px] font-semibold leading-snug text-[var(--solary-ink)]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--solary-ink-2)]">
                  {item.summary}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.metricBadge && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${impactTone(item.impact)}`}
                    >
                      {item.metricBadge}
                    </span>
                  )}
                  {item.assets.slice(0, 3).map((asset) => (
                    <span
                      key={asset}
                      className="rounded-full bg-[var(--solary-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--solary-ink-2)]"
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
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--solary-accent)] hover:opacity-80"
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
