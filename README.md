# Solary

**See where your Solana risk is stacked across perps and prediction markets, then sign the hedge.**

**Live demo:** https://solary-app-dun.vercel.app

Solary reads a trader's Jupiter Perps, Phoenix Perps and Jupiter Prediction positions, with spot, across up to 5 wallets. It shows the liquidation, carry and net-delta risk they add up to, then builds the hedge as a transaction: a Phoenix perp order or a Jupiter Prediction contract, simulated on mainnet first and signed by the user's own wallet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/portfolio-dark.png">
  <img src="docs/screens/portfolio-light.png" alt="Solary on the Showcase portfolio (sample data)">
</picture>

**▶ [Watch the 2-minute demo](https://cdn.jsdelivr.net/gh/zairedegrees/solary@d49d83e/docs/media/solary-demo.mp4)** (plays in the browser, with sound) · [20-second teaser](https://cdn.jsdelivr.net/gh/zairedegrees/solary@d49d83e/docs/media/solary-teaser.mp4) · files in [`docs/media/`](docs/media)

<a href="https://cdn.jsdelivr.net/gh/zairedegrees/solary@d49d83e/docs/media/solary-demo.mp4"><img src="docs/media/solary-demo-preview.gif" alt="Demo preview: dragging the what-if curve, building a Phoenix hedge, stress-testing the book" width="100%"></a>

Built for the Solana Perps and Prediction Markets Hackathon.

## Try it

- **No wallet, no keys:** open the wallet menu and pick **Showcase**. It is a sample portfolio, labelled as such, with a position on every venue.
- **Live, watch-only:** the app opens on a preset of public mainnet wallets; two more presets and up to 5 pasted addresses are in the wallet menu.
- **Your own positions:** connect Solflare or Phantom. Only a connected wallet can sign.

## The flow

1. **Read.** One net worth across venues: spot, perp equity, prediction mark value and resting orders, with free cash apart from locked capital.
2. **Measure.** Per perp: carry per day and APR, breakeven after fees and carry, distance to liquidation. Across the book: net delta per asset over spot, perps and correlated bets, with 24h 95% VaR and CVaR.
3. **Hedge.** A rule that fires becomes a plan. The Protect sheet builds the transaction on the server, simulates it, shows the cost, and asks the wallet to sign. Three plans become transactions: Event Insurance, a counter-hedge on a held Jupiter Prediction market, and a Phoenix delta hedge with its account steps. Top-ups, venue switches and take-profits stay advice, with no sign control.

<p>
  <img src="docs/screens/protect-plan.png" alt="The Protect sheet on a Phoenix delta hedge" width="41%">
  <img src="docs/screens/simulate.png" alt="Simulate with SOL down 15%: the SOL perp is liquidated" width="41%">
  <img src="docs/screens/mobile-protect.png" alt="The Protect sheet on a phone" width="12%">
</p>

Every screen shows the Showcase portfolio (sample data).

Around that flow: a stress test (Simulate), a feed of carry spreads and headlines for the assets held (Intel), and the rules themselves (Playbook). Light and dark themes, English and French. The engine is documented in [docs/ENGINE.md](docs/ENGINE.md).

## Why Solana

- Perps on Jupiter and Phoenix and prediction markets on Jupiter Prediction and World are all traded from a Solana wallet, so one wallet holds the whole book and the same wallet can sign the hedge on another venue.
- Every transaction is simulated against mainnet before the wallet prompt; after a failed simulation the client stops before the prompt.
- Fees leave room for small hedges: the smallest Event Insurance order is $5, and a Phoenix order carries a fixed priority fee of 0.00006 SOL at its compute limit.

## What is live today

| Integration            | What works                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Jupiter Perps**      | Positions and borrow rates (SOL, BTC, ETH) read live. No order is built: a margin top-up is advice.                                                                                                                                                                                                                                              |
| **Jupiter Prediction** | Positions, resting orders and the open-market catalog read live. Event Insurance and a counter-hedge on a held market build the order from `POST /prediction/v1/orders`, simulate it and submit it for the user's signature.                                                                                                                     |
| **Phoenix Perps**      | Positions, resting orders, funding rates and account state read live through the Rise SDK. The delta hedge builds a market order, simulates it and submits it for the user's signature, for funded accounts only. A wallet without an account first gets Phoenix's builder-onboarding registration and a USDC deposit, each built and simulated. |
| **World**              | The connector reads World's documented `GET /api/v1/positions` with an API key. Without `WORLD_API_KEY` it makes no call and live views show no World position.                                                                                                                                                                                  |
| **OrbitFlare RPC**     | Every RPC call Solary makes: balances, blockhashes, simulations, broadcasts and confirmations.                                                                                                                                                                                                                                                   |
| **Jupiter Price v3**   | Spot prices, one batch per snapshot. If it fails, stablecoins stay at $1 and other known tokens show as unpriced.                                                                                                                                                                                                                                |
| **Solflare, Phantom**  | Connect and `signTransaction` through the Solana wallet adapter.                                                                                                                                                                                                                                                                                 |

Status:

- Builds and simulations run against mainnet. No transaction signed through Solary has landed on-chain yet: signing has run only in tests, with a mock wallet.
- Phoenix's team has confirmed that a wallet with `whitelisted: false` can register, and that `send-register-ixs` accepts the Lighthouse instructions some wallets append before signing, as long as they cost Phoenix's signer no lamports. Solary has exercised neither on-chain.
- None of the live presets holds a Phoenix position; the Showcase does.
- World has never run live: Solary has no API key yet. World positions appear only in the Showcase.
- Every market in the Jupiter Prediction catalog window Solary requested on 4 December 2026 came from Polymarket; no Kalshi market was seen.
- In French, plan titles and summaries stay in English: the engine generates them.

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

With no keys the app still starts: the live portfolio answers with setup guidance, and the Showcase portfolio loads from local sample data.

| Variable             | Needed | Used for                                                                                                                |
| -------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| `ORBITFLARE_RPC_URL` | yes    | Solana mainnet RPC: balances, simulation, broadcast. Built and run on OrbitFlare; the code only needs a mainnet RPC URL |
| `JUPITER_API_KEY`    | yes    | Jupiter Perps, Prediction and Price APIs                                                                                |
| `PHOENIX_API_URL`    | no     | Phoenix API base, default `https://perp-api.phoenix.trade`                                                              |
| `WORLD_API_KEY`      | no     | World positions; unset, the connector is off                                                                            |
| `SOLARY_ACCESS_CODE` | no     | Turns on the access gate                                                                                                |

Install, typecheck, tests and build need no variable. `vercel.json` pins the functions to `fra1` (Frankfurt).

## Verification

```bash
pnpm typecheck
pnpm test           # 277 Vitest tests in 28 files
pnpm format:check
pnpm build          # pages / and /unlock, 8 API routes, the middleware
```

## Acknowledgments

- **OrbitFlare**: the mainnet RPC (Developer plan) behind every RPC call Solary makes: balance reads, simulations, broadcasts and confirmations.
- **Phoenix**: the Rise SDK and the builder onboarding endpoints behind account creation in the Protect sheet.
- **Jupiter**: the Perps, Prediction and Price APIs.
- **World**: the documented positions API the World connector targets.
- **Solflare** and **Phantom**: the wallets Solary asks to sign.
- Open-source components: Next.js, React, `@solana/web3.js`, the Solana wallet adapter, `@ellipsis-labs/rise`, TanStack Query, Zustand, Zod, Recharts, Vaul, Motion, NumberFlow, Lucide, Tailwind CSS, Vitest, Testing Library. Fonts: DM Sans and JetBrains Mono (SIL OFL, self-hosted, licences in `src/app/fonts/`); Satoshi (ITF Free Font License) is served by the Fontshare API and is not redistributed in this repository.

## License

[MIT](LICENSE). The fonts keep their own licences, listed above.
