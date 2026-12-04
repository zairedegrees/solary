export type AppLocale = "en" | "fr";
export type AppTheme = "light" | "dark";

export interface SolaryCopy {
  nav: {
    portfolio: string;
    simulate: string;
    intel: string;
    playbook: string;
    portfolioTitle: string;
    simulateTitle: string;
    intelTitle: string;
    playbookTitle: string;
    tagline: string;
    rpcFooter: string;
    sampleBadge: string;
    liveDemoBadge: string;
    refreshAria: string;
    toggleThemeAria: string;
    toggleLocaleAria: string;
    close: string;
    primaryNavAria: string;
    mobileNavAria: string;
    footerBrand: string;
    footerSample: string;
    footerLive: string;
    footerConnected: string;
    footerUnavailable: string;
  };
  home: {
    totalNetWorth: string;
    perpsCount: (n: number) => string;
    openBetsCount: (n: number) => string;
    sampleData: string;
    liveMainnet: string;
    cash: string;
    spot: string;
    perps: string;
    predictions: string;
    orders: string;
    review: string;
    allGreen: string;
    yourKpis: string;
    customize: string;
    noKpisSelected: string;
    holdings: string;
    filterAll: string;
    filterPerps: string;
    filterBets: string;
    filterSpot: string;
    noPositions: string;
    otherAlerts: string;
    editPlaybook: string;
    intelPreviewTitle: string;
    intelPreviewEmpty: string;
    openFullFeed: string;
    forYourHoldings: string;
    long: string;
    short: string;
    liq: string;
    expired: string;
    claimable: string;
    maxNet: string;
    freeCash: string;
    spotToken: string;
    loadError: string;
    retry: string;
    unpriced: string;
    noHoldings: string;
    warningsNotice: (n: number) => string;
    protectedTag: string;
    walletsCount: (n: number) => string;
    atPrice: (price: string) => string;
    marketAt: (market: string, price: string) => string;
    stablecoins: (usd: string) => string;
    ofPortfolio: (pct: string) => string;
    overlap: (assets: string) => string;
    inclExpired: (usd: string) => string;
    openCount: (n: number) => string;
    marginUsed: (pct: string) => string;
    perDay: string;
    daySuffix: string;
    noLeveragedPerps: string;
    var24h: string;
    oddsPct: (pct: number) => string;
    markLabel: string;
    spotAndCash: string;
    horizonProtectedAria: string;
    horizonOverlayAria: string;
    horizonCurveAria: string;
  };
  kpi: {
    var95: { label: string; desc: string };
    dailyBleed: { label: string; desc: string };
    closestLiq: { label: string; desc: string };
    freeCash: { label: string; desc: string };
    lockedCapital: { label: string; desc: string };
    netDelta: { label: string; desc: string };
    feeRunway: { label: string; desc: string };
    diversification: { label: string; desc: string };
    predictionTruePnl: { label: string; desc: string };
    nextResolution: { label: string; desc: string };
    effectiveLeverage: { label: string; desc: string };
  };
  simulate: {
    projectedNetWorth: string;
    baseline: string;
    var24hBadge: string;
    cvarLabel: string;
    reset: string;
    liquidated: string;
    allPerpsSafe: string;
    moveSlidersHint: string;
    priceShocksTitle: string;
    timeDecayTitle: string;
    flatMarket: string;
    binaryOutcomesTitle: string;
    binarySubtitle: string;
    marketOdds: string;
    resolutionCalendarTitle: string;
    resolutionCalendarSub: string;
    noDatedResolutions: string;
    resolveInDays: (d: number) => string;
    resolveToday: string;
    testHedgeOverlay: string;
    protectFromShock: string;
    liveOption: string;
    priceShockAria: (asset: string) => string;
    daysForwardAria: string;
    liquidationTriggered: (markets: string) => string;
    compare: (title: string) => string;
    scenarioDelta: (usd: string) => string;
    compareAria: string;
    stake: string;
    pctOfPortfolio: (pct: string) => string;
    varChartAria: string;
    varLine: string;
  };
  intel: {
    heading: string;
    subtitle: string;
    filterHoldings: string;
    filterAll: string;
    filterFunding: string;
    filterPredictions: string;
    filterNews: string;
    matchingBadge: string;
    loading: string;
    emptyHoldings: string;
    emptyCategory: string;
    readSource: string;
    sourcesActive: string;
    justNow: string;
    minutesAgo: (m: number) => string;
    hoursAgo: (h: number) => string;
    daysAgo: (d: number) => string;
    tracking: string;
    categoryCarry: string;
    categoryOdds: string;
    categoryNews: string;
  };
  position: {
    detailsTitle: (market: string) => string;
    detailsFallback: string;
    drawerDesc: string;
    saveMonthly: (usd: string) => string;
    currentVenue: (venue: string) => string;
    paybackDays: (days: string) => string;
    trueNetPnl: string;
    sharesCostBasis: string;
    avgEntryMark: string;
    grossPayoutMaxNet: string;
    marketSpread: string;
    settledLoss: string;
  };
  playbook: {
    heading: string;
    subtitle: string;
    resetDefaults: string;
    smartPresetsTitle: string;
    recommended: string;
    customModified: string;
    kpisTitle: string;
    kpisSubtitle: string;
    selectedCount: (n: number) => string;
    rulesTitle: string;
    rulesSubtitle: string;
    thresholdLabel: string;
    activeAlertsTitle: string;
    allRulesClear: string;
    reviewAction: string;
    presetLabels: {
      wealth: { name: string; desc: string };
      perp: { name: string; desc: string };
      prediction: { name: string; desc: string };
    };
    ruleMeta: {
      liquidationGuard: { name: string; desc: string; unit: string };
      varCapGuard: { name: string; desc: string; unit: string };
      feeBleedGuard: { name: string; desc: string; unit: string };
      eventConcentrationGuard: { name: string; desc: string; unit: string };
      resolutionCountdownGuard: { name: string; desc: string; unit: string };
      deltaNeutralizer: { name: string; desc: string; unit: string };
    };
  };
  protect: {
    reviewAction: string;
    protectedReceipt: string;
    preventsLiq: string;
    doesNotPreventLiq: string;
    upfrontCost: string;
    collateralLocked: string;
    stressOffset: string;
    noPayoutInRange: string;
    nothingToSign: string;
    adviceOnly: string;
    watchOnlyTitle: string;
    watchOnlyDesc: string;
    previewReceiptBtn: string;
    slideToSign: string;
    signWithWallet: string;
    signing: string;
    shareOnX: string;
    viewSolscan: string;
    done: string;
    phoenixChecking: string;
    phoenixReadFailed: string;
    phoenixSetupTitle: string;
    phoenixRegisterStep: string;
    phoenixRegisterNote: string;
    phoenixDepositStep: string;
    phoenixHedgeStep: string;
    phoenixSolCost: string;
    simulationOk: string;
    simulating: string;
    stepToSign: string;
    stepPending: string;
    stepDone: string;
    stepFailed: string;
    stepNext: string;
    minOrderTitle: (shares: number, outcome: string, deposit: string) => string;
    minOrderSummary: (
      deposit: string,
      shares: number,
      outcome: string,
      price: string,
      question: string
    ) => string;
    before: string;
    after: string;
    delta: string;
    payoffBefore: string;
    payoffAfter: string;
    curveTitle: (asset: string) => string;
    assetFallback: string;
    atShock: (pct: string) => string;
    shareText: (headline: string, venue: string, offset?: string) => string;
    drawerTitle: string;
    drawerDesc: string;
    receiptTitle: string;
    confirmedOnSolana: string;
    demoReceipt: string;
    receiptSubtitle: string;
    upfrontFee: string;
    downsideOffset: string;
    receiptVar: (pct: string) => string;
    copied: string;
    copyBtn: string;
    preventsLiqBadge: string;
    cushionsBadge: string;
    kindMarginTopUp: string;
    kindPhoenixSwitch: string;
    kindPhoenixDelta: string;
    kindTakeProfit: string;
    kindEventInsurance: string;
    payoffTitle: string;
    ifYes: string;
    ifNo: string;
    maxCost: string;
    estFee: string;
    jupiterMinimum: string;
    marginLocked: string;
    maxPayoutOffset: string;
    deltaAfter: string;
    payoffRatio: string;
    target: string;
    bufferPct: (pct: number) => string;
    active: string;
    executionRoute: string;
    preflight: string;
    preflightPassed: string;
    preflightPending: string;
    quotedFill: string;
    quotedFillValue: (qty: string, unit: string, fee: string) => string;
    contracts: string;
    units: string;
    solDebited: string;
    fromSimulation: string;
    notReported: string;
    txFailed: string;
    manualSwitch: (venue: string) => string;
    connectToExecute: string;
    previewDemo: string;
    signingInWallet: string;
    slideToConfirm: string;
    awaitingSignature: string;
    confirmAndSign: string;
  };
  wallet: {
    title: string;
    subtitle: string;
    livePresets: string;
    showcaseLabel: string;
    trackAnyAddress: string;
    addressPlaceholder: string;
    addWatchBtn: string;
    connectWalletTitle: string;
    drawerTitle: string;
    drawerDesc: string;
    heading: string;
    connectHeading: string;
    activeSigning: string;
    tapToActivate: string;
    disconnect: string;
    connectFailed: string;
    watchHeading: string;
    watchPlaceholder: string;
    add: string;
    invalidAddress: string;
    removeAria: (addr: string) => string;
    presets: {
      hybrid: { label: string; description: string };
      perp: { label: string; description: string };
      prediction: { label: string; description: string };
    };
    showcaseTitle: string;
    showcaseDesc: string;
  };
  unlock: {
    privatePreview: string;
    heading: string;
    subtitle: string;
    codeLabel: string;
    codePlaceholder: string;
    submitBtn: string;
    verifying: string;
    noWalletTitle: string;
    noWalletBody: string;
    brandTagline: string;
    invalidCode: string;
    networkError: string;
    loading: string;
  };
}

