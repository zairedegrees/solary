# Quantitative engine (`src/lib/quant/`)

No network call and no `Math.random`; the clock is a parameter, so tests pin it.

- **Perps:** equity, ROE, leverage, signed carry ($/day, APR), breakeven after fees and carry, signed distance to liquidation, top-up to a 25% buffer, fee runway, Jupiter vs Phoenix carry with switch payback days.
- **Predictions:** cost basis, mark value, PnL, max payout, risk/reward, spread, days to resolution; a won ticket not yet claimed counts at its payout.
- **Exposure:** net delta per asset across spot, perps at mark and correlated bets (sensitivity `4p(1-p)`), cross-venue overlap, diversification score.
- **VaR:** 24h 95% VaR and CVaR over 2,048 deterministic scenarios (one crypto factor, correlation 0.78, plus a seeded draw per asset), perp loss capped at equity.
- **Stress test:** −30% to +30% shock per asset, 0 to 30 days of flat-market carry, YES/NO per bet, before/after curves for a hedge.
- **Playbook:** 11 toggleable KPIs, 6 hedge rules (liquidation, VaR cap, carry bleed, event concentration, resolution countdown, delta neutralizer), 3 smart presets (wealth, perp, prediction). Asset-level Event Insurance only picks an opposite-direction contract on the same asset, priced 0.05 to 0.45, closing 72 h or more out, and models no payout when the strike cannot be read from its title. A counter-hedge on a held Jupiter Prediction market buys the opposite side of that same market, with no price band or expiry filter. Those two Jupiter Prediction orders and the Phoenix delta hedge (with its account steps) are the only plans that become transactions; top-ups, venue switches and take-profits stay advice, and the Protect sheet offers no sign control for them.
