import { WalletProvider } from "@solana/wallet-adapter-react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IntelFeedView } from "@/components/intel/IntelFeedView";
import { PlaybookView } from "@/components/playbook/PlaybookView";
import { PortfolioHomeView } from "@/components/portfolio/PortfolioHomeView";
import { PositionDetailSheet } from "@/components/portfolio/PositionDetailSheet";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { SolaryProviders } from "@/components/providers/SolaryProviders";
import { SimulateView } from "@/components/simulate/SimulateView";
import { SolaryApp } from "@/components/SolaryApp";
import { WalletSwitcherSheet } from "@/components/wallet/WalletSwitcherSheet";
import type { PhoenixOnboarding } from "@/hooks/useHedgeExecution";
import { getCopy, type AppLocale } from "@/lib/i18n";
import {
  analyzePortfolio,
  createPresetWorkspace,
  evaluatePlaybook,
  getPositionContextualRemedies,
} from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import type { BuiltHedgeTransaction } from "@/services/solana/hedgeBuilder";
import { useWorkspaceStore } from "@/stores/workspaceStore";
import type { IntelFeedResponse } from "@/types/intel";
import type { KpiId } from "@/types/portfolio";

const ADDRESS = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";

const snapshot = buildShowcaseSnapshot();
const analytics = analyzePortfolio(snapshot);
const recs = evaluatePlaybook(analytics, createPresetWorkspace("wealth"), [], snapshot);
const allKpis = Object.keys(getCopy("en").kpi) as KpiId[];
const plans = [
  ...recs,
  ...analytics.perps.flatMap((p) =>
    getPositionContextualRemedies({ kind: "perp", position: p }, analytics, [])
  ),
  ...analytics.predictions.flatMap((p) =>
    getPositionContextualRemedies({ kind: "prediction", position: p }, analytics, [])
  ),
];
const planIndex = (id: string) => {
  const i = plans.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no plan ${id}`);
  return i;
};
const perp = (market: string) => analytics.perps.find((p) => p.market === market)!;
const prediction = (id: string) => analytics.predictions.find((p) => p.id === id)!;

const locale = (): AppLocale => useWorkspaceStore.getState().locale;
const tick = () => act(async () => new Promise((r) => setTimeout(r, 0)));

type Probe = string | { attr: string } | { button: string };

function found(probe: Probe): boolean {
  if (typeof probe === "string") return (document.body.textContent ?? "").includes(probe);
  if ("button" in probe) return screen.queryAllByRole("button", { name: probe.button }).length > 0;
  return [...document.querySelectorAll("[aria-label],[placeholder]")].some(
    (el) =>
      el.getAttribute("aria-label") === probe.attr || el.getAttribute("placeholder") === probe.attr
  );
}

function expectShown(probes: Probe[]) {
  for (const p of probes) expect(found(p), `missing ${JSON.stringify(p)}`).toBe(true);
}

function expectGone(probes: Probe[]) {
  for (const p of probes) expect(found(p), `still shown ${JSON.stringify(p)}`).toBe(false);
}

function renderSheet(id: string, isWatchOnly: boolean, extra: Partial<SheetProps> = {}) {
  return render(
    <ProtectSheet
      plans={plans}
      initialIndex={planIndex(id)}
      snapshot={snapshot}
      analytics={analytics}
      isWatchOnly={isWatchOnly}
      onClose={vi.fn()}
      onOpenWalletConnect={vi.fn()}
      {...extra}
    />
  );
}
type SheetProps = React.ComponentProps<typeof ProtectSheet>;

const built: BuiltHedgeTransaction = {
  transactionBase64: "AA==",
  venue: "phoenix",
  simulation: { ok: true, unitsConsumed: 1, error: null, solDebit: 0.00203 },
  quoteSummary: {
    estimatedFeeUsd: 0.01,
    expectedSharesOrUnits: 1579,
    expectedPayoutOrNotionalUsd: 1,
  },
};

interface Surface {
  name: string;
  show: () => Promise<unknown> | unknown;
  en: Probe[];
  fr: Probe[];
}

const SURFACES: Surface[] = [
  {
    name: "Home",
    show: () =>
      render(
        <PortfolioHomeView
          snapshot={snapshot}
          analytics={analytics}
          recommendations={recs}
          enabledKpis={allKpis}
          intelItems={[]}
          locale={locale()}
          onOpenPerpDetail={vi.fn()}
          onOpenPredictionDetail={vi.fn()}
          onOpenProtect={vi.fn()}
          onGoToPlaybook={vi.fn()}
          onGoToIntel={vi.fn()}
          onGoToSimulate={vi.fn()}
        />
      ),
    en: [
      "SOL-PERP at $63.80",
      "$6,120 stablecoins",
      "+102% of portfolio",
      "SOL overlap",
      "Incl. -$261 expired",
      "27% margin used",
      "24h VaR -$3,150",
      "56% odds",
      "Spot & Cash",
      "-$19/d",
      { attr: "Overlay hedge" },
      { attr: "Solar Horizon interactive risk curve" },
    ],
    fr: [
      "SOL-PERP à $63.80",
      "$6,120 en stablecoins",
      "+102% du portefeuille",
      "Recoupement SOL",
      "Dont -$261 expirés",
      "27% de marge utilisée",
      "VaR 24h -$3,150",
      "56% proba",
      "Spot & liquidités",
      "-$19/j",
      "2 wallets suivis",
      { attr: "Superposer la couverture" },
      { attr: "Courbe de risque interactive Solar Horizon" },
    ],
  },
  {
    name: "Position detail sheet (perp)",
    show: () =>
      render(
        <PositionDetailSheet
          selected={{ kind: "perp", position: perp("SOL-PERP") }}
          contextualRemedies={[]}
          locale={locale()}
          onClose={vi.fn()}
          onOpenProtect={vi.fn()}
        />
      ),
    en: [
      "Save $480/mo",
      "Jupiter (current)",
      "Payback in 0.7 days",
      "Mark $72.40",
      "-$19.87/d",
      "130d",
      { attr: "SOL-PERP position details" },
    ],
    fr: [
      "Économisez $480/mois",
      "Jupiter (actuel)",
      "Rentabilisé en 0.7 jours",
      "Prix $72.40",
      "-$19.87/j",
      "130j",
      { attr: "Détails de la position SOL-PERP" },
    ],
  },
  {
    name: "Position detail sheet (prediction)",
    show: () =>
      render(
        <PositionDetailSheet
          selected={{ kind: "prediction", position: prediction("sample-world-sol") }}
          contextualRemedies={[]}
          locale={locale()}
          onClose={vi.fn()}
          onOpenProtect={vi.fn()}
        />
      ),
    en: [
      "True Net PnL",
      "Shares / Cost Basis",
      "Avg Entry → Mark",
      "Gross Payout / Max Net",
      "Market Spread",
      { attr: "Close" },
    ],
    fr: [
      "PnL net réel",
      "Parts / Prix de revient",
      "Entrée moy. → Prix",
      "Paiement brut / Net max",
      "Spread du marché",
      { attr: "Fermer" },
    ],
  },
  {
    name: "Position detail sheet (expired prediction)",
    show: () =>
      render(
        <PositionDetailSheet
          selected={{ kind: "prediction", position: prediction("sample-jup-expired") }}
          contextualRemedies={[]}
          locale={locale()}
          onClose={vi.fn()}
          onOpenProtect={vi.fn()}
        />
      ),
    en: ["Expired", "Settled at $0.00 (unredeemed losing position — included in True PnL)."],
    fr: ["Expiré", "Réglée à $0.00 (position perdante non réclamée — incluse dans le PnL réel)."],
  },
  {
    name: "Simulate",
    show: () => {
      render(
        <SimulateView
          snapshot={snapshot}
          analytics={analytics}
          recommendations={recs}
          locale={locale()}
          onOpenProtect={vi.fn()}
        />
      );
      fireEvent.change(screen.getAllByRole("slider")[0]!, { target: { value: "-30" } });
    },
    en: [
      "Liquidation triggered: SOL-PERP",
      "Compare: Top up SOL-PERP margin",
      "Scenario delta: -$1,579.00",
      "Liquidated",
      "(17.7% of portfolio)",
      "5% VaR",
      "· Stake $1,952",
      "72% odds",
      "Mark $50.68",
      { button: "Live" },
      { attr: "SOL price shock" },
      { attr: "Flat-market days forward" },
      { attr: "Compare with protection" },
      { attr: "24h VaR 95% interactive tail distribution" },
    ],
    fr: [
      "Liquidation déclenchée : SOL-PERP",
      "Comparer : Top up SOL-PERP margin",
      "Écart du scénario : -$1,579.00",
      "Liquidé",
      "(17.7% du portefeuille)",
      "VaR 5%",
      "Mise $1,952",
      "72% proba",
      "Prix $50.68",
      { button: "Actuel" },
      { attr: "Choc de prix SOL" },
      { attr: "Jours à venir en marché plat" },
      { attr: "Comparer avec la protection" },
      { attr: "Distribution interactive de la queue VaR 95% sur 24h" },
    ],
  },
  {
    name: "Intel",
    show: () => {
      const item = { source: "Feed", summary: "s", publishedAtIso: "2026-12-02T19:55:00.000Z" };
      const feed: IntelFeedResponse = {
        timestampIso: "2026-12-02T20:00:00.000Z",
        sourcesActive: ["Feed"],
        warnings: [],
        items: [
          {
            ...item,
            id: "a",
            category: "funding",
            title: "t1",
            assets: ["SOL"],
            impact: "alert",
            matchesPortfolio: true,
          },
          {
            ...item,
            id: "b",
            category: "prediction",
            title: "t2",
            assets: ["SOL"],
            impact: "neutral",
            matchesPortfolio: true,
          },
          {
            ...item,
            id: "c",
            category: "news",
            title: "t3",
            assets: ["SOL"],
            impact: "neutral",
            matchesPortfolio: true,
          },
        ],
      };
      render(
        <IntelFeedView
          feed={feed}
          isLoading={false}
          isFetching={false}
          error={null}
          heldAssets={["SOL"]}
          locale={locale()}
          onRefresh={vi.fn()}
        />
      );
    },
    en: ["Tracking:", "Carry", "Odds", "News"],
    fr: ["Suivi :", "Taux", "Cotes", "Actus"],
  },
  {
    name: "Playbook",
    show: () => render(<PlaybookView recommendations={recs} recommendedPreset="wealth" />),
    en: ["% distance"],
    fr: ["% de distance"],
  },
  {
    name: "Wallet sheet",
    show: async () => {
      render(
        <WalletProvider wallets={[]} autoConnect={false}>
          <WalletSwitcherSheet open onClose={vi.fn()} />
        </WalletProvider>
      );
      const input = document.querySelector("input")!;
      fireEvent.change(input, { target: { value: "not-a-solana-address" } });
      fireEvent.submit(input.closest("form")!);
      await tick();
    },
    en: [
      "Wallets & Profiles",
      "Connect Wallet (Non-Custodial)",
      "Watch-Only Multi-Wallet",
      "Live Mainnet & Showcase",
      "Hybrid Portfolio",
      "2 live Mainnet wallets (Perps + Predictions)",
      "Perp Trader",
      "Live Jupiter Perps Mainnet wallet",
      "Prediction Whale",
      "Live multi-event Prediction wallet",
      "Stress-Test Showcase (Sample)",
      "High-bleed SOL Perp + Phoenix arb + FOMC + expired bet",
      "Please enter a valid Solana Base58 address.",
      { button: "Add" },
      { attr: "Paste any Solana Base58 address…" },
      { attr: "Wallets and Demo Presets" },
      { attr: `Remove ${ADDRESS}` },
      { attr: "Close" },
    ],
    fr: [
      "Wallets & Profils",
      "Connecter un wallet (non-custodial)",
      "Multi-wallet en lecture seule",
      "Mainnet Live & Showcase",
      "Hybride Perps + Paris",
      "2 wallets Mainnet live (Perps + Prédictions)",
      "Trader Perps",
      "Wallet Jupiter Perps live sur Mainnet",
      "Baleine Prédictions",
      "Wallet Prédictions multi-événements live",
      "Showcase stress-test (exemple)",
      "Perp SOL à fort carry + arb Phoenix + FOMC + pari expiré",
      "Entrez une adresse Solana Base58 valide.",
      { button: "Ajouter" },
      { attr: "Collez une adresse Solana Base58…" },
      { attr: "Wallets et profils démo" },
      { attr: `Retirer ${ADDRESS}` },
      { attr: "Fermer" },
    ],
  },
  {
    name: "Protect sheet (margin top-up, watch-only)",
    show: () => renderSheet("liq-topup-sample-jup-sol", true),
    en: [
      "Prevents liquidation",
      "Est. Fee",
      "Margin Locked",
      "Target",
      "25% buf.",
      "Execution route",
      "Guidance only: act on the venue that holds the position. Solary does not sign this.",
      "Net Worth (SOL -30% to +20%)",
      "--- Before",
      "— After",
      "At -20%:",
      { button: "Margin Top-Up" },
      { button: "Phoenix Switch" },
      { button: "Phoenix Delta" },
      { button: "Take Profit" },
      { button: "Event Insurance" },
      { attr: "Protect portfolio" },
      { attr: "Close" },
    ],
    fr: [
      "Évite la liquidation",
      "Frais estimés",
      "Marge bloquée",
      "Cible",
      "25% d'écart",
      "Route d'exécution",
      "Conseil uniquement : agissez sur la plateforme de la position. Solary ne signe pas cette action.",
      "Patrimoine (SOL de -30% à +20%)",
      "--- Avant",
      "— Après",
      "À -20% :",
      { button: "Ajout de marge" },
      { button: "Bascule Phoenix" },
      { button: "Delta Phoenix" },
      { button: "Prise de profit" },
      { button: "Assurance événement" },
      { attr: "Protéger le portefeuille" },
      { attr: "Fermer" },
    ],
  },
  {
    name: "Protect sheet (signing, quote and on-chain receipt)",
    show: async () => {
      let finish: (v: { signature: string; mode: "mainnet" }) => void = () => undefined;
      renderSheet("var-cap-sol", false, {
        onExecutePlan: (_plan, onBuilt) => {
          onBuilt?.(built);
          return new Promise((resolve) => {
            finish = resolve;
          });
        },
      });
      const before = [
        "Confirm & Sign in Wallet",
        "Slide to confirm in Wallet",
        "Confirmer & signer dans le wallet",
        "Glissez pour confirmer dans le wallet",
      ].filter((s) => found(s));
      expect(before).toEqual(
        locale() === "fr"
          ? ["Confirmer & signer dans le wallet", "Glissez pour confirmer dans le wallet"]
          : ["Confirm & Sign in Wallet", "Slide to confirm in Wallet"]
      );
      fireEvent.click(
        screen.getByRole("button", {
          name:
            locale() === "fr" ? "Confirmer & signer dans le wallet" : "Confirm & Sign in Wallet",
        })
      );
      await tick();
      expectShown(
        locale() === "fr"
          ? ["Exécution cotée", "1,579 SOL · frais $0.01", "Réussie · OrbitFlare Mainnet"]
          : ["Quoted fill", "1,579 SOL · fee $0.01", "Passed · OrbitFlare Mainnet"]
      );
      await act(async () => finish({ signature: "5ig", mode: "mainnet" }));
    },
    en: ["Confirmed on Solana", "View on Solscan", "Share on X"],
    fr: ["Confirmé sur Solana", "Voir sur Solscan", "Partager sur X"],
  },
  {
    name: "Protect sheet (Phoenix delta hedge)",
    show: () => renderSheet("var-cap-sol", true),
    en: [
      "Cushions drawdown · Does not prevent perp liq",
      "Delta After",
      "Pre-flight simulation",
      "Runs on OrbitFlare Mainnet before signing",
      "SOL debited (fee + rent)",
      "From simulation before signing",
      "Connect Solflare or Phantom to execute",
      "Preview confirmation & Receipt Card (Demo mode)",
    ],
    fr: [
      "Amortit la baisse · N'évite pas la liq perp",
      "Delta après",
      "Simulation préalable",
      "S'exécute sur OrbitFlare Mainnet avant la signature",
      "SOL débité (frais + loyer)",
      "Issu de la simulation avant signature",
      "Connectez Solflare ou Phantom pour exécuter",
      "Aperçu de la confirmation & du reçu (mode démo)",
    ],
  },
  {
    name: "Protect sheet (venue switch notice)",
    show: () => renderSheet("switch-sample-jup-sol", true),
    en: ["Manual switch: close this position on its current venue", "Active"],
    fr: ["Bascule manuelle : fermez cette position sur sa plateforme actuelle", "Actif"],
  },
  {
    name: "Protect sheet (event insurance without a live contract)",
    show: () => renderSheet("event-ins-sol", true),
    en: ["Max Cost"],
    fr: ["Coût max"],
  },
  {
    name: "Protect sheet (binary payoff)",
    show: () => renderSheet("res-soon-sample-jup-fomc", true),
    en: [
      "Binary Outcome Payoff Comparison",
      "If YES resolves",
      "If NO resolves",
      "Before:",
      "After:",
      "Max Payout / Offset",
      "Payoff Ratio",
    ],
    fr: [
      "Comparaison par issue binaire",
      "Si OUI l'emporte",
      "Si NON l'emporte",
      "Avant :",
      "Après :",
      "Gain max / Compensation",
      "Ratio de gain",
    ],
  },
  {
    name: "Protect sheet (Phoenix onboarding steps)",
    show: async () => {
      let rejectRun: (reason: unknown) => void = () => undefined;
      const onboarding: PhoenixOnboarding = {
        readAccount: vi.fn(async () => "no_account" as const),
        prepare: vi.fn(async () => built),
        run: vi.fn(
          () =>
            new Promise<never>((_resolve, reject) => {
              rejectRun = reject;
            })
        ),
      };
      renderSheet("var-cap-sol", false, { phoenixOnboarding: onboarding });
      expectShown([
        locale() === "fr"
          ? "Vérification de votre compte Phoenix…"
          : "Checking your Phoenix account…",
      ]);
      const create = await screen.findByRole("button", {
        name: locale() === "fr" ? "Créer le compte Phoenix" : "Create Phoenix account",
      });
      await tick();
      expectShown(
        locale() === "fr"
          ? ["Préparer Phoenix avant cette couverture", "1. Créer le compte Phoenix", "À signer"]
          : ["Set up Phoenix before this hedge", "1. Create Phoenix account", "To sign"]
      );
      fireEvent.click(create);
      expectShown([locale() === "fr" ? "En attente du wallet…" : "Waiting for wallet…"]);
      await act(async () => rejectRun("cancelled"));
      await tick();
    },
    en: [
      "2. Deposit collateral",
      "3. Sign the hedge",
      "Next",
      "SOL debited (rent + fee)",
      "Failed",
      "Transaction failed or cancelled.",
    ],
    fr: [
      "2. Déposer le collatéral",
      "3. Signer la couverture",
      "Ensuite",
      "SOL débité (loyer + frais)",
      "Échec",
      "Transaction échouée ou annulée.",
    ],
  },
  {
    name: "Receipt (demo preview)",
    show: async () => {
      renderSheet("var-cap-sol", true);
      fireEvent.click(
        screen.getByText(
          locale() === "fr"
            ? "Aperçu de la confirmation & du reçu (mode démo)"
            : "Preview confirmation & Receipt Card (Demo mode)"
        )
      );
      await screen.findByText(locale() === "fr" ? "Terminer" : "Done", {}, { timeout: 3000 });
    },
    en: [
      "Solary Protection Receipt",
      "Demo preview: nothing built or signed",
      "Non-custodial portfolio protection",
      "Upfront fee",
      "Downside offset",
      "24h VaR 17.7% of portfolio",
      "Done",
    ],
    fr: [
      "Reçu de protection Solary",
      "Aperçu démo : rien n'est construit ni signé",
      "Protection de portefeuille non-custodiale",
      "Frais initiaux",
      "Compensation à la baisse",
      "VaR 24h 17.7% du portefeuille",
      "Terminer",
    ],
  },
];

beforeEach(() => {
  useWorkspaceStore.setState({
    activeTab: "portfolio",
    walletMode: "preset",
    activeDemoPreset: "hybrid",
    watchWallets: [ADDRESS],
    config: createPresetWorkspace("wealth"),
    hasManualConfig: false,
    theme: "light",
    locale: "en",
  });
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("T1 EN and FR copy parity", () => {
  const SAME_IN_BOTH = [
    "nav.intel",
    "nav.playbook",
    "home.perpsCount",
    "home.spot",
    "home.perps",
    "home.filterPerps",
    "home.filterSpot",
    "home.long",
    "home.short",
    "home.liq",
    "kpi.diversification.label",
    "playbook.ruleMeta.feeBleedGuard.unit",
    "protect.simulationOk",
  ];

  function flatten(node: unknown, path = "", out: Record<string, string> = {}) {
    if (typeof node === "function") {
      out[path] = String((node as (...a: unknown[]) => unknown)(2, "X", "Y", "Z", "W"));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) flatten(v, path ? `${path}.${k}` : k, out);
    } else {
      out[path] = String(node);
    }
    return out;
  }

  const en = flatten(getCopy("en"));
  const fr = flatten(getCopy("fr"));

  it("has the same keys in English and French", () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  it("has no empty value", () => {
    expect(Object.entries(en).filter(([, v]) => !v.trim())).toEqual([]);
    expect(Object.entries(fr).filter(([, v]) => !v.trim())).toEqual([]);
  });

  it("translates every value except a short allowlist of names and symbols", () => {
    const same = Object.keys(en).filter((k) => en[k] === fr[k]);
    expect(same.sort()).toEqual([...SAME_IN_BOTH].sort());
  });
});

describe("T2/T3 every surface speaks French and keeps its English", () => {
  for (const surface of SURFACES) {
    it(`${surface.name}: French`, async () => {
      act(() => useWorkspaceStore.setState({ locale: "fr" }));
      await surface.show();
      expectGone(surface.en);
      expectShown(surface.fr);
    });

    it(`${surface.name}: English unchanged`, async () => {
      await surface.show();
      expectShown(surface.en);
      expectGone(surface.fr);
    });
  }
});

describe("T2/T4 app shell: error state, warnings banner, footer, active tab", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const WARNINGS = ["Jupiter Perps (Hdf9…): Error: HTTP 429", "World.xyz (Hdf9…): Error: timeout"];

  function stubPortfolio(portfolio: () => Response) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/portfolio")) return portfolio();
        if (url.startsWith("/api/prediction-markets")) return json({ markets: [] });
        if (url.startsWith("/api/intel")) return json({ items: [] });
        return json({ error: "unexpected" }, 404);
      })
    );
  }

  const renderApp = () =>
    render(
      <SolaryProviders>
        <SolaryApp />
      </SolaryProviders>
    );

  const loaded = () =>
    stubPortfolio(() =>
      json({
        snapshot: JSON.parse(JSON.stringify(snapshot)),
        warnings: WARNINGS,
        rpcProvider: "orbitflare",
      })
    );

  it("shows the error state and an honest footer in French", async () => {
    useWorkspaceStore.setState({ locale: "fr" });
    stubPortfolio(() => json({ error: "Failed to aggregate portfolio." }, 500));
    renderApp();
    await screen.findByRole("button", { name: "Réessayer" }, { timeout: 4000 });
    expectShown(["Impossible de charger ce portefeuille.", "Données live indisponibles"]);
    expectGone([
      "We couldn't load this portfolio.",
      { button: "Retry" },
      "Live Solana Mainnet",
      "Solana Mainnet en direct",
      "Non-custodial Solana Wealth & Risk",
    ]);
  });

  it("does not claim live data in the English footer when the portfolio failed to load", async () => {
    stubPortfolio(() => json({ error: "Failed to aggregate portfolio." }, 500));
    renderApp();
    await screen.findByRole("button", { name: "Retry" }, { timeout: 4000 });
    expectShown(["Live data unavailable"]);
    expectGone(["Live Solana Mainnet · OrbitFlare", "Sample showcase portfolio"]);
  });

  it("prefixes the warnings banner in French, counts the warnings and lists them all", async () => {
    useWorkspaceStore.setState({ locale: "fr" });
    loaded();
    renderApp();
    await screen.findByText("Patrimoine Net Total", {}, { timeout: 4000 });
    expectShown(["Flux live partiel : 2 avertissements", ...WARNINGS]);
    expectShown(["Solary · Patrimoine & Risque Solana non-custodial"]);
    expectGone([
      "Partial live feed notice",
      "Non-custodial Solana Wealth & Risk",
      "Live Solana Mainnet · OrbitFlare",
      "Sample showcase portfolio",
      "Données live indisponibles",
    ]);
  });

  it("counts the warnings in English too", async () => {
    loaded();
    renderApp();
    await screen.findByText("True Net Worth", {}, { timeout: 4000 });
    expectShown(["Partial live feed notice: 2 warnings", ...WARNINGS]);
    expectGone(["Live data unavailable"]);
  });

  it("marks the active navigation tab with aria-current", async () => {
    loaded();
    renderApp();
    await screen.findByText("True Net Worth", {}, { timeout: 4000 });
    const current = () =>
      [...document.querySelectorAll('[aria-current="page"]')].map((el) => el.textContent);
    expect(current()).toEqual(["Portfolio", "Portfolio"]);

    fireEvent.click(screen.getAllByRole("button", { name: "Simulate" })[0]!);
    await waitFor(() => expect(current()).toEqual(["Simulate", "Simulate"]));
    const tabs = screen.getAllByRole("button", { name: /^(Portfolio|Simulate|Intel|Playbook)$/ });
    expect(tabs.filter((t) => t.getAttribute("aria-current") === "page")).toHaveLength(2);
  });
});