const EN_COPY: SolaryCopy = {
  nav: {
    portfolio: "Portfolio",
    simulate: "Simulate",
    intel: "Intel",
    playbook: "Playbook",
    portfolioTitle: "Portfolio Overview",
    simulateTitle: "Stress-Test & Calendar",
    intelTitle: "Live Market Intel",
    playbookTitle: "Modular Playbook",
    tagline: "Solana Risk & Wealth",
    rpcFooter: "Non-custodial · Jupiter Perps, Phoenix & Prediction Markets",
    sampleBadge: "Sample",
    liveDemoBadge: "Live Demo",
    refreshAria: "Refresh portfolio",
    toggleThemeAria: "Switch light or dark theme",
    toggleLocaleAria: "Switch language EN / FR",
    close: "Close",
    primaryNavAria: "Primary navigation",
    mobileNavAria: "Mobile navigation",
    footerBrand: "Solary · Non-custodial Solana Wealth & Risk",
    footerSample: "Sample showcase portfolio",
    footerLive: "Live Solana Mainnet · OrbitFlare",
    footerConnected: "Connected Wallet · OrbitFlare",
    footerUnavailable: "Live data unavailable",
  },
  home: {
    totalNetWorth: "True Net Worth",
    perpsCount: (n) => `${n} perp${n > 1 ? "s" : ""}`,
    openBetsCount: (n) => `${n} open bet${n > 1 ? "s" : ""}`,
    sampleData: "Sample data",
    liveMainnet: "Live Mainnet",
    cash: "Cash",
    spot: "Spot",
    perps: "Perps",
    predictions: "Predictions",
    orders: "Orders",
    review: "Review",
    allGreen: "All active Playbook guardrails are green. No risk thresholds breached.",
    yourKpis: "Your KPIs",
    customize: "Customize",
    noKpisSelected: "No KPIs selected — toggle your metrics in Playbook.",
    holdings: "Holdings",
    filterAll: "All",
    filterPerps: "Perps",
    filterBets: "Bets",
    filterSpot: "Spot",
    noPositions: "No positions in this bucket.",
    otherAlerts: "Other Playbook alerts",
    editPlaybook: "Edit Playbook",
    intelPreviewTitle: "Live Intel · For your portfolio",
    intelPreviewEmpty: "Loading live funding spreads, prediction odds & Solana news...",
    openFullFeed: "Full feed",
    forYourHoldings: "Holdings",
    long: "Long",
    short: "Short",
    liq: "Liq",
    expired: "Expired",
    claimable: "Claimable",
    maxNet: "Max net",
    freeCash: "Free cash",
    spotToken: "Spot token",
    loadError: "We couldn't load this portfolio.",
    retry: "Retry",
    unpriced: "Unpriced",
    noHoldings: "No holdings",
    warningsNotice: (n) => `Partial live feed notice: ${n} warning${n > 1 ? "s" : ""}`,
    protectedTag: "Protected",
    walletsCount: (n) => `${n} wallet${n > 1 ? "s" : ""}`,
    atPrice: (price) => `at ${price}`,
    marketAt: (market, price) => `${market} at ${price}`,
    stablecoins: (usd) => `${usd} stablecoins`,
    ofPortfolio: (pct) => `${pct} of portfolio`,
    overlap: (assets) => `${assets} overlap`,
    inclExpired: (usd) => `Incl. -${usd} expired`,
    openCount: (n) => `${n} open`,
    marginUsed: (pct) => `${pct}% margin used`,
    perDay: "/d",
    daySuffix: "d",
    noLeveragedPerps: "No leveraged perps",
    var24h: "24h VaR",
    oddsPct: (pct) => `${pct}% odds`,
    markLabel: "Mark",
    spotAndCash: "Spot & Cash",
    horizonProtectedAria: "Protected ON",
    horizonOverlayAria: "Overlay hedge",
    horizonCurveAria: "Solar Horizon interactive risk curve",
  },
  kpi: {
    var95: {
      label: "24h VaR (95%)",
      desc: "1-in-20 day cross-asset downside (Spot + Perps liq-capped + Predictions)",
    },
    dailyBleed: {
      label: "Carry / Day",
      desc: "Net daily borrow & funding paid or earned across all Perps",
    },
    closestLiq: {
      label: "Closest Liq",
      desc: "Signed distance to your nearest liquidation trigger",
    },
    freeCash: {
      label: "Free Cash",
      desc: "Liquid stablecoins + SOL available for margin top-up or hedging",
    },
    lockedCapital: {
      label: "Locked Capital",
      desc: "Collateral locked in Perps, Prediction tickets & resting orders",
    },
    netDelta: {
      label: "Top Net Delta",
      desc: "Largest signed directional exposure across Spot + Perps + Predictions",
    },
    feeRunway: {
      label: "Fee Runway",
      desc: "Days until flat-market carry drains available Perp margin",
    },
    diversification: {
      label: "Diversification",
      desc: "Portfolio concentration score (/100) across independent buckets",
    },
    predictionTruePnl: {
      label: "Predictions PnL",
      desc: "Real PnL across open + expired unredeemed prediction tickets",
    },
    nextResolution: {
      label: "Next Resolution",
      desc: "Countdown to your soonest open prediction market expiry",
    },
    effectiveLeverage: {
      label: "Eff. Leverage",
      desc: "Total perp notional divided by True Net Worth",
    },
  },
  simulate: {
    projectedNetWorth: "Projected Net Worth",
    baseline: "Baseline",
    var24hBadge: "24h VaR (95%)",
    cvarLabel: "Tail CVaR",
    reset: "Reset",
    liquidated: "Liquidated",
    allPerpsSafe: "All Perps safe under current shock",
    moveSlidersHint: "Move asset sliders, time horizon, or toggle binary outcomes below.",
    priceShocksTitle: "Price shocks (Spot + Perps + Correlated Bets)",
    timeDecayTitle: "Flat-market carry bleed",
    flatMarket: "days forward",
    binaryOutcomesTitle: "Binary Prediction Outcomes",
    binarySubtitle: "Force any open market to resolve YES ($1) or NO ($0)",
    marketOdds: "Market",
    resolutionCalendarTitle: "Resolution Calendar",
    resolutionCalendarSub: "Upcoming binary contract expiries",
    noDatedResolutions: "No dated prediction resolutions in this portfolio.",
    resolveInDays: (d) => `in ${d}d`,
    resolveToday: "Today",
    testHedgeOverlay: "Preview hedge overlay",
    protectFromShock: "Open Protect Sheet",
    liveOption: "Live",
    priceShockAria: (asset) => `${asset} price shock`,
    daysForwardAria: "Flat-market days forward",
    liquidationTriggered: (markets) => `Liquidation triggered: ${markets}`,
    compare: (title) => `Compare: ${title}`,
    scenarioDelta: (usd) => `Scenario delta: ${usd}`,
    compareAria: "Compare with protection",
    stake: "Stake",
    pctOfPortfolio: (pct) => `(${pct}% of portfolio)`,
    varChartAria: "24h VaR 95% interactive tail distribution",
    varLine: "5% VaR",
  },
  intel: {
    heading: "Live Market Intel",
    subtitle:
      "Portfolio-aware signal feed: live Phoenix vs Jupiter funding spreads, Prediction market catalysts, and Solana/Crypto headlines.",
    filterHoldings: "For my holdings",
    filterAll: "All",
    filterFunding: "Funding",
    filterPredictions: "Predictions",
    filterNews: "News",
    matchingBadge: "In your portfolio",
    loading: "Fetching live on-chain spreads, prediction markets & crypto headlines...",
    emptyHoldings:
      "No direct matches for your current tokens — switch to All to see full market pulse.",
    emptyCategory: "No live signals in this category right now.",
    readSource: "Read source",
    sourcesActive: "Active feeds",
    justNow: "Just now",
    minutesAgo: (m) => `${m}m ago`,
    hoursAgo: (h) => `${h}h ago`,
    daysAgo: (d) => `${d}d ago`,
    tracking: "Tracking:",
    categoryCarry: "Carry",
    categoryOdds: "Odds",
    categoryNews: "News",
  },
  position: {
    detailsTitle: (market) => `${market} position details`,
    detailsFallback: "Position details",
    drawerDesc:
      "Inspect liquidation distance, carry costs, venue arbitrage, and contextual hedges.",
    saveMonthly: (usd) => `Save ${usd}/mo`,
    currentVenue: (venue) => `${venue} (current)`,
    paybackDays: (days) => `Payback in ${days} days`,
    trueNetPnl: "True Net PnL",
    sharesCostBasis: "Shares / Cost Basis",
    avgEntryMark: "Avg Entry → Mark",
    grossPayoutMaxNet: "Gross Payout / Max Net",
    marketSpread: "Market Spread",
    settledLoss: "Settled at $0.00 (unredeemed losing position — included in True PnL).",
  },
  playbook: {
    heading: "Modular Playbook",
    subtitle: "Pick a Smart Preset or customize your exact KPIs and non-custodial risk thresholds.",
    resetDefaults: "Reset defaults",
    smartPresetsTitle: "Smart Presets",
    recommended: "Recommended",
    customModified: "Custom configuration active",
    kpisTitle: "Dashboard KPIs",
    kpisSubtitle: "Check the metrics you want pinned on Portfolio Home",
    selectedCount: (n) => `${n} active`,
    rulesTitle: "Non-Custodial Risk Guardrails",
    rulesSubtitle: "Set thresholds that trigger one-tap Protect recommendations",
    thresholdLabel: "Threshold",
    activeAlertsTitle: "Triggered Actions",
    allRulesClear: "No rules triggered on the current portfolio.",
    reviewAction: "Review",
    presetLabels: {
      wealth: {
        name: "Wealth 360°",
        desc: "Balanced wealth view: 24h VaR, carry bleed, liq guard & diversification",
      },
      perp: {
        name: "Perp Risk Desk",
        desc: "Trader view: tight VaR cap, closest liq, fee runway, delta & leverage",
      },
      prediction: {
        name: "Prediction Hunter",
        desc: "Event view: true PnL, 24h VaR, locked capital & resolution countdown",
      },
    },
    ruleMeta: {
      liquidationGuard: {
        name: "Liquidation Guard",
        desc: "Alert & size USDC Margin Top-Up when a perp gets too close to liquidation",
        unit: "% distance",
      },
      varCapGuard: {
        name: "Value at Risk (24h VaR) Cap",
        desc: "Alert & size Phoenix Delta Hedge when 1-in-20 day downside exceeds your cap",
        unit: "% of Net Worth",
      },
      feeBleedGuard: {
        name: "Carry / Funding Bleed Guard",
        desc: "Suggest switching to Phoenix Perps when carry APR exceeds threshold",
        unit: "% APR",
      },
      eventConcentrationGuard: {
        name: "Concentration Guard",
        desc: "Suggest Event Insurance or profit trim when one asset/event dominates",
        unit: "% of Net Worth",
      },
      resolutionCountdownGuard: {
        name: "Resolution Countdown Guard",
        desc: "Flag open Prediction tickets resolving soon before binary volatility hits",
        unit: "days left",
      },
      deltaNeutralizer: {
        name: "Delta Neutralizer",
        desc: "Propose a linear Phoenix Perps hedge on your largest net directional asset",
        unit: "% hedged",
      },
    },
  },
  protect: {
    reviewAction: "Review Protection",
    protectedReceipt: "Solary Protected",
    preventsLiq: "Prevents Perp liquidation",
    doesNotPreventLiq: "Does not move Perp liquidation price",
    upfrontCost: "Upfront cost",
    collateralLocked: "Margin locked",
    stressOffset: "Stress offset",
    noPayoutInRange: "No payout is modelled in the displayed range, so no offset is shown.",
    nothingToSign:
      "No live Jupiter Prediction contract backs this plan, so there is nothing to sign.",
    adviceOnly:
      "Guidance only: act on the venue that holds the position. Solary does not sign this.",
    watchOnlyTitle: "Watch-Only Mode",
    watchOnlyDesc:
      "Connect Solflare or Phantom to sign and broadcast on Mainnet, or preview the Solary Protected Receipt Card below.",
    previewReceiptBtn: "Preview Protected Receipt",
    slideToSign: "Slide to build & sign",
    signWithWallet: "Build, Simulate & Sign",
    signing: "Simulating via OrbitFlare...",
    shareOnX: "Share on X",
    viewSolscan: "View on Solscan",
    done: "Done",
    phoenixChecking: "Checking your Phoenix account…",
    phoenixReadFailed: "Could not read your Phoenix account:",
    phoenixSetupTitle: "Set up Phoenix before this hedge",
    phoenixRegisterStep: "Create Phoenix account",
    phoenixRegisterNote:
      "Phoenix adds its own onboarding signature, then submits the transaction you sign.",
    phoenixDepositStep: "Deposit collateral",
    phoenixHedgeStep: "Sign the hedge",
    phoenixSolCost: "SOL debited (rent + fee)",
    simulationOk: "simulation OK",
    simulating: "Simulating…",
    stepToSign: "To sign",
    stepPending: "Waiting for wallet…",
    stepDone: "Done",
    stepFailed: "Failed",
    stepNext: "Next",
    minOrderTitle: (shares, outcome, deposit) => `Buy ~${shares} ${outcome} shares (${deposit})`,
    minOrderSummary: (deposit, shares, outcome, price, question) =>
      `Jupiter's minimum order: ${deposit} buys about ${shares} ${outcome} shares at ${price} on "${question}". Each share pays $1 if ${outcome} resolves; max loss is ${deposit}.`,
    before: "Before",
    after: "After",
    delta: "Delta",
    payoffBefore: "Before:",
    payoffAfter: "After:",
    curveTitle: (asset) => `Net Worth (${asset} -30% to +20%)`,
    assetFallback: "Asset",
    atShock: (pct) => `At ${pct}:`,
    shareText: (headline, venue, offset) =>
      `Just audited & hedged my Solana Perps & Prediction Markets risk with @Solary — ${headline} via ${venue}${offset === undefined ? "" : ` (offset +${offset})`}. Non-custodial on Solana + OrbitFlare.`,
    drawerTitle: "Protect portfolio",
    drawerDesc:
      "Inspect risk reduction curve, transparent fees, and confirm non-custodial protection.",
    receiptTitle: "Solary Protection Receipt",
    confirmedOnSolana: "Confirmed on Solana",
    demoReceipt: "Demo preview: nothing built or signed",
    receiptSubtitle: "Non-custodial portfolio protection",
    upfrontFee: "Upfront fee",
    downsideOffset: "Downside offset",
    receiptVar: (pct) => `24h VaR ${pct}% of portfolio`,
    copied: "Copied",
    copyBtn: "Copy",
    preventsLiqBadge: "Prevents liquidation",
    cushionsBadge: "Cushions drawdown · Does not prevent perp liq",
    kindMarginTopUp: "Margin Top-Up",
    kindPhoenixSwitch: "Phoenix Switch",
    kindPhoenixDelta: "Phoenix Delta",
    kindTakeProfit: "Take Profit",
    kindEventInsurance: "Event Insurance",
    payoffTitle: "Binary Outcome Payoff Comparison",
    ifYes: "If YES resolves",
    ifNo: "If NO resolves",
    maxCost: "Max Cost",
    estFee: "Est. Fee",
    jupiterMinimum: "Jupiter $5 minimum",
    marginLocked: "Margin Locked",
    maxPayoutOffset: "Max Payout / Offset",
    deltaAfter: "Delta After",
    payoffRatio: "Payoff Ratio",
    target: "Target",
    bufferPct: (pct) => `${pct}% buf.`,
    active: "Active",
    executionRoute: "Execution route",
    preflight: "Pre-flight simulation",
    preflightPassed: "Passed · OrbitFlare Mainnet",
    preflightPending: "Runs on OrbitFlare Mainnet before signing",
    quotedFill: "Quoted fill",
    quotedFillValue: (qty, unit, fee) => `${qty} ${unit} · fee ${fee}`,
    contracts: "contracts",
    units: "units",
    solDebited: "SOL debited (fee + rent)",
    fromSimulation: "From simulation before signing",
    notReported: "Not reported by simulation",
    txFailed: "Transaction failed or cancelled.",
    manualSwitch: (venue) =>
      `Manual switch: close this position on its current venue, then reopen it on ${venue}. Solary does not sign venue switches.`,
    connectToExecute: "Connect Solflare or Phantom to execute",
    previewDemo: "Preview confirmation & Receipt Card (Demo mode)",
    signingInWallet: "Signing in wallet…",
    slideToConfirm: "Slide to confirm in Wallet",
    awaitingSignature: "Awaiting wallet signature…",
    confirmAndSign: "Confirm & Sign in Wallet",
  },
  wallet: {
    title: "Wallets & Live Presets",
    subtitle: "Inspect live Mainnet wallets in Watch-Only or connect your Solana wallet.",
    livePresets: "Live Mainnet & Showcase",
    showcaseLabel: "Interactive Showcase (Full 3-Asset Demo)",
    trackAnyAddress: "Watch-Only Solana Address",
    addressPlaceholder: "Paste any Solana public address...",
    addWatchBtn: "Track",
    connectWalletTitle: "Non-Custodial Signer",
    drawerTitle: "Wallets and Demo Presets",
    drawerDesc:
      "Connect Solflare or Phantom, paste watch-only Solana wallets, or switch between Live Mainnet and Showcase.",
    heading: "Wallets & Profiles",
    connectHeading: "Connect Wallet (Non-Custodial)",
    activeSigning: "Active · Signing enabled",
    tapToActivate: "Tap to activate",
    disconnect: "Disconnect",
    connectFailed: "Could not connect wallet.",
    watchHeading: "Watch-Only Multi-Wallet",
    watchPlaceholder: "Paste any Solana Base58 address…",
    add: "Add",
    invalidAddress: "Please enter a valid Solana Base58 address.",
    removeAria: (addr) => `Remove ${addr}`,
    presets: {
      hybrid: {
        label: "Hybrid Portfolio",
        description: "2 live Mainnet wallets (Perps + Predictions)",
      },
      perp: { label: "Perp Trader", description: "Live Jupiter Perps Mainnet wallet" },
      prediction: { label: "Prediction Whale", description: "Live multi-event Prediction wallet" },
    },
    showcaseTitle: "Stress-Test Showcase (Sample)",
    showcaseDesc: "High-bleed SOL Perp + Phoenix arb + FOMC + expired bet",
  },
  unlock: {
    privatePreview: "Private Preview",
    heading: "Enter access code",
    subtitle:
      "This preview build is invite-only while we gather trader feedback before the Solana hackathon release.",
    codeLabel: "Access code",
    codePlaceholder: "Enter invite code...",
    submitBtn: "Enter Solary",
    verifying: "Verifying...",
    noWalletTitle: "No funded wallet needed:",
    noWalletBody:
      "live Mainnet portfolios (Spot, Perps & Predictions) and an interactive Showcase mode are ready to explore in Watch-Only.",
    brandTagline: "Solana Wealth & Risk",
    invalidCode: "Invalid access code.",
    networkError: "Network error. Please retry.",
    loading: "Loading Solary…",
  },
};

