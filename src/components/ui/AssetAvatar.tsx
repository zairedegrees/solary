"use client";

import { Flame, Globe, Landmark, Scale, Target, Trophy } from "lucide-react";

interface AssetAvatarProps {
  /** Ticker or market symbol (e.g. "SOL-PERP", "BTC", "JupUSD", "USDT", or "PRED"). */
  symbol: string;
  /** Asset category used to pick specialized iconography. */
  kind?: "spot" | "perp" | "prediction";
  /** Optional prediction market question used to select authentic crypto/macro/sports iconography. */
  question?: string;
  /** Optional protocol micro-badge rendered in the bottom-right corner. */
  venue?: "jupiter" | "jupiter-prediction" | "phoenix" | "world";
  /** Dim styling for expired / settled prediction tickets. */
  muted?: boolean;
  size?: "sm" | "md";
}

interface TokenAssetSpec {
  src: string;
  paddedDark?: boolean;
}

const OFFICIAL_TOKEN_ASSETS: Record<string, TokenAssetSpec> = {
  SOL: { src: "/tokens/sol.svg", paddedDark: true },
  BTC: { src: "/tokens/btc.svg" },
  WBTC: { src: "/tokens/btc.svg" },
  CBBTC: { src: "/tokens/btc.svg" },
  ETH: { src: "/tokens/eth.svg" },
  WETH: { src: "/tokens/eth.svg" },
  USDC: { src: "/tokens/usdc.svg" },
  USDT: { src: "/tokens/usdt.svg" },
  JUPUSD: { src: "/tokens/jupusd.png" },
  JUP: { src: "/tokens/jup.png" },
  JLP: { src: "/tokens/jlp.png" },
  JITOSOL: { src: "/tokens/jitosol.png" },
  MSOL: { src: "/tokens/msol.png" },
};

function cleanTicker(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/-PERP$/i, "")
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

function detectPredictionAsset(question?: string): string | null {
  if (!question) return null;
  if (/\b(SOL|SOLANA)\b/i.test(question)) return "SOL";
  if (/\b(BTC|BITCOIN)\b/i.test(question)) return "BTC";
  if (/\b(ETH|ETHEREUM)\b/i.test(question)) return "ETH";
  return null;
}

function detectPredictionCategory(question?: string): "macro" | "politics" | "sports" | "general" {
  if (!question) return "general";
  if (/\b(FED|FOMC|CPI|INFLATION|RATE|CUTS|BPS|GDP|ETF|SEC|TREASURY)\b/i.test(question)) {
    return "macro";
  }
  if (/\b(MINISTER|PRESIDENT|ELECTION|SENATE|CONGRESS|PARLIAMENT|TRUMP|SPAIN)\b/i.test(question)) {
    return "politics";
  }
  if (/\b(DOTA|COUNTER-STRIKE|CS2|BO3|DOUBLES|MAJOR|LEAGUE|OPEN|VS\.?)\b/i.test(question)) {
    return "sports";
  }
  return "general";
}

/**
 * Official Token & Protocol Avatar:
 * Renders authentic self-hosted brand logos from `/public/tokens/*` (Solana, Bitcoin, USDC,
 * Tether USDT, Ethereum, Jupiter JupUSD/JUP/JLP, JitoSOL, mSOL) and real protocol corner badges.
 */
export function AssetAvatar({
  symbol,
  kind = "spot",
  question,
  venue,
  muted = false,
  size = "md",
}: AssetAvatarProps) {
  const dimClass = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  const iconClass = size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]";

  const renderOfficialImage = (spec: TokenAssetSpec, alt: string) => {
    if (spec.paddedDark) {
      return (
        <span
          className={`flex ${dimClass} items-center justify-center overflow-hidden rounded-full bg-[#0B0F19] p-2 ring-1 ring-black/5 ${
            muted ? "opacity-55 grayscale" : ""
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={spec.src} alt={alt} className="h-full w-full object-contain" />
        </span>
      );
    }

    return (
      <span
        className={`flex ${dimClass} items-center justify-center overflow-hidden rounded-full bg-[var(--solary-soft)] ring-1 ring-black/5 ${
          muted ? "opacity-55 grayscale" : ""
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={spec.src} alt={alt} className="h-full w-full object-cover" />
      </span>
    );
  };

  const renderCore = () => {
    if (kind === "prediction") {
      const cryptoRef = detectPredictionAsset(question);
      if (cryptoRef && OFFICIAL_TOKEN_ASSETS[cryptoRef]) {
        return renderOfficialImage(OFFICIAL_TOKEN_ASSETS[cryptoRef], cryptoRef);
      }

      const category = detectPredictionCategory(question);
      const Icon =
        category === "macro"
          ? Landmark
          : category === "politics"
            ? Scale
            : category === "sports"
              ? Trophy
              : Target;

      const palette = muted
        ? "bg-[var(--solary-soft)] text-[var(--solary-ink-3)]"
        : category === "macro"
          ? "bg-[#0F172A] text-[#93C5FD]"
          : category === "politics"
            ? "bg-[#1E293B] text-[#E2E8F0]"
            : category === "sports"
              ? "bg-[var(--solary-soft)] text-[var(--solary-ink-2)]"
              : "bg-[var(--solary-accent-soft)] text-[var(--solary-accent)]";

      return (
        <span className={`flex ${dimClass} items-center justify-center rounded-full ${palette}`}>
          <Icon className={iconClass} />
        </span>
      );
    }

    const ticker = cleanTicker(symbol);
    const spec = OFFICIAL_TOKEN_ASSETS[ticker];
    if (spec) {
      return renderOfficialImage(spec, ticker);
    }

    return (
      <span
        className={`font-display flex ${dimClass} items-center justify-center rounded-full bg-[var(--solary-soft)] text-xs font-bold text-[var(--solary-ink-2)]`}
      >
        {ticker.slice(0, 3) || "?"}
      </span>
    );
  };

  const renderVenueCorner = () => {
    if (venue === "jupiter" || venue === "jupiter-prediction") {
      return (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center overflow-hidden rounded-full bg-[#0E1722] ring-2 ring-[var(--solary-surface)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/tokens/jup.png" alt="Jupiter" className="h-full w-full object-cover" />
        </span>
      );
    }
    if (venue === "phoenix") {
      return (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0F172A] text-[#F97316] ring-2 ring-[var(--solary-surface)]">
          <Flame className="h-2.5 w-2.5 fill-current" />
        </span>
      );
    }
    if (venue === "world") {
      return (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0F172A] text-white ring-2 ring-[var(--solary-surface)]">
          <Globe className="h-2.5 w-2.5" />
        </span>
      );
    }
    return null;
  };

  return (
    <span className="relative inline-flex shrink-0" aria-hidden="true">
      {renderCore()}
      {renderVenueCorner()}
    </span>
  );
}
