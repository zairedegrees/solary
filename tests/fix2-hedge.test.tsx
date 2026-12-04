import { Keypair, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as buildPost } from "@/app/api/hedge/build/route";
import { maxDuration, POST as submitPost } from "@/app/api/hedge/submit/route";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { useHedgeExecution } from "@/hooks/useHedgeExecution";
import {
  analyzePortfolio,
  createPresetWorkspace,
  evaluatePlaybook,
  type DetailedHedgePlan,
} from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import {
  broadcastSignedTransaction,
  buildPhoenixDeltaHedgeTransaction,
  simulateBase64Transaction,
  type BuiltHedgeTransaction,
} from "@/services/solana/hedgeBuilder";
import { useWorkspaceStore } from "@/stores/workspaceStore";

// jsdom installs its own Uint8Array, which fails web3.js's Buffer instanceof checks on serialize.
globalThis.Uint8Array = Object.getPrototypeOf(Buffer.prototype).constructor;

const ACTIVE_TRADER = "BdHBxJjFrR8Ra6wQfp3P5VyinXm7u2EcJ1CRwtN38BBA";
const PHOENIX_PROGRAM = "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih";
const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const BLOCKHASH = "GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS";

const h = vi.hoisted(() => ({
  conn: {} as Record<string, ReturnType<typeof vi.fn>>,
  signTransaction: null as unknown as (tx: unknown) => Promise<unknown>,
}));

vi.mock("@ellipsis-labs/rise", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ellipsis-labs/rise")>();
  return {
    ...actual,
    createPhoenixClient: () => ({
      api: {
        // Trimmed from GET https://perp-api.phoenix.trade/v1/trader/state/<active trader>
        traders: () => ({
          getTraderStateSnapshot: async () => ({
            snapshot: {
              capabilities: { capabilities: { placeMarketOrder: { immediate: true } } },
              subaccounts: [{ subaccountIndex: 0, sequence: 0, collateral: "81145259" }],
            },
          }),
        }),
        orderbook: () => ({ getOrderbook: async () => ({ symbol: "SOL", mid: 70.555 }) }),
      },
      // SOL-PERP market params: baseLotsDecimals 2 (0.01 SOL per lot)
      exchange: {
        market: (symbol: string) => (symbol === "SOL" ? { baseLotsDecimals: 2 } : undefined),
      },
      orderPackets: {
        buildMarketOrderPacket: async (p: { side: number; baseUnits: number }) => ({
          side: p.side,
          numBaseLots: actual.baseUnitsToBaseLotsWithMarketParams(p.baseUnits, {
            baseLotsDecimals: 2,
          }),
        }),
      },
      ixs: {
        buildPlaceMarketOrder: async ({ authority }: { authority: string }) => ({
          programAddress: PHOENIX_PROGRAM,
          accounts: [{ address: authority, role: 3 }],
          data: new Uint8Array([0x5a, 0x76, 0xc0, 0xfc]),
        }),
      },
      dispose: () => undefined,
    }),
  };
});

