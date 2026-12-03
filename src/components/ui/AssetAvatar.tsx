"use client";

interface AssetAvatarProps {
  /** Ticker or market symbol (e.g. "SOL-PERP", "BTC", "USDC", or "PRED"). */
  symbol: string;
  /** Asset category used to pick specialized iconography. */
  kind?: "spot" | "perp" | "prediction";
  /** Optional protocol micro-badge rendered in the bottom-right corner. */
  venue?: "jupiter" | "jupiter-prediction" | "phoenix" | "world";
  /** Dim styling for expired / settled prediction tickets. */
  muted?: boolean;
  size?: "sm" | "md";
}

function normalizeSymbol(raw: string): string {
  const upper = raw
    .toUpperCase()
    .replace(/-PERP$/i, "")
    .trim();
  if (upper === "JITOSOL" || upper === "MSOL" || upper === "BSOL") return "SOL";
  if (upper === "WBTC" || upper === "CBBTC") return "BTC";
  if (upper === "WETH") return "ETH";
  if (upper === "JUPUSD" || upper === "USDT" || upper === "PYUSD") return "USDC";
  return upper;
}

/**
 * Crisp Neo-Bank circular asset & protocol avatar (Revolut / Phantom / Coinbase style).
 * Replaces plain-text rows with unmistakable coin emblems and subtle venue corner badges.
 */
export function AssetAvatar({
  symbol,
  kind = "spot",
  venue,
  muted = false,
  size = "md",
}: AssetAvatarProps) {
  const base = normalizeSymbol(symbol);
  const dimClass = size === "sm" ? "h-8 w-8" : "h-10 w-10";

  const renderCore = () => {
    if (kind === "prediction") {
      return (
        <span
          className={`flex ${dimClass} items-center justify-center rounded-full ${
            muted
              ? "bg-[var(--solary-soft)] text-[var(--solary-ink-3)]"
              : "bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white"
          }`}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 16L9.5 10.5L13.5 14.5L20 7.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 7.5H20V12"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      );
    }

    if (base === "SOL") {
      return (
        <span className={`flex ${dimClass} items-center justify-center rounded-full bg-[#0B0F19]`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <defs>
              <linearGradient
                id="solGradA"
                x1="4"
                y1="5"
                x2="20"
                y2="19"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#00FFA3" />
                <stop offset="55%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#818CF8" />
              </linearGradient>
            </defs>
            <path d="M6.2 8.2L8 6.4H18.4L16.6 8.2H6.2Z" fill="url(#solGradA)" />
            <path d="M6.2 17.6L8 15.8H18.4L16.6 17.6H6.2Z" fill="url(#solGradA)" />
            <path d="M18.4 12.9L16.6 11.1H6.2L8 12.9H18.4Z" fill="url(#solGradA)" />
          </svg>
        </span>
      );
    }

    if (base === "BTC") {
      return (
        <span
          className={`flex ${dimClass} items-center justify-center rounded-full bg-[#F7931A] text-white`}
        >
          <span className="text-[16px] font-bold leading-none">₿</span>
        </span>
      );
    }

    if (base === "USDC") {
      return (
        <span
          className={`flex ${dimClass} items-center justify-center rounded-full bg-[#2775CA] text-white`}
        >
          <span className="text-[15px] font-bold leading-none">$</span>
        </span>
      );
    }

    if (base === "ETH") {
      return (
        <span
          className={`flex ${dimClass} items-center justify-center rounded-full bg-[#627EEA] text-white`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2.5L6.5 12L12 15.3L17.5 12L12 2.5Z" opacity="0.95" />
            <path d="M12 16.8L6.5 13.5L12 21.5L17.5 13.5L12 16.8Z" opacity="0.72" />
          </svg>
        </span>
      );
    }

    return (
      <span
        className={`flex ${dimClass} items-center justify-center rounded-full bg-[var(--solary-soft)] text-xs font-bold text-[var(--solary-ink)]`}
      >
        {base.slice(0, 3)}
      </span>
    );
  };

  const venueBadge =
    venue === "jupiter" || venue === "jupiter-prediction"
      ? { bg: "bg-[#10B981]", label: "J" }
      : venue === "phoenix"
        ? { bg: "bg-[#2563EB]", label: "P" }
        : venue === "world"
          ? { bg: "bg-[#0F172A]", label: "W" }
          : null;

  return (
    <span className="relative inline-flex shrink-0" aria-hidden="true">
      {renderCore()}
      {venueBadge && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[var(--solary-surface)] text-[8px] font-bold text-white ${venueBadge.bg}`}
        >
          {venueBadge.label}
        </span>
      )}
    </span>
  );
}
