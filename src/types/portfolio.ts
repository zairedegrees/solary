/**
 * Core normalized domain types for Solary.
 * Every protocol connector maps raw on-chain/REST data into these types so the
 * quant engine, modular KPIs, and UI stay completely protocol-agnostic.
 */

export type PerpVenue = "jupiter" | "phoenix";
export type PredictionVenue = "jupiter-prediction" | "world";
export type PositionSide = "LONG" | "SHORT";
export type PredictionOutcome = "YES" | "NO";
export type PredictionStatus = "open" | "claimable" | "expired_unredeemed" | "resolved";
export type SmartPresetId = "wealth" | "perp" | "prediction" | "custom";

export interface SpotAsset {
  walletAddress: string;
  mint: string;
  symbol: string;
  amount: number;
  priceUsd: number;
  valueUsd: number;
  isStablecoin: boolean;
  isUnpriced?: boolean;
  /** SOL price on liquid-staking rows (JitoSOL, mSOL). */
  underlyingPriceUsd?: number;
}

export interface PerpPosition {
  id: string;
  walletAddress: string;
  venue: PerpVenue;
  market: string;
  asset: string;
  side: PositionSide;
  sizeUsd: number;
  collateralUsd: number;
  entryPrice: number;
  markPrice: number;
  liquidationPrice: number;
  unrealizedPnlUsd: number;
  /** Positive = fee paid by trader; negative = funding earned by trader. */
  accruedFeeUsd: number;
  openCloseFeeEstUsd: number;
  /** Positive = cost per hour (e.g. borrow/funding paid); negative = funding earned. */
  hourlyCarryRate: number;
  maintenanceMarginUsd: number;
}

export interface PredictionPosition {
  id: string;
  walletAddress: string;
  venue: PredictionVenue;
  marketId: string;
  question: string;
  category: string;
  outcome: PredictionOutcome;
  shares: number;
  avgEntryPrice: number;
  markPrice: number;
  yesAsk?: number;
  noAsk?: number;
  resolutionDateIso: string | null;
  status: PredictionStatus;
  /** True once the market result matches the side held. */
  won?: boolean;
  correlatedAsset?: string;
  /** Directional correlation sign (+1 if YES benefits from asset price up, -1 if inverse). */
  correlationBeta?: -1 | 0 | 1;
}

export interface RestingOrder {
  id: string;
  walletAddress: string;
  venue: PerpVenue | PredictionVenue;
  label: string;
  lockedUsd: number;
}

export interface VenueCarryRate {
  venue: PerpVenue;
  asset: string;
  side: PositionSide;
  /** Hourly carry rate (positive = paid by trader, negative = received). */
  hourlyRate: number;
  takerFeeBps: number;
}

export interface PortfolioSnapshot {
  wallets: string[];
  isDemo: boolean;
  timestampIso: string;
  spotAssets: SpotAsset[];
  perpPositions: PerpPosition[];
  predictionPositions: PredictionPosition[];
  restingOrders: RestingOrder[];
  venueRates: VenueCarryRate[];
}

export type KpiId =
  | "dailyBleed"
  | "closestLiq"
  | "var95"
  | "freeCash"
  | "lockedCapital"
  | "netDelta"
  | "feeRunway"
  | "diversification"
  | "predictionTruePnl"
  | "nextResolution"
  | "effectiveLeverage";

export type HedgeRuleId =
  | "liquidationGuard"
  | "varCapGuard"
  | "feeBleedGuard"
  | "eventConcentrationGuard"
  | "resolutionCountdownGuard"
  | "deltaNeutralizer";

export interface PortfolioVaRMetrics {
  /** Positive USD loss at the 95% confidence level over 24h (1-in-20 worst day). */
  var95Usd24h: number;
  /** 24h 95% VaR expressed as % of True Net Worth. */
  var95PctNw: number;
  /** Conditional VaR / Expected Shortfall (average loss in the worst 5% tail). */
  cvar95Usd24h: number;
  /** Standalone 24h 95% VaR of Spot + Perps (with liquidation loss cap). */
  cryptoVar95Usd: number;
  /** Standalone 24h 95% VaR of open Prediction Markets. */
  predictionVar95Usd: number;
  /** Cross-bucket risk reduction from imperfect correlation (USD). */
  diversificationBenefitUsd: number;
  confidencePct: 95;
  horizonHours: 24;
  scenarioCount: number;
}

export interface HedgeRuleConfig {
  id: HedgeRuleId;
  enabled: boolean;
  threshold: number;
}

export interface WorkspaceConfig {
  activePreset: SmartPresetId;
  enabledKpis: KpiId[];
  hedgeRules: Record<HedgeRuleId, HedgeRuleConfig>;
}

// POURQUOI: Séparation stricte des 3 mécaniques de protection (identifiée lors des
// tests personas) afin de ne jamais confondre un Margin Top-Up, un Delta Hedge
// linéaire Phoenix et une Event Insurance binaire.
export type HedgeActionKind =
  | "margin_topup"
  | "phoenix_delta_hedge"
  | "phoenix_venue_switch"
  | "event_insurance"
  | "prediction_take_profit";

export interface HedgeRecommendation {
  id: string;
  ruleId: HedgeRuleId;
  kind: HedgeActionKind;
  targetPositionId?: string;
  severity: "critical" | "warning" | "info";
  venue: PerpVenue | PredictionVenue;
  title: string;
  plainSummary: string;
  /** Upfront fee or binary premium paid (USD). */
  upfrontCostUsd: number;
  /** Margin/collateral locked on-chain for linear perps (USD). */
  collateralRequiredUsd: number;
  /** Expected downside offset in stress scenario (USD). */
  projectedProtectionUsd: number;
  /** Explicitly states whether this action prevents perp liquidation. */
  preventsLiquidation: boolean;
}