vi.mock("@/services/solana/rpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/rpc")>()),
  getOrbitFlareConnection: () => h.conn,
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({
    publicKey: { toBase58: () => ACTIVE_TRADER },
    signTransaction: (tx: unknown) => h.signTransaction(tx),
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

function txBase64(payer: PublicKey, signer?: Keypair): string {
  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: BLOCKHASH,
    instructions: [],
  }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  if (signer) tx.sign([signer]);
  return Buffer.from(tx.serialize()).toString("base64");
}

function droppedConfirm(strategy: { abortSignal?: AbortSignal }) {
  return new Promise((_, reject) => {
    strategy.abortSignal?.addEventListener("abort", () => reject(strategy.abortSignal?.reason));
  });
}

function jsonRequest(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  h.conn = {
    getLatestBlockhash: vi.fn(async () => ({ blockhash: BLOCKHASH, lastValidBlockHeight: 1 })),
    // Live 4RUn Jupiter Prediction order: 213012194 -> 207142194 lamports in simulation
    simulateTransaction: vi.fn(async () => ({
      value: { err: null, unitsConsumed: 74_099, accounts: [{ lamports: 207_142_194 }] },
    })),
    getBalance: vi.fn(async () => 213_012_194),
    sendRawTransaction: vi.fn(async () => "5igDropped"),
    confirmTransaction: vi.fn(droppedConfirm),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useWorkspaceStore.setState({ locale: "en" });
});

const deltaPlan: DetailedHedgePlan = {
  id: "ctx-delta-sol",
  ruleId: "deltaNeutralizer",
  kind: "phoenix_delta_hedge",
  targetAsset: "SOL",
  severity: "warning",
  venue: "phoenix",
  title: "Short SOL-PERP on Phoenix (50% Delta)",
  plainSummary: "Linear hedge on Phoenix Perps.",
  upfrontCostUsd: 0.0012,
  collateralRequiredUsd: 1.17,
  projectedProtectionUsd: 0.7,
  preventsLiquidation: false,
  linearOrder: {
    market: "SOL-PERP",
    side: "SHORT",
    sizeUsd: 3.5,
    leverage: 3,
    collateralRequiredUsd: 1.17,
    deltaBeforeUsd: 7,
    deltaAfterUsd: 3.5,
  },
};

// Shape of buildEventInsurancePlan when the matched strike sits outside the stress range
const outOfRangePlan: DetailedHedgePlan = {
  id: "event-ins-sol",
  ruleId: "eventConcentrationGuard",
  kind: "event_insurance",
  targetAsset: "SOL",
  severity: "warning",
  venue: "jupiter-prediction",
  title: "Event Insurance: SOL Downside Put",
  plainSummary:
    'Pay $18 USDC (1.2% of Net Worth) for 100 YES shares on "What price will Solana hit in 2026? (↓ 40)". Pays $100 only if SOL falls to $40 (-43.1%), outside the -30% to +20% stress range; max loss is $18.',
  upfrontCostUsd: 18,
  collateralRequiredUsd: 0,
  projectedProtectionUsd: 82,
  preventsLiquidation: false,
  matchedMarket: {
    marketId: "POLY-1",
    question: "What price will Solana hit in 2026? (↓ 40)",
    outcome: "YES",
    pricePerShare: 0.18,
    shares: 100,
    maxPayoutUsd: 100,
  },
};

const minimumDepositPlan: DetailedHedgePlan = {
  id: "ctx-pred-hedge-1",
  ruleId: "resolutionCountdownGuard",
  kind: "event_insurance",
  severity: "warning",
  venue: "jupiter-prediction",
  title: "Buy 4 NO shares ($3)",
  plainSummary: "Counter-hedge at $0.70/share. Pays $4 if outcome resolves NO.",
  upfrontCostUsd: 2.8,
  collateralRequiredUsd: 0,
  projectedProtectionUsd: 1.2,
  preventsLiquidation: false,
  insuranceEfficiencyRatio: 4 / 2.8,
  matchedMarket: {
    marketId: "POLY-701502",
    question: "Test market",
    outcome: "NO",
    pricePerShare: 0.7,
    shares: 4,
    maxPayoutUsd: 4,
  },
};

function builtFor(
  venue: BuiltHedgeTransaction["venue"],
  quote: Partial<BuiltHedgeTransaction["quoteSummary"]> = {}
): BuiltHedgeTransaction {
  return {
    transactionBase64: txBase64(new PublicKey(ACTIVE_TRADER)),
    venue,
    simulation: { ok: true, unitsConsumed: 74_099, error: null, solDebit: 0.00587 },
    quoteSummary: {
      estimatedFeeUsd: 0.11,
      expectedSharesOrUnits: 100,
      expectedPayoutOrNotionalUsd: 100,
      ...quote,
    },
  };
}

describe("Phoenix build quote and priority fee (C2, C4)", () => {
  it("quotes the base lots actually signed and carries a compute unit price", async () => {
    const built = await buildPhoenixDeltaHedgeTransaction({
      ownerPubkey: ACTIVE_TRADER,
      symbol: "SOL",
      side: "SHORT",
      sizeUsd: 3.5,
    });

    // 3.5 / 70.555 = 0.0496 SOL -> 4 lots of 0.01 SOL signed
    expect(built.quoteSummary.expectedSharesOrUnits).toBe(0.04);
    expect(built.quoteSummary.expectedPayoutOrNotionalUsd).toBeCloseTo(0.04 * 70.555, 6);

    const tx = VersionedTransaction.deserialize(Buffer.from(built.transactionBase64, "base64"));
    const keys = tx.message.staticAccountKeys;
    const priceIx = tx.message.compiledInstructions.find(
      (ix) => keys[ix.programIdIndex]?.toBase58() === COMPUTE_BUDGET && ix.data[0] === 3
    );
    expect(priceIx).toBeDefined();
    expect(Buffer.from(priceIx!.data).readBigUInt64LE(1)).toBeGreaterThan(0n);
    expect(
      tx.message.compiledInstructions.some(
        (ix) => keys[ix.programIdIndex]?.toBase58() === PHOENIX_PROGRAM
      )
    ).toBe(true);
    expect(built.simulation.ok).toBe(true);
  });

  it("refuses an order smaller than one Phoenix lot instead of building an empty one", async () => {
    // 0.1 / 70.555 = 0.0014 SOL -> 0 lots of 0.01 SOL
    await expect(
      buildPhoenixDeltaHedgeTransaction({
        ownerPubkey: ACTIVE_TRADER,
        symbol: "SOL",
        side: "SHORT",
        sizeUsd: 0.1,
      })
    ).rejects.toThrow(/at least one Phoenix lot/);
    expect(h.conn.simulateTransaction).not.toHaveBeenCalled();
  });
});

describe("SOL debit from the simulation (C3)", () => {
  it("reports the fee payer's SOL debit measured by the simulation", async () => {
    const payer = Keypair.generate().publicKey;
    const sim = await simulateBase64Transaction(txBase64(payer));
    expect(sim.ok).toBe(true);
    expect(sim.solDebit).toBeCloseTo(0.00587, 9);
    expect(h.conn.simulateTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        accounts: { encoding: "base64", addresses: [payer.toBase58()] },
      })
    );
  });
});

