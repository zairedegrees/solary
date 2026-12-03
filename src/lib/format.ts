/**
 * Consistent US-locale financial formatting utilities for Solary.
 * Always produces clean, tabular-friendly figures without mixed locale separators.
 */

export function formatUsdExact(rawValue: number, signed = false): string {
  const value = Math.abs(rawValue) < 0.005 ? 0 : rawValue;
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (signed) {
    return `${value >= 0 ? "+" : "-"}$${formatted}`;
  }
  return `${value < 0 ? "-" : ""}$${formatted}`;
}

export function formatUsdCompact(rawValue: number, signed = false): string {
  const value = Math.abs(rawValue) < 0.005 ? 0 : rawValue;
  const abs = Math.abs(value);
  let body: string;
  if (abs >= 1_000_000) {
    body = `${(abs / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 10_000) {
    body = `${(abs / 1_000).toFixed(1)}k`;
  } else if (abs >= 1_000) {
    body = Math.round(abs).toLocaleString("en-US");
  } else if (abs >= 10) {
    body = abs.toFixed(0);
  } else {
    body = abs.toFixed(2);
  }

  if (signed) {
    return `${value >= 0 ? "+" : "-"}$${body}`;
  }
  return `${value < 0 ? "-" : ""}$${body}`;
}

export function formatPrice(price: number): string {
  if (price >= 1_000) {
    return `$${price.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  if (price >= 1) {
    return `$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${price.toFixed(2)}`;
}

export function formatSignedPct(rawPct: number, decimals = 1): string {
  const pct = Math.abs(rawPct) < 0.5 / 10 ** decimals ? 0 : rawPct;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(decimals)}%`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "No expiry";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "No expiry";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
