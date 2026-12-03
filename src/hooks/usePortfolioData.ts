"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { analyzePortfolio, evaluatePlaybook } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import type { AggregatedPortfolioResponse } from "@/services/solana/aggregator";
import type { PredictionCatalogMarket } from "@/services/solana/jupiterPrediction";
import { useWorkspaceStore } from "@/stores/workspaceStore";

async function fetchPortfolioApi(url: string): Promise<AggregatedPortfolioResponse> {
  const res = await fetch(url);
  const body = (await res.json().catch(() => null)) as
    (AggregatedPortfolioResponse & { error?: string }) | null;
  if (!res.ok || !body) {
    throw new Error(body?.error || `Portfolio API error (${res.status})`);
  }
  return body;
}

async function fetchPredictionCatalogApi(): Promise<PredictionCatalogMarket[]> {
  const res = await fetch("/api/prediction-markets?category=crypto&events=25&limit=500");
  if (!res.ok) return [];
  const body = (await res.json()) as { markets?: PredictionCatalogMarket[] };
  return body.markets ?? [];
}

/**
 * Loads live Mainnet portfolio data (from connected wallet, watch-only wallets, or curated
 * live demo presets), computes full 12-formula analytics and Playbook hedge plans, and
 * auto-syncs the recommended Smart Preset when switching wallet types.
 */
export function usePortfolioData() {
  const { publicKey } = useWallet();
  const connectedAddress = publicKey?.toBase58() ?? null;

  const walletMode = useWorkspaceStore((s) => s.walletMode);
  const activeDemoPreset = useWorkspaceStore((s) => s.activeDemoPreset);
  const watchWallets = useWorkspaceStore((s) => s.watchWallets);
  const config = useWorkspaceStore((s) => s.config);
  const syncRecommendedPreset = useWorkspaceStore((s) => s.syncRecommendedPreset);

  const queryTarget = useMemo(() => {
    if (walletMode === "showcase") {
      return { key: "showcase", url: null, isLive: false, isWatchOnly: true };
    }
    if (walletMode === "connected" && connectedAddress) {
      return {
        key: `connected:${connectedAddress}`,
        url: `/api/portfolio?wallets=${encodeURIComponent(connectedAddress)}`,
        isLive: true,
        isWatchOnly: false,
      };
    }
    if (walletMode === "watch" && watchWallets.length > 0) {
      return {
        key: `watch:${watchWallets.join(",")}`,
        url: `/api/portfolio?wallets=${encodeURIComponent(watchWallets.join(","))}`,
        isLive: true,
        isWatchOnly: true,
      };
    }
    return {
      key: `preset:${activeDemoPreset}`,
      url: `/api/portfolio?preset=${encodeURIComponent(activeDemoPreset)}`,
      isLive: true,
      isWatchOnly: true,
    };
  }, [walletMode, connectedAddress, watchWallets, activeDemoPreset]);

  const portfolioQuery = useQuery<AggregatedPortfolioResponse>({
    queryKey: ["solary-portfolio", queryTarget.key],
    queryFn: async () => {
      if (!queryTarget.url) {
        return {
          snapshot: buildShowcaseSnapshot(),
          warnings: [],
          rpcProvider: "orbitflare",
        };
      }
      return fetchPortfolioApi(queryTarget.url);
    },
    staleTime: 15_000,
    refetchInterval: queryTarget.isLive ? 30_000 : false,
    retry: 1,
  });

  const catalogQuery = useQuery<PredictionCatalogMarket[]>({
    queryKey: ["solary-prediction-catalog"],
    queryFn: fetchPredictionCatalogApi,
    staleTime: 60_000,
  });

  const snapshot = portfolioQuery.data?.snapshot ?? null;
  const catalog = catalogQuery.data ?? [];

  const analytics = useMemo(() => {
    if (!snapshot) return null;
    return analyzePortfolio(snapshot);
  }, [snapshot]);

  const recommendations = useMemo(() => {
    if (!analytics) return [];
    return evaluatePlaybook(analytics, config, catalog, snapshot);
  }, [analytics, config, catalog, snapshot]);

  useEffect(() => {
    if (analytics) {
      syncRecommendedPreset(analytics.recommendedPreset);
    }
  }, [analytics, syncRecommendedPreset]);

  return {
    snapshot,
    analytics,
    recommendations,
    catalog,
    warnings: portfolioQuery.data?.warnings ?? [],
    isLoading: portfolioQuery.isLoading,
    isFetching: portfolioQuery.isFetching,
    error: portfolioQuery.error instanceof Error ? portfolioQuery.error.message : null,
    refetch: portfolioQuery.refetch,
    isLiveMainnet: queryTarget.isLive,
    isWatchOnly: queryTarget.isWatchOnly,
    connectedAddress,
  };
}