describe("submit route (C5, C6)", () => {
  it("answers 'not confirmed' with the signature inside the route's time budget", async () => {
    const payer = Keypair.generate();
    const timer = new AbortController();
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);

    const pending = broadcastSignedTransaction(txBase64(payer.publicKey, payer));
    await waitFor(() => expect(h.conn.confirmTransaction).toHaveBeenCalled());
    timer.abort(new DOMException("signal timed out", "TimeoutError"));

    await expect(pending).resolves.toEqual({
      signature: "5igDropped",
      solscanUrl: "https://solscan.io/tx/5igDropped",
      confirmed: false,
    });
    expect(timeoutSpy).toHaveBeenCalledTimes(1);
    expect(typeof maxDuration).toBe("number");
    expect(timeoutSpy.mock.calls[0]![0]).toBeLessThanOrEqual(maxDuration * 1000 - 15_000);
  });

  it("rejects bytes that are not a signed transaction with 400 and never reaches the RPC", async () => {
    const garbage = Buffer.alloc(96, 0xff).toString("base64");
    const unsigned = txBase64(Keypair.generate().publicKey);
    for (const signedTransactionBase64 of [garbage, unsigned]) {
      const res = await submitPost(
        jsonRequest("http://localhost/api/hedge/submit", { signedTransactionBase64 })
      );
      expect(res.status).toBe(400);
    }
    expect(h.conn.sendRawTransaction).not.toHaveBeenCalled();
  });

  it("relays a signed transaction and reports a confirmed one", async () => {
    h.conn.confirmTransaction!.mockResolvedValue({ value: { err: null } });
    const payer = Keypair.generate();
    const res = await submitPost(
      jsonRequest("http://localhost/api/hedge/submit", {
        signedTransactionBase64: txBase64(payer.publicKey, payer),
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ signature: "5igDropped", confirmed: true });
    expect(h.conn.sendRawTransaction).toHaveBeenCalledTimes(1);
  });
});

