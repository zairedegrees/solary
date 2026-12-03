import { DEFAULT_MARKET_ORDER_SLIPPAGE, Side } from "@ellipsis-labs/rise";
import { Keypair, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { useHedgeExecution } from "@/hooks/useHedgeExecution";
import { analyzePortfolio, type DetailedHedgePlan } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import {
  buildPhoenixDeltaHedgeTransaction,
  type BuiltHedgeTransaction,
} from "@/services/solana/hedgeBuilder";

// jsdom installs its own Uint8Array, which fails web3.js's Buffer instanceof checks on serialize.
globalThis.Uint8Array = Object.getPrototypeOf(Buffer.prototype).constructor;

const ACTIVE_TRADER = "BdHBxJjFrR8Ra6wQfp3P5VyinXm7u2EcJ1CRwtN38BBA";
const NO_PHOENIX_ACCOUNT = "Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6";

const h = vi.hoisted(() => ({
  traderState: null as unknown,
  packetCalls: [] as Array<Record<string, unknown>>,
  placeCalls: 0,
  signTransaction: null as unknown as (tx: unknown) => Promise<unknown>,
}));

vi.mock("@ellipsis-labs/rise", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ellipsis-labs/rise")>();
  return {
    ...actual,
    createPhoenixClient: () => ({
      api: {
        traders: () => ({ getTraderStateSnapshot: async () => h.traderState }),
        // Trimmed from GET https://perp-api.phoenix.trade/v1/view/orderbook/SOL
        orderbook: () => ({
          getOrderbook: async () => ({
            slot: 477141444,
            symbol: "SOL",
            bids: [[70.55, 19.0]],
            asks: [[70.56, 118.28]],
            mid: 70.555,
          }),
        }),
      },
      exchange: { market: () => ({ baseLotsDecimals: 2 }) },
      orderPackets: {
        buildMarketOrderPacket: async (params: Record<string, unknown>) => {
          h.packetCalls.push(params);
          return { side: params.side };
        },
      },
      ixs: {
        buildPlaceMarketOrder: async ({ authority }: { authority: string }) => {
          h.placeCalls += 1;
          return {
            programAddress: "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih",
            accounts: [{ address: authority, role: 3 }],
            data: new Uint8Array([0x5a, 0x76, 0xc0, 0xfc]),
          };
        },
      },
      dispose: () => undefined,
    }),
  };
});