const FR_COPY: SolaryCopy = {
  nav: {
    portfolio: "Portefeuille",
    simulate: "Simuler",
    intel: "Intel",
    playbook: "Playbook",
    portfolioTitle: "Vue Portefeuille",
    simulateTitle: "Stress-Test & Calendrier",
    intelTitle: "Flux Intel Live",
    playbookTitle: "Playbook Modulaire",
    tagline: "Patrimoine & Risque Solana",
    rpcFooter: "Non-custodial · Jupiter Perps, Phoenix & Marchés de Prédiction",
    sampleBadge: "Démo",
    liveDemoBadge: "Mainnet Live",
    refreshAria: "Actualiser le portefeuille",
    toggleThemeAria: "Basculer thème clair / sombre",
    toggleLocaleAria: "Changer de langue EN / FR",
    close: "Fermer",
    primaryNavAria: "Navigation principale",
    mobileNavAria: "Navigation mobile",
    footerBrand: "Solary · Patrimoine & Risque Solana non-custodial",
    footerSample: "Portefeuille d'exemple (Showcase)",
    footerLive: "Solana Mainnet en direct · OrbitFlare",
    footerConnected: "Wallet connecté · OrbitFlare",
    footerUnavailable: "Données live indisponibles",
  },
  home: {
    totalNetWorth: "Patrimoine Net Total",
    perpsCount: (n) => `${n} perp${n > 1 ? "s" : ""}`,
    openBetsCount: (n) => `${n} pari${n > 1 ? "s" : ""} ouvert${n > 1 ? "s" : ""}`,
    sampleData: "Données démo",
    liveMainnet: "Mainnet Live",
    cash: "Liquidités",
    spot: "Spot",
    perps: "Perps",
    predictions: "Prédictions",
    orders: "Ordres",
    review: "Examiner",
    allGreen: "Tous vos garde-fous Playbook sont au vert. Aucun seuil de risque dépassé.",
    yourKpis: "Vos KPIs",
    customize: "Personnaliser",
    noKpisSelected: "Aucun KPI sélectionné — activez vos indicateurs dans Playbook.",
    holdings: "Positions",
    filterAll: "Tout",
    filterPerps: "Perps",
    filterBets: "Paris",
    filterSpot: "Spot",
    noPositions: "Aucune position dans cette catégorie.",
    otherAlerts: "Autres alertes Playbook",
    editPlaybook: "Éditer Playbook",
    intelPreviewTitle: "Intel Live · Pour votre portefeuille",
    intelPreviewEmpty: "Chargement des spreads de funding, cotes prédictions & actus Solana...",
    openFullFeed: "Voir tout",
    forYourHoldings: "Portefeuille",
    long: "Long",
    short: "Short",
    liq: "Liq",
    expired: "Expiré",
    claimable: "À réclamer",
    maxNet: "Gain net max",
    freeCash: "Cash dispo",
    spotToken: "Token Spot",
    loadError: "Impossible de charger ce portefeuille.",
    retry: "Réessayer",
    unpriced: "Non coté",
    noHoldings: "Aucun actif",
    warningsNotice: (n) => `Flux live partiel : ${n} avertissement${n > 1 ? "s" : ""}`,
    protectedTag: "Protégé",
    walletsCount: (n) => `${n} wallet${n > 1 ? "s" : ""} suivi${n > 1 ? "s" : ""}`,
    atPrice: (price) => `à ${price}`,
    marketAt: (market, price) => `${market} à ${price}`,
    stablecoins: (usd) => `${usd} en stablecoins`,
    ofPortfolio: (pct) => `${pct} du portefeuille`,
    overlap: (assets) => `Recoupement ${assets}`,
    inclExpired: (usd) => `Dont -${usd} expirés`,
    openCount: (n) => `${n} ouvert${n > 1 ? "s" : ""}`,
    marginUsed: (pct) => `${pct}% de marge utilisée`,
    perDay: "/j",
    daySuffix: "j",
    noLeveragedPerps: "Aucun perp à levier",
    var24h: "VaR 24h",
    oddsPct: (pct) => `${pct}% proba`,
    markLabel: "Prix",
    spotAndCash: "Spot & liquidités",
    horizonProtectedAria: "Protection activée",
    horizonOverlayAria: "Superposer la couverture",
    horizonCurveAria: "Courbe de risque interactive Solar Horizon",
  },
  kpi: {
    var95: {
      label: "VaR 24h (95%)",
      desc: "Perte potentielle 1 jour sur 20 (Spot + Perps avec liq + Prédictions)",
    },
    dailyBleed: {
      label: "Carry / Jour",
      desc: "Frais d'emprunt et funding nets payés ou perçus par jour",
    },
    closestLiq: {
      label: "Liq la + proche",
      desc: "Distance signée avant votre prochaine liquidation",
    },
    freeCash: {
      label: "Cash Libre",
      desc: "Stablecoins + SOL disponibles pour ajouter de la marge ou hedger",
    },
    lockedCapital: {
      label: "Capital Bloqué",
      desc: "Collatéral engagé en Perps, tickets Prédiction et ordres ouverts",
    },
    netDelta: {
      label: "Delta Net Max",
      desc: "Plus grosse exposition directionnelle nette (Spot + Perps + Prédictions)",
    },
    feeRunway: {
      label: "Autonomie Frais",
      desc: "Jours avant que les frais ne vident la marge Perp en marché plat",
    },
    diversification: {
      label: "Diversification",
      desc: "Score de concentration du portefeuille (/100) entre poches indépendantes",
    },
    predictionTruePnl: {
      label: "PnL Prédictions",
      desc: "PnL réel sur les tickets ouverts + tickets expirés non réclamés",
    },
    nextResolution: {
      label: "Proch. Échéance",
      desc: "Compte à rebours jusqu'au prochain marché de prédiction",
    },
    effectiveLeverage: {
      label: "Levier Effectif",
      desc: "Notionnel Perp total divisé par votre Patrimoine Net",
    },
  },
  simulate: {
    projectedNetWorth: "Patrimoine Projeté",
    baseline: "Actuel",
    var24hBadge: "VaR 24h (95%)",
    cvarLabel: "CVaR Queue",
    reset: "Réinitialiser",
    liquidated: "Liquidé",
    allPerpsSafe: "Tous les Perps tiennent sous ce choc",
    moveSlidersHint: "Déplacez les curseurs de prix, l'horizon temps ou les issues binaires.",
    priceShocksTitle: "Chocs de prix (Spot + Perps + Paris corrélés)",
    timeDecayTitle: "Érosion des frais (marché plat)",
    flatMarket: "jours",
    binaryOutcomesTitle: "Issues Marchés de Prédiction",
    binarySubtitle: "Forcez un marché ouvert à se résoudre OUI (1$) ou NON (0$)",
    marketOdds: "Marché",
    resolutionCalendarTitle: "Calendrier des Résolutions",
    resolutionCalendarSub: "Prochaines échéances des contrats binaires",
    noDatedResolutions: "Aucune échéance datée dans ce portefeuille.",
    resolveInDays: (d) => `dans ${d}j`,
    resolveToday: "Aujourd'hui",
    testHedgeOverlay: "Simuler le hedge",
    protectFromShock: "Ouvrir Protection",
    liveOption: "Actuel",
    priceShockAria: (asset) => `Choc de prix ${asset}`,
    daysForwardAria: "Jours à venir en marché plat",
    liquidationTriggered: (markets) => `Liquidation déclenchée : ${markets}`,
    compare: (title) => `Comparer : ${title}`,
    scenarioDelta: (usd) => `Écart du scénario : ${usd}`,
    compareAria: "Comparer avec la protection",
    stake: "Mise",
    pctOfPortfolio: (pct) => `(${pct}% du portefeuille)`,
    varChartAria: "Distribution interactive de la queue VaR 95% sur 24h",
    varLine: "VaR 5%",
  },
  intel: {
    heading: "Flux Intel Live",
    subtitle:
      "Signaux filtrés sur vos actifs : spreads funding Phoenix vs Jupiter en direct, catalyseurs Prédictions et actus Solana/Crypto.",
    filterHoldings: "Mes actifs",
    filterAll: "Tout",
    filterFunding: "Taux",
    filterPredictions: "Prédictions",
    filterNews: "Actus",
    matchingBadge: "Dans votre portefeuille",
    loading: "Chargement des spreads on-chain, marchés prédictions & actus crypto...",
    emptyHoldings:
      "Aucun signal direct sur vos actifs actuels — passez sur Tout pour voir le marché complet.",
    emptyCategory: "Aucun signal live dans cette catégorie pour le moment.",
    readSource: "Lire la source",
    sourcesActive: "Flux actifs",
    justNow: "À l'instant",
    minutesAgo: (m) => `il y a ${m}m`,
    hoursAgo: (h) => `il y a ${h}h`,
    daysAgo: (d) => `il y a ${d}j`,
    tracking: "Suivi :",
    categoryCarry: "Taux",
    categoryOdds: "Cotes",
    categoryNews: "Actus",
  },
  position: {
    detailsTitle: (market) => `Détails de la position ${market}`,
    detailsFallback: "Détails de la position",
    drawerDesc:
      "Distance à la liquidation, coûts de carry, arbitrage entre plateformes et couvertures adaptées.",
    saveMonthly: (usd) => `Économisez ${usd}/mois`,
    currentVenue: (venue) => `${venue} (actuel)`,
    paybackDays: (days) => `Rentabilisé en ${days} jours`,
    trueNetPnl: "PnL net réel",
    sharesCostBasis: "Parts / Prix de revient",
    avgEntryMark: "Entrée moy. → Prix",
    grossPayoutMaxNet: "Paiement brut / Net max",
    marketSpread: "Spread du marché",
    settledLoss: "Réglée à $0.00 (position perdante non réclamée — incluse dans le PnL réel).",
  },
  playbook: {
    heading: "Playbook Modulaire",
    subtitle:
      "Choisissez un profil ou activez à la carte vos KPIs et vos garde-fous non-custodiaux.",
    resetDefaults: "Réinitialiser",
    smartPresetsTitle: "Profils Intelligents",
    recommended: "Recommandé",
    customModified: "Configuration personnalisée active",
    kpisTitle: "KPIs du Tableau de Bord",
    kpisSubtitle: "Cochez les métriques affichées sur la vue Portefeuille",
    selectedCount: (n) => `${n} actifs`,
    rulesTitle: "Règles de Gestion du Risque",
    rulesSubtitle: "Définissez les seuils qui déclenchent vos plans de protection",
    thresholdLabel: "Seuil",
    activeAlertsTitle: "Actions Déclenchées",
    allRulesClear: "Aucune règle déclenchée sur le portefeuille actuel.",
    reviewAction: "Examiner",
    presetLabels: {
      wealth: {
        name: "Patrimoine 360°",
        desc: "Vue équilibrée patrimoine : VaR 24h, carry, garde liq & diversification",
      },
      perp: {
        name: "Desk Risque Perps",
        desc: "Vue trader : plafond VaR strict, liq proche, autonomie frais, delta & levier",
      },
      prediction: {
        name: "Chasseur Prédictions",
        desc: "Vue événements : PnL réel, VaR 24h, capital bloqué & échéances",
      },
    },
    ruleMeta: {
      liquidationGuard: {
        name: "Garde Liquidation",
        desc: "Alerte et calcule l'ajout de marge USDC quand un Perp approche sa liquidation",
        unit: "% de distance",
      },
      varCapGuard: {
        name: "Plafond Value at Risk (VaR 24h)",
        desc: "Alerte et propose un Hedge Phoenix quand la perte 1j/20 dépasse votre seuil",
        unit: "% du Patrimoine",
      },
      feeBleedGuard: {
        name: "Garde Frais / Funding",
        desc: "Propose de basculer sur Phoenix Perps quand le taux annuel dépasse le seuil",
        unit: "% APR",
      },
      eventConcentrationGuard: {
        name: "Garde Concentration",
        desc: "Propose une Assurance Événement ou une prise de profit si un actif domine",
        unit: "% du Patrimoine",
      },
      resolutionCountdownGuard: {
        name: "Compte à rebours Résolution",
        desc: "Signale les tickets Prédiction proches de leur résolution binaire",
        unit: "jours restants",
      },
      deltaNeutralizer: {
        name: "Neutraliseur de Delta",
        desc: "Propose un hedge linéaire Phoenix Perps sur votre principale exposition nette",
        unit: "% couvert",
      },
    },
  },
  protect: {
    reviewAction: "Vérifier la Protection",
    protectedReceipt: "Protégé par Solary",
    preventsLiq: "Éloigne la liquidation Perp",
    doesNotPreventLiq: "Ne déplace pas le prix de liquidation Perp",
    upfrontCost: "Coût initial",
    collateralLocked: "Marge bloquée",
    stressOffset: "Protection choc",
    noPayoutInRange:
      "Aucun paiement n'est modélisé dans la plage affichée : aucune compensation n'est donc indiquée.",
    nothingToSign:
      "Aucun contrat Jupiter Prediction en cours ne correspond à ce plan : il n'y a rien à signer.",
    adviceOnly:
      "Conseil uniquement : agissez sur la plateforme de la position. Solary ne signe pas cette action.",
    watchOnlyTitle: "Mode Lecture Seule (Watch-Only)",
    watchOnlyDesc:
      "Connectez Solflare ou Phantom pour signer sur Mainnet, ou testez l'aperçu de la Receipt Card Solary ci-dessous.",
    previewReceiptBtn: "Aperçu du Reçu Protégé",
    slideToSign: "Glisser pour construire & signer",
    signWithWallet: "Construire, Simuler & Signer",
    signing: "Simulation via OrbitFlare...",
    shareOnX: "Partager sur X",
    viewSolscan: "Voir sur Solscan",
    done: "Terminer",
    phoenixChecking: "Vérification de votre compte Phoenix…",
    phoenixReadFailed: "Impossible de lire votre compte Phoenix :",
    phoenixSetupTitle: "Préparer Phoenix avant cette couverture",
    phoenixRegisterStep: "Créer le compte Phoenix",
    phoenixRegisterNote:
      "Phoenix ajoute sa propre signature d'onboarding, puis soumet la transaction que vous signez.",
    phoenixDepositStep: "Déposer le collatéral",
    phoenixHedgeStep: "Signer la couverture",
    phoenixSolCost: "SOL débité (loyer + frais)",
    simulationOk: "simulation OK",
    simulating: "Simulation…",
    stepToSign: "À signer",
    stepPending: "En attente du wallet…",
    stepDone: "Fait",
    stepFailed: "Échec",
    stepNext: "Ensuite",
    minOrderTitle: (shares, outcome, deposit) => `Acheter ~${shares} parts ${outcome} (${deposit})`,
    minOrderSummary: (deposit, shares, outcome, price, question) =>
      `Ordre minimum Jupiter : ${deposit} achète environ ${shares} parts ${outcome} à ${price} sur « ${question} ». Chaque part paie $1 si ${outcome} l'emporte ; perte max ${deposit}.`,
    before: "Avant",
    after: "Après",
    delta: "Écart",
    payoffBefore: "Avant :",
    payoffAfter: "Après :",
    curveTitle: (asset) => `Patrimoine (${asset} de -30% à +20%)`,
    assetFallback: "Actif",
    atShock: (pct) => `À ${pct} :`,
    shareText: (headline, venue, offset) =>
      `Je viens d'auditer et de couvrir mon risque Solana Perps & Prediction Markets avec @Solary — ${headline} via ${venue}${offset === undefined ? "" : ` (compensation +${offset})`}. Non-custodial sur Solana + OrbitFlare.`,
    drawerTitle: "Protéger le portefeuille",
    drawerDesc:
      "Examinez la courbe de réduction du risque et les frais, puis confirmez une protection non-custodiale.",
    receiptTitle: "Reçu de protection Solary",
    confirmedOnSolana: "Confirmé sur Solana",
    demoReceipt: "Aperçu démo : rien n'est construit ni signé",
    receiptSubtitle: "Protection de portefeuille non-custodiale",
    upfrontFee: "Frais initiaux",
    downsideOffset: "Compensation à la baisse",
    receiptVar: (pct) => `VaR 24h ${pct}% du portefeuille`,
    copied: "Copié",
    copyBtn: "Copier",
    preventsLiqBadge: "Évite la liquidation",
    cushionsBadge: "Amortit la baisse · N'évite pas la liq perp",
    kindMarginTopUp: "Ajout de marge",
    kindPhoenixSwitch: "Bascule Phoenix",
    kindPhoenixDelta: "Delta Phoenix",
    kindTakeProfit: "Prise de profit",
    kindEventInsurance: "Assurance événement",
    payoffTitle: "Comparaison par issue binaire",
    ifYes: "Si OUI l'emporte",
    ifNo: "Si NON l'emporte",
    maxCost: "Coût max",
    estFee: "Frais estimés",
    jupiterMinimum: "Minimum Jupiter $5",
    marginLocked: "Marge bloquée",
    maxPayoutOffset: "Gain max / Compensation",
    deltaAfter: "Delta après",
    payoffRatio: "Ratio de gain",
    target: "Cible",
    bufferPct: (pct) => `${pct}% d'écart`,
    active: "Actif",
    executionRoute: "Route d'exécution",
    preflight: "Simulation préalable",
    preflightPassed: "Réussie · OrbitFlare Mainnet",
    preflightPending: "S'exécute sur OrbitFlare Mainnet avant la signature",
    quotedFill: "Exécution cotée",
    quotedFillValue: (qty, unit, fee) => `${qty} ${unit} · frais ${fee}`,
    contracts: "contrats",
    units: "unités",
    solDebited: "SOL débité (frais + loyer)",
    fromSimulation: "Issu de la simulation avant signature",
    notReported: "Non indiqué par la simulation",
    txFailed: "Transaction échouée ou annulée.",
    manualSwitch: (venue) =>
      `Bascule manuelle : fermez cette position sur sa plateforme actuelle, puis rouvrez-la sur ${venue}. Solary ne signe pas les changements de plateforme.`,
    connectToExecute: "Connectez Solflare ou Phantom pour exécuter",
    previewDemo: "Aperçu de la confirmation & du reçu (mode démo)",
    signingInWallet: "Signature dans le wallet…",
    slideToConfirm: "Glissez pour confirmer dans le wallet",
    awaitingSignature: "En attente de la signature du wallet…",
    confirmAndSign: "Confirmer & signer dans le wallet",
  },
  wallet: {
    title: "Wallets & Profils Live",
    subtitle: "Inspectez de vrais wallets Mainnet en Watch-Only ou connectez votre wallet Solana.",
    livePresets: "Mainnet Live & Showcase",
    showcaseLabel: "Showcase Interactif (Démo Complète 3 Actifs)",
    trackAnyAddress: "Suivre une adresse Solana (Watch-Only)",
    addressPlaceholder: "Collez une adresse publique Solana...",
    addWatchBtn: "Suivre",
    connectWalletTitle: "Signataire Non-Custodial",
    drawerTitle: "Wallets et profils démo",
    drawerDesc:
      "Connectez Solflare ou Phantom, collez des wallets Solana en lecture seule, ou basculez entre Mainnet Live et Showcase.",
    heading: "Wallets & Profils",
    connectHeading: "Connecter un wallet (non-custodial)",
    activeSigning: "Actif · Signature activée",
    tapToActivate: "Touchez pour activer",
    disconnect: "Déconnecter",
    connectFailed: "Connexion du wallet impossible.",
    watchHeading: "Multi-wallet en lecture seule",
    watchPlaceholder: "Collez une adresse Solana Base58…",
    add: "Ajouter",
    invalidAddress: "Entrez une adresse Solana Base58 valide.",
    removeAria: (addr) => `Retirer ${addr}`,
    presets: {
      hybrid: {
        label: "Hybride Perps + Paris",
        description: "2 wallets Mainnet live (Perps + Prédictions)",
      },
      perp: { label: "Trader Perps", description: "Wallet Jupiter Perps live sur Mainnet" },
      prediction: {
        label: "Baleine Prédictions",
        description: "Wallet Prédictions multi-événements live",
      },
    },
    showcaseTitle: "Showcase stress-test (exemple)",
    showcaseDesc: "Perp SOL à fort carry + arb Phoenix + FOMC + pari expiré",
  },
  unlock: {
    privatePreview: "Accès Privé",
    heading: "Entrez le code d'accès",
    subtitle:
      "Cette preview est réservée sur invitation pendant les tests traders avant la soumission au hackathon Solana.",
    codeLabel: "Code d'accès",
    codePlaceholder: "Entrez le code d'invitation...",
    submitBtn: "Entrer dans Solary",
    verifying: "Vérification...",
    noWalletTitle: "Aucun wallet financé requis :",
    noWalletBody:
      "des portefeuilles Mainnet réels (Spot, Perps & Prédictions) et un mode Showcase interactif sont prêts à tester en Watch-Only.",
    brandTagline: "Patrimoine & Risque Solana",
    invalidCode: "Code d'accès invalide.",
    networkError: "Erreur réseau. Veuillez réessayer.",
    loading: "Chargement de Solary…",
  },
};

/**
 * Returns the strongly-typed UI copy bundle for the selected language (`en` default for judges, `fr` toggle).
 */
export function getCopy(locale: AppLocale): SolaryCopy {
  return locale === "fr" ? FR_COPY : EN_COPY;
}
