# Solary

**Wealth & Risk Intelligence for Solana Perpetuals and Prediction Markets.**

Solary brings the calm, modular clarity of modern wealth apps (Finary / Robinhood Light) to active Solana traders who hold Spot, Perpetual Futures (**Jupiter Perps**, **Phoenix Perps**), and Binary Prediction Markets (**Jupiter Prediction / Polymarket / Kalshi**, **World.xyz**) across one or multiple wallets.

> Built for the **Solana Perps and Prediction Markets Hackathon** (Dec 1–8, 2026) — powered by **OrbitFlare Mainnet RPC**, **Phoenix Rise SDK (`@ellipsis-labs/rise`)**, **Jupiter Perps & Prediction APIs**, **World.xyz**, and **Solflare / Phantom** Wallet Standard.

---

## Why Solary?

Existing Solana portfolio trackers are passive balance mirrors. Active derivatives and prediction market users hit four costly blind spots every day:

1. **Hidden Perp Carry Bleed:** Jupiter Perps open/close fees scale on leveraged notional size and borrow fees accumulate silently until close. Solary audits live carry cost in **$/day, $/yr, and % APR**, calculates your **True Breakeven Price**, shows your **Fee Runway** (days until fees drain margin if price stays flat), and compares live carry against **Phoenix Perps** including exact **Switch Payback Days**.
2. **Distorted Prediction Market PnL:** Unredeemed expired losses disappear from naive dashboards, while gross payouts are confused with net profits. Solary reconciles **100% of True Net Worth** (`Spot & Cash + Perp Equity + Prediction Mark + Resting Orders`), separates **Cost Basis / Gross Payout / Max Net Profit**, measures **Market Spread**, and tracks every upcoming expiry in a **Resolution Calendar**.
3. **Cross-Protocol Exposure Blindness:** Holding spot SOL + Long SOL-PERP + a crypto binary bet stacks correlated risk that no single DEX sees. Solary calculates signed **Net Delta** across all assets and detects cross-protocol overlaps.
4. **Honest, Non-Custodial Protection in One Tap:** Instead of one-size-fits-all dashboards, traders toggle their own KPIs and risk guardrails in **Playbook**, stress-test price shocks + flat-market carry + `YES / NO` event outcomes in **Simulate**, and execute **non-custodial** hedges directly on-chain:
   - **Event Insurance** via **Jupiter Prediction API** (`/prediction/v1/orders` with auto `USDC → JupUSD` fallback)
   - **Linear Delta Hedge / Venue Switch** via **Phoenix Perps** (`@ellipsis-labs/rise`)
   - **Pre-flight simulation & broadcast** through **OrbitFlare Mainnet RPC**, signed strictly in **Solflare or Phantom**.

---

## Architecture

```
Mobile-First PWA / Desktop 2-Column Client (Next.js 15 + React 19 + Tailwind v4)
  ├── Portfolio Home (100% Reconciled Net Worth, Verdict Row, Modular KPIs, Holdings)
  ├── Position Detail Sheet (Mark, True Breakeven, Carry APR, Runway, Phoenix Savings)
  ├── Simulate (Live $ Price Shocks, +30d Flat-Market Bleed, YES/NO Toggles, Calendar)
  ├── Playbook (3 Auto-Detected Smart Presets, 10 Toggleable KPIs, 5 Hedge Rules)
  └── Protect Sheet (Before/After Curve or Binary Payoff Table, Slide-to-Confirm, Receipt Card)
        │
        ▼ (Server-Side BFF — Zero Client Secret Exposure, Single-Flight TTL Cache)
  Next.js API Routes (Vercel fra1 Frankfurt)
  ├── GET  /api/portfolio           → Multi-wallet aggregation (1–5 wallets, 15s TTL)
  ├── GET  /api/rates               → Live Jupiter Borrow vs Phoenix Funding (30s TTL)
  ├── GET  /api/prediction-markets  → Live open crypto/event catalog & spreads (60s TTL)
  ├── POST /api/hedge/build         → Unsigned tx builder + OrbitFlare pre-flight simulation
  └── POST /api/hedge/submit        → Signed tx broadcast & confirmation via OrbitFlare RPC
        │
        ▼
  Solana Mainnet
  ├── OrbitFlare RPC (Frankfurt, 50 RPS Developer Plan)
  ├── Phoenix Perps (@ellipsis-labs/rise + perp-api.phoenix.trade)
  ├── Jupiter Perps (perps-api.jup.ag/v1) & Price API v3
  ├── Jupiter Prediction API (api.jup.ag/prediction/v1)
  └── World.xyz (SPL / Token-2022 self-custodial outcome tokens)
```

---

## 12-Formula Pure Quantitative Engine (`src/lib/quant/`)

All financial calculations live in pure, deterministic TypeScript functions covered by **26 Vitest unit & UI tests**:

1. **100% Reconciled True Net Worth**, Available Cash & Locked Capital
2. **Effective Portfolio Leverage** & Margin Utilization Ratio
3. **Signed Multi-Asset Net Delta** (`Spot + Perps + Correlated Predictions`) + Cross-Protocol Overlap Detection
4. **Diversification Score (/100)** (HHI across independent risk buckets with overlap penalty)
5. **Signed Carry Rate & Daily / Annual Bleed** (supports both fee-paying borrow and funding-earning shorts/longs)
6. **True Breakeven Price** (net of accrued carry + notional open/close fees)
7. **Signed Distance to Liquidation** (`-` for Longs, `+` for Shorts) & **Exact Margin Top-Up to 25% Buffer**
8. **Fee Runway (Time-to-Zero)** in flat markets
9. **Venue Carry Arbitrage** (Jupiter Borrow vs Phoenix Funding monthly savings & **Switch Payback Days**)
10. **Honest Prediction Analytics** (True PnL incl. unredeemed expired losses, Cost / Gross Payout / Max Net Profit, Risk/Reward, Market Spread)
11. **Multi-Factor Stress-Test Engine** (asset shocks, flat-market carry horizon, binary `YES/NO` outcomes, linear perp hedge vs binary insurance vs margin top-up)
12. **Contextual Playbook & Hedge Sizing** (3 distinct honest mechanics: _Margin Top-Up_, _Linear Phoenix Delta Hedge_, _Binary Event Insurance_)

---

## Local Development

### Prerequisites

- Node.js 22+ and `pnpm`
- [OrbitFlare](https://orbitflare.com) Mainnet RPC URL (`?api_key=...`)
- [Jupiter Developer Portal](https://portal.jup.ag) API key

### Setup

```bash
pnpm install
cp .env.example .env.local
# Fill ORBITFLARE_RPC_URL and JUPITER_API_KEY in .env.local
pnpm dev
```

### Verification

```bash
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

### Deploy to Vercel

`vercel.json` is pre-configured for **`fra1` (Frankfurt)** to sit directly next to OrbitFlare's Frankfurt Solana RPC cluster. Add `ORBITFLARE_RPC_URL`, `JUPITER_API_KEY`, and `PHOENIX_API_URL` as encrypted Vercel environment variables.

---

## Acknowledgments

Built with infrastructure support from **OrbitFlare** (Developer RPC plan), **Phoenix** (`@ellipsis-labs/rise`), **Jupiter** (Perps, Prediction & Price APIs), **World.xyz**, and **Solflare / Phantom** Wallet Standard.