vi.mock("@/services/solana/rpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/rpc")>()),
  getOrbitFlareConnection: () => ({
    getLatestBlockhash: async () => ({
      blockhash: "GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS",
      lastValidBlockHeight: 1,
    }),
    simulateTransaction: async () => ({ value: { err: null, unitsConsumed: 323_429 } }),
  }),
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({
    publicKey: { toBase58: () => "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P" },
    signTransaction: (tx: unknown) => h.signTransaction(tx),
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

// Trimmed from GET https://perp-api.phoenix.trade/v1/trader/state/<wallet>
function traderState(funded: boolean) {
  return {
    authority: funded ? ACTIVE_TRADER : NO_PHOENIX_ACCOUNT,
    traderPdaIndex: 0,
    slot: 477140682,
    slotIndex: 254,
    snapshot: {
      version: 1,
      capabilities: {
        flags: funded ? 62 : 0,
        state: funded ? "cold" : "uninitialized",
        capabilities: {
          placeLimitOrder: { immediate: false, viaColdActivation: funded },
          placeMarketOrder: { immediate: funded, viaColdActivation: false },
          riskIncreasingTrade: { immediate: funded, viaColdActivation: false },
          riskReducingTrade: { immediate: funded, viaColdActivation: false },
          depositCollateral: { immediate: funded, viaColdActivation: false },
          withdrawCollateral: { immediate: funded, viaColdActivation: false },
        },
      },
      makerFeeOverrideMultiplier: 1,
      takerFeeOverrideMultiplier: funded ? 0 : 1,
      subaccounts: funded ? [{ subaccountIndex: 0, sequence: 0, collateral: "81145259" }] : [],
    },
  };
}

function unsignedTxBase64(): string {
  const msg = new TransactionMessage({
    payerKey: Keypair.generate().publicKey,
    recentBlockhash: "GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS",
    instructions: [],
  }).compileToV0Message();
  return Buffer.from(new VersionedTransaction(msg).serialize()).toString("base64");
}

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

const switchPlan: DetailedHedgePlan = {
  id: "ctx-switch-btc",
  ruleId: "feeBleedGuard",
  kind: "phoenix_venue_switch",
  targetAsset: "BTC",
  severity: "critical",
  venue: "phoenix",
  title: "Switch BTC-PERP to Phoenix Perps",
  plainSummary: "Save $12/mo in carry.",
  upfrontCostUsd: 1.04,
  collateralRequiredUsd: 182.8,
  projectedProtectionUsd: 11.95,
  preventsLiquidation: false,
};

const insurancePlan: DetailedHedgePlan = {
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

// Shape of POST /api/hedge/build for event_insurance (quote trimmed from a live dry-build)
function builtInsurance(): BuiltHedgeTransaction {
  return {
    transactionBase64: unsignedTxBase64(),
    venue: "jupiter-prediction",
    simulation: { ok: true, unitsConsumed: 51_599, error: null },
    quoteSummary: {
      estimatedFeeUsd: 0.131585,
      expectedSharesOrUnits: 16.44,
      expectedPayoutOrNotionalUsd: 16.44,
      depositMintUsed: "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD",
    },
  };
}

describe("Phoenix hedge builder (server)", () => {
  beforeEach(() => {
    h.packetCalls = [];
    h.placeCalls = 0;
  });

  it("refuses a wallet with no funded Phoenix account and builds nothing", async () => {
    h.traderState = traderState(false);
    await expect(
      buildPhoenixDeltaHedgeTransaction({
        ownerPubkey: NO_PHOENIX_ACCOUNT,
        symbol: "SOL",
        side: "SHORT",
        sizeUsd: 3.5,
      })
    ).rejects.toThrow(/Phoenix account with deposited collateral is required/);
    expect(h.placeCalls).toBe(0);
  });

  it("sizes from the server Phoenix mid, bounds price at the SDK slippage, and sets a CU limit", async () => {
    h.traderState = traderState(true);
    const absurdClientMark = {
      ownerPubkey: ACTIVE_TRADER,
      symbol: "SOL",
      side: "SHORT" as const,
      sizeUsd: 3.5,
      markPrice: 0.7,
    };
    const built = await buildPhoenixDeltaHedgeTransaction(absurdClientMark);
    await buildPhoenixDeltaHedgeTransaction({ ...absurdClientMark, side: "LONG" });

    const [short, long] = h.packetCalls;
    expect(short).toMatchObject({ symbol: "SOL", side: Side.Ask, baseUnits: 0.0496 });
    expect(short?.priceLimitUsd as number).toBeCloseTo(
      70.555 * (1 - DEFAULT_MARKET_ORDER_SLIPPAGE),
      6
    );
    expect(long).toMatchObject({ side: Side.Bid, baseUnits: 0.0496 });
    expect(long?.priceLimitUsd as number).toBeCloseTo(
      70.555 * (1 + DEFAULT_MARKET_ORDER_SLIPPAGE),
      6
    );

    const tx = VersionedTransaction.deserialize(Buffer.from(built.transactionBase64, "base64"));
    const keys = tx.message.staticAccountKeys;
    const [budgetIx, , orderIx] = tx.message.compiledInstructions;
    expect(keys[budgetIx!.programIdIndex]?.toBase58()).toBe(
      "ComputeBudget111111111111111111111111111111"
    );
    expect(budgetIx!.data[0]).toBe(2);
    expect(Buffer.from(budgetIx!.data).readUInt32LE(1)).toBeGreaterThanOrEqual(500_000);
    expect(
      keys[orderIx!.programIdIndex]?.equals(
        new PublicKey("EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih")
      )
    ).toBe(true);
    expect(built.simulation.ok).toBe(true);
  });
});

describe("useHedgeExecution (client)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let signMock: ReturnType<typeof vi.fn>;
  let buildResponse: unknown;

  beforeEach(() => {
    signMock = vi.fn(async (tx: VersionedTransaction) => tx);
    h.signTransaction = signMock as unknown as (tx: unknown) => Promise<unknown>;
    fetchMock = vi.fn(async (url: string) =>
      url === "/api/hedge/build"
        ? new Response(JSON.stringify(buildResponse), { status: 200 })
        : new Response(JSON.stringify({ signature: "5ig" }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("never builds or asks for a signature on a venue switch", async () => {
    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.executePlan(switchPlan)).rejects.toThrow(/manual/i);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(signMock).not.toHaveBeenCalled();
  });

  it("stops before the wallet when the pre-flight simulation failed", async () => {
    buildResponse = {
      transactionBase64: unsignedTxBase64(),
      venue: "phoenix",
      simulation: {
        ok: false,
        unitsConsumed: 6708,
        error: '{"InstructionError":[0,"InvalidAccountData"]}',
      },
      quoteSummary: {
        estimatedFeeUsd: 0,
        expectedSharesOrUnits: 0,
        expectedPayoutOrNotionalUsd: 0,
      },
    };
    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.executePlan(deltaPlan)).rejects.toThrow(/InvalidAccountData/);
    expect(signMock).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;
    expect(body).toEqual({
      kind: "phoenix_delta_hedge",
      ownerPubkey: "4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P",
      symbol: "SOL",
      side: "SHORT",
      sizeUsd: 3.5,
    });
  });

  it("reports the build to the caller before signing the $5 minimum deposit", async () => {
    buildResponse = builtInsurance();
    const onBuilt = vi.fn(() => expect(signMock).not.toHaveBeenCalled());
    const { result } = renderHook(() => useHedgeExecution());
    const res = await result.current.executePlan(insurancePlan, onBuilt);
    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;
    expect(body.spendUsd).toBe(5);
    expect(onBuilt).toHaveBeenCalledWith(buildResponse);
    expect(signMock).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ signature: "5ig", mode: "mainnet" });
  });
});

describe("ProtectSheet pre-sign honesty", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);

  function renderSheet(plans: DetailedHedgePlan[], isWatchOnly: boolean, onExecutePlan = vi.fn()) {
    return render(
      <ProtectSheet
        plans={plans}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={isWatchOnly}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
        onExecutePlan={onExecutePlan}
      />
    );
  }

  it("does not offer one-click signing for a venue switch", () => {
    const onExecutePlan = vi.fn();
    const { unmount } = renderSheet([switchPlan], false, onExecutePlan);
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();
    expect(screen.queryByText("Slide to confirm in Wallet")).toBeNull();
    expect(screen.getByText(/does not sign venue switches/i)).toBeTruthy();
    unmount();

    renderSheet([switchPlan], true, onExecutePlan);
    expect(screen.queryByText(/Preview confirmation/i)).toBeNull();
    expect(onExecutePlan).not.toHaveBeenCalled();
  });

  it("shows the deposit that will be signed and no simulation claim before a build", () => {
    renderSheet([insurancePlan], false);
    expect(screen.getByText("$5.00")).toBeTruthy();
    expect(screen.getByText(/\$5 minimum/i)).toBeTruthy();
    expect(screen.queryByText("$2.80")).toBeNull();
    expect(screen.queryByText(/Passed/)).toBeNull();
    expect(screen.queryByText("OrbitFlare Mainnet · Non-custodial")).toBeNull();
  });

  it("shows the build quote while signing and on the receipt", async () => {
    let finishSigning: (v: { signature: string; mode: "mainnet" }) => void = () => undefined;
    const onExecutePlan = vi.fn(
      (_plan: DetailedHedgePlan, onBuilt?: (built: BuiltHedgeTransaction) => void) => {
        onBuilt?.(builtInsurance());
        return new Promise<{ signature: string; mode: "mainnet" }>((resolve) => {
          finishSigning = resolve;
        });
      }
    );
    renderSheet([insurancePlan], false, onExecutePlan);
    fireEvent.click(screen.getByText("Confirm & Sign in Wallet"));

    expect(await screen.findByText(/16\.44 contracts/)).toBeTruthy();
    expect(screen.getByText(/Passed/)).toBeTruthy();
    expect(screen.getByText("+$11")).toBeTruthy();
    expect(screen.getByText("3.3×")).toBeTruthy();

    await act(async () => finishSigning({ signature: "5ig", mode: "mainnet" }));
    await waitFor(() => expect(screen.getByText("Share on X")).toBeTruthy());
    expect(screen.getByText("$5.00")).toBeTruthy();
    expect(screen.getByText("+$11")).toBeTruthy();
  });
});
