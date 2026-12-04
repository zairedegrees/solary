# Solary

Solary is a risk dashboard for Solana traders who hold spot tokens, perpetuals and prediction-market bets across several wallets. It values Jupiter Perps, Phoenix Perps and Jupiter Prediction positions in one net worth, measures carry, liquidation distance and cross-venue risk, and turns a risk alert into a hedge transaction that the user's own wallet signs.

Built for the Solana Perps and Prediction Markets Hackathon.

## Who it is for

A trader with perps on Jupiter or Phoenix and bets on Jupiter Prediction sees each venue on its own. Solary answers four questions in one screen:

- **What am I worth?** Spot + perp equity + prediction mark value + resting orders, with free cash shown apart from locked capital.
- **What does each perp cost me?** Carry per day and APR, breakeven after fees and carry, days until carry eats the margin, Jupiter borrow against Phoenix funding.
- **Where is my risk stacked?** Net delta per asset across spot, perps and correlated bets; 24h 95% VaR and CVaR.
- **What do I do about it?** The Playbook turns rules into hedge plans; the Protect sheet builds the transaction, simulates it and asks the wallet to sign.

The app opens on a live watch-only preset of public mainnet wallets. It also takes up to 5 pasted addresses, a connected Solflare or Phantom wallet, or a Showcase portfolio labelled as sample data. Four tabs (Portfolio, Simulate, Intel, Playbook), light and dark themes, English and French (plan titles and summaries, which the engine generates, stay in English).

## What works today

| Integration            | What works                                                                                                                                                                                                                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Jupiter Perps**      | Positions and borrow rates (SOL, BTC, ETH) read live. No order is built: a margin top-up is advice.                                                                                                                                                                                                                                                  |
| **Jupiter Prediction** | Positions, resting orders and the open-market catalog read live. Event Insurance and a counter-hedge on a held market build the order from `POST /prediction/v1/orders`, simulate it and submit it for the user's signature. Every market in the catalog window Solary requested on 4 December 2026 came from Polymarket; no Kalshi market was seen. |
| **Phoenix Perps**      | Positions, resting orders, funding rates and account state read live through the Rise SDK. The delta hedge builds a market order, simulates it and submits it for the user's signature, for funded accounts only. A wallet without an account first gets Phoenix's builder-onboarding registration and a USDC deposit, each built and simulated.     |
| **World**              | The connector reads World's documented `GET /api/v1/positions` with an API key. The key has been requested and has not arrived: without `WORLD_API_KEY` the connector makes no call and live views show no World position. World appears only in the Showcase portfolio, which the app labels as sample data.                                        |
| **OrbitFlare RPC**     | Every RPC call Solary makes: balances, blockhashes, simulations, broadcasts and confirmations.                                                                                                                                                                                                                                                       |
| **Jupiter Price v3**   | Spot prices, one batch per snapshot. If it fails, stablecoins stay at $1 and other known tokens show as unpriced.                                                                                                                                                                                                                                    |
| **Solflare, Phantom**  | Connect and `signTransaction` through the Solana wallet adapter.                                                                                                                                                                                                                                                                                     |

Builds and simulations run against mainnet. Signing has run only in tests, with a mock wallet; the repository holds no record of a transaction signed through Solary landing on-chain. Phoenix's team has confirmed two points about onboarding: a wallet with `whitelisted: false` can still register, and `send-register-ixs` accepts the Lighthouse instructions some wallets append before signing, as long as they cost Phoenix's signer no lamports. Solary has exercised neither on-chain: the first real registration signed in Solflare or Phantom is still to come. None of the live presets holds a Phoenix position; the Showcase does.

## Architecture

```
Browser: Next.js 15 App Router, React 19, Tailwind v4, TanStack Query, Zustand
  Portfolio, Simulate, Intel, Playbook tabs; Position and Protect sheets
  Solflare / Phantom wallet adapter: connects and signs, nothing else
        │  fetch /api/*  (no API key or RPC URL in the browser)
        ▼
Next.js middleware (rate limits, optional access gate) and route handlers
        ▼
OrbitFlare RPC · Jupiter Perps, Prediction, Price · Phoenix API (Rise SDK) · World API · RSS
```

| Route                                          | Does                                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `GET /api/portfolio?wallets=a,b` or `?preset=` | 1 to 5 wallets, all venues; a failing connector adds a warning and the rest loads                           |
| `GET /api/rates`                               | Jupiter borrow and Phoenix funding, SOL/BTC/ETH, long and short                                             |
| `GET /api/prediction-markets`                  | Open Jupiter Prediction markets with spread and inferred crypto direction                                   |
| `GET /api/intel?assets=SOL,BTC`                | Carry spreads, prediction catalysts and RSS headlines (CoinDesk, Decrypt, Cointelegraph)                    |
| `POST /api/hedge/build`                        | `event_insurance`, `phoenix_delta_hedge`, `phoenix_register`, `phoenix_deposit`: transaction and simulation |
| `POST /api/hedge/submit`                       | Broadcasts a wallet-signed transaction through OrbitFlare, waits up to 30 s for confirmation                |
| `GET`, `POST /api/hedge/phoenix-account`       | Phoenix account state; relays a signed registration to Phoenix                                              |
| `POST`, `DELETE /api/auth/unlock`              | Access cookie, when `SOLARY_ACCESS_CODE` is set                                                             |

Connectors and transaction builders live in `src/services/solana/`, the engine in `src/lib/quant/`, routes in `src/app/api/`, UI in `src/components/`.