describe("useHedgeExecution error answers (C5)", () => {
  let signMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    signMock = vi.fn(async (tx: VersionedTransaction) => tx);
    h.signTransaction = signMock as unknown as (tx: unknown) => Promise<unknown>;
  });

  function stubFetch(build: () => Response, submit: () => Response) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (url === "/api/hedge/build" ? build() : submit()))
    );
  }

  async function executeError(plan: DetailedHedgePlan): Promise<Error> {
    const { result } = renderHook(() => useHedgeExecution());
    return result.current.executePlan(plan).then(
      () => new Error("resolved"),
      (e: Error) => e
    );
  }

  it("gives a readable message for a non-JSON 504 after signing", async () => {
    stubFetch(
      () => new Response(JSON.stringify(builtFor("phoenix")), { status: 200 }),
      () =>
        new Response("An error occurred with your deployment\n\nFUNCTION_INVOCATION_TIMEOUT", {
          status: 504,
        })
    );
    const err = await executeError(deltaPlan);
    expect(signMock).toHaveBeenCalledTimes(1);
    expect(err.message).toMatch(/HTTP 504/);
    expect(err.message).not.toMatch(/JSON|Unexpected token/);
  });

  it("gives a readable message for a non-JSON build error", async () => {
    stubFetch(
      () => new Response("<html><body>502 Bad Gateway</body></html>", { status: 502 }),
      () => new Response("{}", { status: 500 })
    );
    const err = await executeError(deltaPlan);
    expect(signMock).not.toHaveBeenCalled();
    expect(err.message).toMatch(/HTTP 502/);
    expect(err.message).not.toMatch(/JSON|Unexpected token/);
  });

  it("surfaces a dropped transaction as not confirmed, with its signature", async () => {
    stubFetch(
      () => new Response(JSON.stringify(builtFor("phoenix")), { status: 200 }),
      () =>
        new Response(
          JSON.stringify({
            signature: "5igDropped",
            solscanUrl: "https://solscan.io/tx/5igDropped",
            confirmed: false,
          }),
          { status: 202 }
        )
    );
    const err = await executeError(deltaPlan);
    expect(err.message).toMatch(/not confirmed/i);
    expect(err.message).toContain("5igDropped");
  });
});

describe("spot-only Phoenix delta plan (C7)", () => {
  it("dry-builds through the build route and reaches the wallet for an active trader", async () => {
    const base = buildShowcaseSnapshot();
    const snapshot = {
      ...base,
      perpPositions: [],
      predictionPositions: [],
      restingOrders: [],
      spotAssets: [
        {
          walletAddress: ACTIVE_TRADER,
          mint: "So11111111111111111111111111111111111111112",
          symbol: "SOL",
          amount: 10,
          priceUsd: 70,
          valueUsd: 700,
          isStablecoin: false,
        },
        {
          walletAddress: ACTIVE_TRADER,
          mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
          symbol: "USDC",
          amount: 200,
          priceUsd: 1,
          valueUsd: 200,
          isStablecoin: true,
        },
      ],
    };
    const workspace = createPresetWorkspace("wealth");
    workspace.hedgeRules.deltaNeutralizer.enabled = true;
    const plans = evaluatePlaybook(analyzePortfolio(snapshot), workspace, [], snapshot).filter(
      (p) => p.kind === "phoenix_delta_hedge"
    );
    expect(plans.map((p) => p.id)).toContain("delta-neut-sol");

    const signMock = vi.fn(async (tx: VersionedTransaction) => tx);
    h.signTransaction = signMock as unknown as (tx: unknown) => Promise<unknown>;
    const buildStatuses: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url !== "/api/hedge/build") {
          return new Response(JSON.stringify({ signature: "5ig", confirmed: true }));
        }
        const res = await buildPost(
          jsonRequest("http://localhost/api/hedge/build", JSON.parse(String(init.body)))
        );
        buildStatuses.push(res.status);
        return res;
      })
    );

    const { result } = renderHook(() => useHedgeExecution());
    for (const plan of plans) {
      await expect(result.current.executePlan(plan)).resolves.toEqual({
        signature: "5ig",
        mode: "mainnet",
      });
    }
    expect(buildStatuses).toEqual(plans.map(() => 200));
    expect(signMock).toHaveBeenCalledTimes(plans.length);
  });
});

