"use client";

import { ArrowUpRight, Radio, RefreshCw } from "lucide-react";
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
  if (impact === "bullish") return "text-[var(--solary-green)] border-[var(--solary-green)]/40";
  if (impact === "bearish" || impact === "alert")
    return "text-[var(--solary-red)] border-[var(--solary-red)]/40";
  return "text-[var(--solary-ink-2)] border-[var(--solary-border)]";
}

/**
 * Swiss Instrument Live Market Intel Tape — borderless 1px newsroom grid.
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
    <div className="divide-y divide-[var(--solary-border)] bg-[var(--solary-surface)]">
      {/* Header Band */}
      <section className="bg-[var(--solary-surface-elevated)] px-5 py-6 sm:px-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[var(--solary-accent)]">
                03
              </span>
              <span className="solary-live-dot h-2 w-2 rounded-full bg-[var(--solary-accent)]" />
              <Radio className="h-3.5 w-3.5 text-[var(--solary-accent)]" />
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
            className="solary-press font-mono-num inline-flex items-center gap-1.5 border border-[var(--solary-border)] bg-[var(--solary-ground)] px-3 py-1.5 text-[10px] font-bold tracking-[0.1em] uppercase hover:bg-[var(--solary-soft)] disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
            <span>{locale === "fr" ? "Actualiser" : "Refresh"}</span>
          </button>
        </div>

        {/* Architectural Filter Strip */}
        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[var(--solary-divider)] pt-3">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`font-mono-num relative inline-flex items-center gap-1.5 py-1 text-[11px] font-bold tracking-[0.08em] uppercase transition-colors ${
                  active
                    ? "text-[var(--solary-ink)]"
                    : "text-[var(--solary-ink-3)] hover:text-[var(--solary-ink)]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[10px] opacity-70">[{tab.count}]</span>
                {active && (
                  <span className="absolute inset-x-0 -bottom-1 h-[2px] bg-[var(--solary-accent)]" />
                )}
              </button>
            );
          })}
        </div>

        <div className="font-mono-num mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.06em] text-[var(--solary-ink-3)] uppercase">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>TRACKING:</span>
            {(heldAssets.length > 0 ? heldAssets.slice(0, 6) : ["SOL", "BTC", "MACRO"]).map(
              (asset) => (
                <span
                  key={asset}
                  className="border border-[var(--solary-border)] bg-[var(--solary-ground)] px-1.5 py-0.2 font-bold text-[var(--solary-ink-2)]"
                >
                  {asset}
                </span>
              )
            )}
          </div>
          {feed && feed.sourcesActive.length > 0 && (
            <span>FEEDS: {feed.sourcesActive.join(" · ")}</span>
          )}
        </div>
      </section>

      {error && (
        <div className="border-l-4 border-[var(--solary-red)] bg-[var(--solary-red-soft)] px-5 py-3 text-xs font-semibold text-[var(--solary-red)]">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse border-r border-b border-[var(--solary-divider)] bg-[var(--solary-soft)]/40"
            />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="px-6 py-12 text-center text-xs text-[var(--solary-ink-2)]">
          {filter === "holdings" ? copy.intel.emptyHoldings : copy.intel.emptyCategory}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {visibleItems.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between border-b border-[var(--solary-divider)] p-5 transition-colors hover:bg-[var(--solary-ground)]/60 lg:odd:border-r lg:odd:border-[var(--solary-border)]"
            >
              <div>
                <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-[0.06em] uppercase">
                  <div className="flex items-center gap-2 text-[var(--solary-ink-3)]">
                    <span className="border border-[var(--solary-border)] bg-[var(--solary-ground)] px-1.5 py-0.2 font-bold text-[var(--solary-ink-2)]">
                      {item.category === "funding"
                        ? "CARRY"
                        : item.category === "prediction"
                          ? "ODDS"
                          : "NEWS"}
                    </span>
                    <span className="font-semibold text-[var(--solary-ink-2)]">{item.source}</span>
                    <span>· {formatRelativeTime(item.publishedAtIso, copy.intel)}</span>
                  </div>

                  {item.matchesPortfolio && (
                    <span className="font-bold text-[var(--solary-accent)]">
                      ● {copy.intel.matchingBadge}
                    </span>
                  )}
                </div>

                <h2 className="mt-2.5 text-sm font-bold leading-snug text-[var(--solary-ink)]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--solary-ink-2)]">
                  {item.summary}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--solary-divider)] pt-3">
                <div className="font-mono-num flex flex-wrap items-center gap-1.5">
                  {item.metricBadge && (
                    <span
                      className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${impactTone(item.impact)}`}
                    >
                      {item.metricBadge}
                    </span>
                  )}
                  {item.assets.slice(0, 3).map((asset) => (
                    <span
                      key={asset}
                      className="bg-[var(--solary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--solary-ink-2)]"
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
                    className="font-mono-num inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.08em] text-[var(--solary-ink)] uppercase hover:text-[var(--solary-accent)]"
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
