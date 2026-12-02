import { PublicKey } from "@solana/web3.js";

export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export const NATIVE_SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const JUPUSD_MINT = "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD";
export const WBTC_MINT = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";
export const WETH_MINT = "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs";
export const JLP_MINT = "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4";
export const JITOSOL_MINT = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
export const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
export const WORLD_CASH_MINT = "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH";

export const KNOWN_MINTS: Record<string, { symbol: string; isStablecoin: boolean }> = {
  [NATIVE_SOL_MINT]: { symbol: "SOL", isStablecoin: false },
  [USDC_MINT]: { symbol: "USDC", isStablecoin: true },
  [USDT_MINT]: { symbol: "USDT", isStablecoin: true },
  [JUPUSD_MINT]: { symbol: "JupUSD", isStablecoin: true },
  [WORLD_CASH_MINT]: { symbol: "CASH", isStablecoin: true },
  [WBTC_MINT]: { symbol: "BTC", isStablecoin: false },
  [WETH_MINT]: { symbol: "ETH", isStablecoin: false },
  [JLP_MINT]: { symbol: "JLP", isStablecoin: false },
  [JITOSOL_MINT]: { symbol: "JitoSOL", isStablecoin: false },
  [MSOL_MINT]: { symbol: "mSOL", isStablecoin: false },
};

export const JUPITER_PERP_MARKETS: ReadonlyArray<{ asset: string; mint: string }> = [
  { asset: "SOL", mint: NATIVE_SOL_MINT },
  { asset: "BTC", mint: WBTC_MINT },
  { asset: "ETH", mint: WETH_MINT },
];

export const PHOENIX_TRACKED_ASSETS = ["SOL", "BTC", "ETH"] as const;

export interface DemoWalletPreset {
  id: "hybrid" | "perp" | "prediction";
  label: string;
  description: string;
  wallets: string[];
}

/**
 * Curated live Solana Mainnet addresses discovered on-chain for 1-tap watch-only demos.
 * Hybrid bundles a real Jupiter Perps wallet + a real Prediction Markets wallet to
 * showcase Solary's multi-wallet Finary-style aggregation on live Mainnet data.
 */
export const LIVE_DEMO_PRESETS: readonly DemoWalletPreset[] = [
  {
    id: "hybrid",
    label: "Hybrid Portfolio",
    description: "2 live Mainnet wallets (Perps + Predictions)",
    wallets: [
      "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6",
      "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P",
    ],
  },
  {
    id: "perp",
    label: "Perp Trader",
    description: "Live Jupiter Perps Mainnet wallet",
    wallets: ["Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6"],
  },
  {
    id: "prediction",
    label: "Prediction Whale",
    description: "Live multi-event Prediction wallet",
    wallets: ["4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P"],
  },
];