describe("ProtectSheet honesty (C1, C3, C5, C8)", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);

  function renderSheet(
    plans: DetailedHedgePlan[],
    onExecutePlan: React.ComponentProps<typeof ProtectSheet>["onExecutePlan"] = vi.fn()
  ) {
    return render(
      <ProtectSheet
        plans={plans}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={false}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
        onExecutePlan={onExecutePlan}
      />
    );
  }

  it("shows no offset or 'Active' target when no payout is modelled in range, in EN and FR", async () => {
    let finish: (v: { signature: string; mode: "mainnet" }) => void = () => undefined;
    renderSheet([outOfRangePlan], (_plan, onBuilt) => {
      onBuilt?.(builtFor("jupiter-prediction"));
      return new Promise((resolve) => {
        finish = resolve;
      });
    });

    expect(screen.queryByText("Max Payout / Offset")).toBeNull();
    expect(screen.queryByText("Active")).toBeNull();
    expect(screen.queryByText(/^\+\$/)).toBeNull();
    expect(screen.getByText(/No payout is modelled in the displayed range/)).toBeTruthy();

    act(() => useWorkspaceStore.setState({ locale: "fr" }));
    expect(screen.getByText(/Aucun paiement n'est modélisé dans la plage affichée/)).toBeTruthy();

    fireEvent.click(screen.getByText("Confirmer & signer dans le wallet"));
    expect(await screen.findByText(/100 contrats/)).toBeTruthy();
    expect(screen.queryByText(/^\+\$/)).toBeNull();

    await act(async () => finish({ signature: "5ig", mode: "mainnet" }));
    await waitFor(() => expect(screen.getByText("Partager sur X")).toBeTruthy());
    expect(screen.queryByText(/^\+\$/)).toBeNull();
    expect(screen.getByText(/Aucun paiement n'est modélisé/)).toBeTruthy();
  });

  it("replaces the hard-coded gas figure with the simulated SOL debit", async () => {
    renderSheet([outOfRangePlan], (_plan, onBuilt) => {
      onBuilt?.(builtFor("jupiter-prediction"));
      return new Promise(() => undefined);
    });
    expect(screen.queryByText("~0.00001 SOL")).toBeNull();
    fireEvent.click(screen.getByText("Confirm & Sign in Wallet"));
    expect(await screen.findByText(/0\.005870 SOL/)).toBeTruthy();
    expect(screen.getByText(/fee \+ rent/i)).toBeTruthy();
  });

  it("ignores a second slide gesture while an execution is in flight", () => {
    const onExecutePlan = vi.fn(() => new Promise<never>(() => undefined));
    renderSheet([deltaPlan], onExecutePlan);
    const knob = screen.getByLabelText("Slide to confirm in Wallet");
    Object.defineProperty(knob.parentElement!, "clientWidth", { value: 300 });
    fireEvent.mouseDown(knob, { clientX: 0 });
    act(() => {
      window.dispatchEvent(new MouseEvent("mousemove", { clientX: 240 }));
      window.dispatchEvent(new MouseEvent("mousemove", { clientX: 250 }));
    });
    expect(onExecutePlan).toHaveBeenCalledTimes(1);
  });

  it("shows the signed deposit, not the plan's spend, in the heading and summary", async () => {
    let finish: (v: { signature: string; mode: "mainnet" }) => void = () => undefined;
    renderSheet([minimumDepositPlan], () => new Promise((resolve) => (finish = resolve)));

    expect(screen.queryByText(/\(\$3\)/)).toBeNull();
    expect(screen.queryByText(/Pays \$4/)).toBeNull();
    expect(screen.getByText("Buy ~7 NO shares ($5.00)")).toBeTruthy();
    expect(screen.getByText(/\$5\.00 buys about 7 NO shares at \$0\.70/)).toBeTruthy();

    fireEvent.click(screen.getByText("Confirm & Sign in Wallet"));
    await act(async () => finish({ signature: "5ig", mode: "mainnet" }));
    await waitFor(() => expect(screen.getByText("Share on X")).toBeTruthy());
    expect(screen.getByText("Buy ~7 NO shares ($5.00)")).toBeTruthy();
    expect(screen.queryByText(/\(\$3\)/)).toBeNull();
  });
});
