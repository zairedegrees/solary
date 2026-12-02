"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { IntelFeedResponse } from "@/types/intel";

/**
 * Loads the live portfolio-aware Intel Feed from `/api/intel`, prioritizing
 * carry spreads, prediction catalysts, and crypto news that match held assets.
 *
 * @param heldAssets - Normalized ticker symbols held in the active portfolio.
 * @returns TanStack Query result for `IntelFeedResponse`.
 */
export function useIntelFeed(heldAssets: string[]) {
  const normalizedKey = useMemo(() => {
    const unique = Array.from(
      new Set(
        heldAssets.map((a) => a.trim().toUpperCase()).filter((a) => a.length >= 2 && a.length <= 12)
      )
    ).sort();
    return unique.join(",");
  }, [heldAssets]);

  return useQuery<IntelFeedResponse>({
    queryKey: ["solary-intel-feed", normalizedKey],
    queryFn: async () => {
      const qs = normalizedKey ? `?assets=${encodeURIComponent(normalizedKey)}` : "";
      const response = await fetch(`/api/intel${qs}`);
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? `Intel feed error (${response.status})`);
      }
      return (await response.json()) as IntelFeedResponse;
    },
    staleTime: 120_000,
    refetchInterval: 180_000,
    retry: 1,
  });
}