## Quantitative engine (`src/lib/quant/`)

No network call and no `Math.random`; the clock is a parameter, so tests pin it.

- **Perps:** equity, ROE, leverage, signed carry ($/day, APR), breakeven after fees and carry, signed distance to liquidation, top-up to a 25% buffer, fee runway, Jupiter vs Phoenix carry with switch payback days.
- **Predictions:** cost basis, mark value, PnL, max payout, risk/reward, spread, days to resolution; a won ticket not yet claimed counts at its payout.
- **Exposure:** net delta per asset across spot, perps at mark and correlated bets (sensitivity `4p(1-p)`), cross-venue overlap, diversification score.
- **VaR:** 24h 95% VaR and CVaR over 2,048 deterministic scenarios (one crypto factor, correlation 0.78, plus a seeded draw per asset), perp loss capped at equity.
- **Stress test:** −30% to +30% shock per asset, 0 to 30 days of flat-market carry, YES/NO per bet, before/after curves for a hedge.
- **Playbook:** 11 toggleable KPIs, 6 hedge rules (liquidation, VaR cap, carry bleed, event concentration, resolution countdown, delta neutralizer), 3 smart presets (wealth, perp, prediction). Asset-level Event Insurance only picks an opposite-direction contract on the same asset, priced 0.05 to 0.45, closing 72 h or more out, and models no payout when the strike cannot be read from its title. A counter-hedge on a held Jupiter Prediction market buys the opposite side of that same market, with no price band or expiry filter. Those two Jupiter Prediction orders and the Phoenix delta hedge (with its account steps) are the only plans that become transactions; top-ups, venue switches and take-profits stay advice, and the Protect sheet offers no sign control for them.

## How transactions are kept safe

- **Keys stay on the server.** `ORBITFLARE_RPC_URL`, `JUPITER_API_KEY` and `WORLD_API_KEY` are read only in server code; no variable is `NEXT_PUBLIC_`, and neither the names nor the values appear in the built client bundle.
- **The server never signs.** No keypair exists in `src/`. The server builds or fetches the transaction, simulates it on OrbitFlare and returns compute units, the error if any, and the simulated SOL debit. Jupiter's order arrives with Jupiter's own signature; the user's slot stays empty until the wallet signs.
- **No signature after a failed simulation.** The client stops before the wallet prompt. On narrow screens the Protect sheet asks for a slide to confirm.
- **Submit takes signed transactions only.** `/api/hedge/submit` rejects a payload that is not a transaction carrying at least one signature, broadcasts with preflight on (which refuses a transaction the wallet did not sign), and answers "not confirmed" (HTTP 202) after 30 s. A Phoenix registration goes to Phoenix, which adds its onboarding signature and submits it.
- **Bounded Phoenix orders.** Size from Phoenix's mid on the server, a price limit at the SDK's default slippage, a 600,000 compute-unit limit, a fixed priority fee.
- **Nothing to sign without a real contract.** An insurance plan with no live market offers no button.
- **Edge limits.** Per-IP limits held in memory (unlock 5/min, submit 10/min, other hedge routes 30/min, other APIs 60/min); `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy`, `nosniff`. With `SOLARY_ACCESS_CODE` set, pages redirect to `/unlock` and other `/api/*` routes answer 401 without the HttpOnly HMAC cookie.

## Local development

Node.js 22 and pnpm (developed on Node 22.23 and pnpm 12.18).

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local   # then fill ORBITFLARE_RPC_URL and JUPITER_API_KEY
pnpm dev                     # http://localhost:3000
```

| Variable             | Needed | Used for                                                   |
| -------------------- | ------ | ---------------------------------------------------------- |
| `ORBITFLARE_RPC_URL` | yes    | Solana mainnet RPC: balances, simulation, broadcast        |
| `JUPITER_API_KEY`    | yes    | Jupiter Perps, Prediction and Price APIs                   |
| `PHOENIX_API_URL`    | no     | Phoenix API base, default `https://perp-api.phoenix.trade` |
| `WORLD_API_KEY`      | no     | World positions; unset, the connector is off               |
| `SOLARY_ACCESS_CODE` | no     | Turns on the access gate                                   |
| `ORBITFLARE_WS_URL`  | no     | Validated when set; no code opens a WebSocket yet          |

Install, typecheck, tests and build need no variable; reading mainnet needs the two required ones. `vercel.json` pins the functions to `fra1` (Frankfurt).

## Verification

```bash
pnpm typecheck
pnpm test           # 272 Vitest tests in 28 files
pnpm format:check
pnpm build          # pages / and /unlock, 8 API routes, the middleware
```

## Acknowledgments

- **OrbitFlare**: the mainnet RPC (Developer plan) behind every RPC call Solary makes: balance reads, simulations, broadcasts and confirmations.
- **Phoenix**: the Rise SDK and the builder onboarding endpoints behind account creation in the Protect sheet.
- **Jupiter**: the Perps, Prediction and Price APIs.
- **World**: the documented positions API the World connector targets.
- **Solflare** and **Phantom**: the wallets Solary asks to sign.
- Open-source components: Next.js, React, `@solana/web3.js`, the Solana wallet adapter, `@ellipsis-labs/rise`, TanStack Query, Zustand, Zod, Recharts, Vaul, Motion, NumberFlow, Lucide, Tailwind CSS, Vitest, Testing Library. Fonts: DM Sans and JetBrains Mono (SIL OFL, licences in `src/app/fonts/`), Satoshi (Fontshare).
