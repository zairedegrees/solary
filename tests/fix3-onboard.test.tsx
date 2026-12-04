import {
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as buildPost } from "@/app/api/hedge/build/route";
import { GET as accountGet, POST as accountPost } from "@/app/api/hedge/phoenix-account/route";
import { POST as submitPost } from "@/app/api/hedge/submit/route";
import { ProtectSheet } from "@/components/protect/ProtectSheet";
import { useHedgeExecution, type PhoenixOnboarding } from "@/hooks/useHedgeExecution";
import { analyzePortfolio, type DetailedHedgePlan } from "@/lib/quant";
import { buildShowcaseSnapshot } from "@/lib/showcaseData";
import type { BuiltOnboardingTransaction } from "@/services/solana/hedgeBuilder";
import { useWorkspaceStore } from "@/stores/workspaceStore";

// jsdom installs its own Uint8Array, which fails web3.js's Buffer instanceof checks on serialize.
globalThis.Uint8Array = Object.getPrototypeOf(Buffer.prototype).constructor;

const PHOENIX_API = "https://perp-api.phoenix.trade";
const PHOENIX_PROGRAM = "EtrnLzgbS7nMMy5fbD42kXiUzGg8XQzJ972Xtk1cjWih";
const ONBOARDER = "EzkM8YbCkBLaCqX2cdxtMyxfTLpKui3mWQWnhe5w2P4Z";
const BLOCKHASH = "GdxfTLSsdSY37G6fZoYtdGDSfgFnbT2EmRpuePZxWShS";
const TRADER_PDA = "XDi1iHBa7jwixKUbNcK96tibFwqYyVSKzDP25hYUepK";

const h = vi.hoisted(() => ({
  conn: {} as Record<string, ReturnType<typeof vi.fn>>,
  wallet: null as unknown as { publicKey: unknown; signTransaction: ReturnType<typeof vi.fn> },
  buildDepositIxs: null as unknown as ReturnType<typeof vi.fn>,
}));

vi.mock("@ellipsis-labs/rise", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ellipsis-labs/rise")>();
  return {
    ...actual,
    // Real HTTP client over the stubbed fetch; only the deposit ix builder is faked.
    createPhoenixClient: (config: Parameters<typeof actual.createPhoenixClient>[0]) => ({
      ...actual.createPhoenixClient(config),
      ixs: { buildDepositIxs: (params: unknown) => h.buildDepositIxs(params) },
    }),
  };
});

vi.mock("@/services/solana/rpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/solana/rpc")>()),
  getOrbitFlareConnection: () => h.conn,
}));

vi.mock("@solana/wallet-adapter-react", () => ({ useWallet: () => h.wallet }));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

const WALLET = Keypair.generate();
const OWNER = WALLET.publicKey.toBase58();

// GET /v1/trader/state/Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6 (wallet without a Phoenix account)
const uninitializedState = {
  authority: OWNER,
  traderPdaIndex: 0,
  slot: 477140686,
  slotIndex: 191,
  snapshot: {
    version: 1,
    capabilities: {
      flags: 0,
      state: "uninitialized",
      capabilities: {
        placeLimitOrder: { immediate: false },
        placeMarketOrder: { immediate: false },
        riskIncreasingTrade: { immediate: false },
        riskReducingTrade: { immediate: false },
        depositCollateral: { immediate: false },
        withdrawCollateral: { immediate: false },
      },
    },
    makerFeeOverrideMultiplier: 1.0,
    takerFeeOverrideMultiplier: 1.0,
    subaccounts: [] as Array<{ subaccountIndex: number; sequence: number; collateral: string }>,
  },
};

function stateWithCollateral(collateral: string) {
  return {
    ...uninitializedState,
    snapshot: {
      ...uninitializedState.snapshot,
      subaccounts: [{ subaccountIndex: 0, sequence: 0, collateral }],
    },
  };
}

// Shape of POST /v1/exchange/build-register-ixs for Hdf9 (2 instructions, onboarder co-signs)
function registerIxsResponse(includeRegisterTrader = true) {
  return {
    instructions: [
      {
        programId: PHOENIX_PROGRAM,
        keys: [
          { pubkey: OWNER, isSigner: true, isWritable: true },
          { pubkey: TRADER_PDA, isSigner: false, isWritable: true },
        ],
        data: [12, 0, 128, 0],
      },
      {
        programId: PHOENIX_PROGRAM,
        keys: [
          { pubkey: ONBOARDER, isSigner: true, isWritable: false },
          { pubkey: TRADER_PDA, isSigner: false, isWritable: true },
        ],
        data: [57, 1, 2, 3],
      },
    ].slice(includeRegisterTrader ? 0 : 1),
    traderPda: TRADER_PDA,
    traderOnboarder: ONBOARDER,
    txFeePayer: OWNER,
    maxPositions: 128,
    includeRegisterTrader,
  };
}

function registerTxBase64(signed: boolean): string {
  const ixs = registerIxsResponse().instructions.map(
    (ix) =>
      new TransactionInstruction({
        programId: new PublicKey(ix.programId),
        keys: ix.keys.map((k) => ({ ...k, pubkey: new PublicKey(k.pubkey) })),
        data: Buffer.from(ix.data),
      })
  );
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: WALLET.publicKey,
      recentBlockhash: BLOCKHASH,
      instructions: ixs,
    }).compileToV0Message()
  );
  if (signed) tx.sign([WALLET]);
  return Buffer.from(tx.serialize()).toString("base64");
}

function jsonRequest(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

type PhoenixHandler = (body: unknown) => Response;

/** Routes app calls to the real route handlers and Phoenix calls to fakes. */
function stubFetch(phoenix: Record<string, PhoenixHandler>) {
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method, body });
      if (url === "/api/hedge/build") return buildPost(jsonRequest(`http://localhost${url}`, body));
      if (url === "/api/hedge/submit")
        return submitPost(jsonRequest(`http://localhost${url}`, body));
      if (url.startsWith("/api/hedge/phoenix-account")) {
        return method === "POST"
          ? accountPost(jsonRequest(`http://localhost${url}`, body))
          : accountGet(new Request(`http://localhost${url}`) as unknown as NextRequest);
      }
      const handler = phoenix[`${method} ${url.replace(PHOENIX_API, "").split("?")[0]}`];
      return handler ? handler(body) : json({ error: "not_found" }, 404);
    })
  );
  return calls;
}

const sendRegisterOk: PhoenixHandler = () =>
  json({
    signature: "5igPhoenix",
    traderPda: TRADER_PDA,
    traderOnboarder: ONBOARDER,
    txFeePayer: OWNER,
    maxPositions: 128,
    includeRegisterTrader: true,
  });

const sendRegisterRefused: PhoenixHandler = () =>
  json({ error: "not_whitelisted", message: "Trader authority is not whitelisted" }, 403);

beforeEach(() => {
  h.conn = {
    getLatestBlockhash: vi.fn(async () => ({ blockhash: BLOCKHASH, lastValidBlockHeight: 1 })),
    // Live dry run for Hdf9: 24,623 CU, fee payer debited 0.027889 SOL
    simulateTransaction: vi.fn(async () => ({
      value: {
        err: null,
        unitsConsumed: 24_623,
        accounts: [{ lamports: 137_700_000 - 27_889_000 }],
      },
    })),
    getBalance: vi.fn(async () => 137_700_000),
    sendRawTransaction: vi.fn(async () => "5igRpc"),
    confirmTransaction: vi.fn(async () => ({ value: { err: null } })),
  };
  h.wallet = {
    publicKey: WALLET.publicKey,
    signTransaction: vi.fn(async (tx: VersionedTransaction) => {
      tx.sign([WALLET]);
      return tx;
    }),
  };
  h.buildDepositIxs = vi.fn(async ({ authority }: { authority: string }) => ({
    instructions: [
      {
        programAddress: PHOENIX_PROGRAM,
        accounts: [{ address: authority, role: 3 }],
        data: new Uint8Array([9, 9]),
      },
    ],
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  act(() => useWorkspaceStore.setState({ locale: "en" }));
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

describe("Phoenix account state read on the server (O5)", () => {
  async function stateFor(snapshot: unknown) {
    stubFetch({ [`GET /v1/trader/state/${OWNER}`]: () => json(snapshot) });
    const res = await accountGet(
      new Request(
        `http://localhost/api/hedge/phoenix-account?owner=${OWNER}`
      ) as unknown as NextRequest
    );
    return { status: res.status, body: (await res.json()) as { state?: string; error?: string } };
  }

  it("classifies no account, account without collateral and ready from the trader state", async () => {
    expect(await stateFor(uninitializedState)).toEqual({
      status: 200,
      body: { state: "no_account" },
    });
    expect((await stateFor(stateWithCollateral("0"))).body.state).toBe("no_collateral");
    expect((await stateFor(stateWithCollateral("81145259"))).body.state).toBe("ready");
  });

  it("answers a readable message when the state cannot be read", async () => {
    stubFetch({
      [`GET /v1/trader/state/${OWNER}`]: () => new Response("upstream down", { status: 503 }),
    });
    const res = await accountGet(
      new Request(
        `http://localhost/api/hedge/phoenix-account?owner=${OWNER}`
      ) as unknown as NextRequest
    );
    const body = (await res.json()) as { error: string };
    expect(res.status).toBe(502);
    expect(body.error).toMatch(/Could not read the Phoenix account.*HTTP 503/);
    expect(body.error).not.toMatch(/https?:\/\//);

    const bad = await accountGet(
      new Request("http://localhost/api/hedge/phoenix-account?owner=nope") as unknown as NextRequest
    );
    expect(bad.status).toBe(400);
  });
});

describe("registration build (O1)", () => {
  it("returns an unsigned registration paid by the wallet, with its simulated SOL debit", async () => {
    const calls = stubFetch({
      "POST /v1/exchange/build-register-ixs": () => json(registerIxsResponse()),
    });
    const res = await buildPost(
      jsonRequest("http://localhost/api/hedge/build", {
        kind: "phoenix_register",
        ownerPubkey: OWNER,
      })
    );
    expect(res.status).toBe(200);
    const built = (await res.json()) as BuiltOnboardingTransaction;
    expect(built.simulation).toMatchObject({ ok: true, unitsConsumed: 24_623 });
    expect(built.simulation.solDebit).toBeCloseTo(0.027889, 9);

    const tx = VersionedTransaction.deserialize(Buffer.from(built.transactionBase64, "base64"));
    expect(tx.message.staticAccountKeys[0]!.toBase58()).toBe(OWNER);
    expect(tx.message.header.numRequiredSignatures).toBe(2);
    expect(tx.signatures.every((sig) => sig.every((b) => b === 0))).toBe(true);
    expect(calls.find((c) => c.url.endsWith("/build-register-ixs"))?.body).toEqual({
      traderAuthority: OWNER,
      txFeePayer: OWNER,
      maxPositions: 128,
    });
  });

  it("refuses a registration for a wallet that already has an account", async () => {
    stubFetch({ "POST /v1/exchange/build-register-ixs": () => json(registerIxsResponse(false)) });
    const res = await buildPost(
      jsonRequest("http://localhost/api/hedge/build", {
        kind: "phoenix_register",
        ownerPubkey: OWNER,
      })
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(
      /already has a Phoenix account/
    );
    expect(h.conn.simulateTransaction).not.toHaveBeenCalled();
  });
});

describe("registration relay (O2)", () => {
  it("relays the signed registration to Phoenix send-register-ixs, never to the app RPC", async () => {
    const calls = stubFetch({ "POST /v1/exchange/send-register-ixs": sendRegisterOk });
    const signedTransactionBase64 = registerTxBase64(true);
    const res = await accountPost(
      jsonRequest("http://localhost/api/hedge/phoenix-account", { signedTransactionBase64 })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ signature: "5igPhoenix", confirmed: true });
    expect(calls.find((c) => c.url.endsWith("/send-register-ixs"))?.body).toEqual({
      transaction: signedTransactionBase64,
      traderAuthority: OWNER,
      txFeePayer: OWNER,
      maxPositions: 128,
      traderPdaIndex: 0,
      traderSubaccountIndex: 0,
    });
    expect(h.conn.sendRawTransaction).not.toHaveBeenCalled();
    expect(h.conn.confirmTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ signature: "5igPhoenix" }),
      "confirmed"
    );
  });

  it("turns a Phoenix refusal into a readable message", async () => {
    stubFetch({ "POST /v1/exchange/send-register-ixs": sendRegisterRefused });
    const res = await accountPost(
      jsonRequest("http://localhost/api/hedge/phoenix-account", {
        signedTransactionBase64: registerTxBase64(true),
      })
    );
    const { error } = (await res.json()) as { error: string };
    expect(res.status).toBe(502);
    expect(error).toBe(
      "Phoenix did not create the account: Trader authority is not whitelisted (HTTP 403)."
    );
  });

  it("rejects a payload that is not a signed versioned transaction before relaying", async () => {
    const calls = stubFetch({ "POST /v1/exchange/send-register-ixs": sendRegisterOk });
    for (const signedTransactionBase64 of [
      Buffer.alloc(96, 0xff).toString("base64"),
      registerTxBase64(false),
    ]) {
      const res = await accountPost(
        jsonRequest("http://localhost/api/hedge/phoenix-account", { signedTransactionBase64 })
      );
      expect(res.status).toBe(400);
    }
    expect(calls).toHaveLength(0);
    expect(h.conn.sendRawTransaction).not.toHaveBeenCalled();
  });
});

describe("useHedgeExecution onboarding steps (O2, O4)", () => {
  it("signs the registration once and sends it to the Phoenix relay route, not the RPC broadcast", async () => {
    const calls = stubFetch({
      "POST /v1/exchange/build-register-ixs": () => json(registerIxsResponse()),
      "POST /v1/exchange/send-register-ixs": sendRegisterOk,
    });
    const onBuilt = vi.fn();
    const { result } = renderHook(() => useHedgeExecution());
    await expect(
      result.current.phoenixOnboarding.run("register", deltaPlan, onBuilt)
    ).resolves.toEqual({ signature: "5igPhoenix" });

    expect(onBuilt).toHaveBeenCalledWith(
      expect.objectContaining({ simulation: expect.objectContaining({ ok: true }) })
    );
    expect(h.wallet.signTransaction).toHaveBeenCalledTimes(1);
    expect(calls.map((c) => `${c.method} ${c.url.replace(PHOENIX_API, "")}`)).toEqual([
      "POST /api/hedge/build",
      "POST /v1/exchange/build-register-ixs",
      "POST /api/hedge/phoenix-account",
      "POST /v1/exchange/send-register-ixs",
    ]);
    expect(h.conn.sendRawTransaction).not.toHaveBeenCalled();
  });

  it("surfaces Phoenix's refusal of the registration", async () => {
    stubFetch({
      "POST /v1/exchange/build-register-ixs": () => json(registerIxsResponse()),
      "POST /v1/exchange/send-register-ixs": sendRegisterRefused,
    });
    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.phoenixOnboarding.run("register", deltaPlan)).rejects.toThrow(
      "Phoenix did not create the account: Trader authority is not whitelisted (HTTP 403)."
    );
  });

  it("builds the deposit with the SDK for the plan's collateral and simulates it before signing", async () => {
    const calls = stubFetch({});
    const order: string[] = [];
    h.conn.simulateTransaction!.mockImplementation(async () => {
      order.push("simulate");
      return { value: { err: null, unitsConsumed: 60_000, accounts: [{ lamports: 137_000_000 }] } };
    });
    h.wallet.signTransaction.mockImplementation(async (tx: VersionedTransaction) => {
      order.push("sign");
      tx.sign([WALLET]);
      return tx;
    });

    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.phoenixOnboarding.run("deposit", deltaPlan)).resolves.toEqual({
      signature: "5igRpc",
    });

    expect(h.buildDepositIxs).toHaveBeenCalledWith({ authority: OWNER, amount: 1_170_000n });
    const simulated = h.conn.simulateTransaction!.mock.calls[0]![0] as VersionedTransaction;
    const keys = simulated.message.staticAccountKeys;
    expect(
      simulated.message.compiledInstructions.some(
        (ix) =>
          keys[ix.programIdIndex]?.toBase58() === "ComputeBudget111111111111111111111111111111" &&
          ix.data[0] === 3
      )
    ).toBe(true);
    expect(order).toEqual(["simulate", "sign"]);
    expect(calls.map((c) => c.url)).toEqual(["/api/hedge/build", "/api/hedge/submit"]);
    expect(h.conn.sendRawTransaction).toHaveBeenCalledTimes(1);
  });

  it("never asks the wallet to sign a deposit whose simulation fails", async () => {
    stubFetch({});
    // Live simulation for a Phoenix trader whose USDC sits outside its associated token account
    h.conn.simulateTransaction!.mockResolvedValue({
      value: {
        err: { InstructionError: [1, { Custom: 6028 }] },
        unitsConsumed: 12_498,
        accounts: [],
        logs: [
          "Program EMBERpYNE6ehWmXymZZS2skiFmCa9V5dp14e1iduM5qy invoke [1]",
          "Program log: EmberError: 6028 - Insufficient balance. Expected: 1170000, Actual: 0",
          "Program log: EmberError returned",
        ],
      },
    });
    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.phoenixOnboarding.prepare("deposit", deltaPlan)).rejects.toThrow(
      /Pre-flight simulation failed: .*Insufficient balance\. Expected: 1170000, Actual: 0/
    );
    await expect(result.current.phoenixOnboarding.run("deposit", deltaPlan)).rejects.toThrow(
      /Pre-flight simulation failed/
    );
    expect(h.wallet.signTransaction).not.toHaveBeenCalled();
  });

  it("reads the connected wallet's state through the server route", async () => {
    const calls = stubFetch({ [`GET /v1/trader/state/${OWNER}`]: () => json(uninitializedState) });
    const { result } = renderHook(() => useHedgeExecution());
    await expect(result.current.phoenixOnboarding.readAccount()).resolves.toBe("no_account");
    expect(calls[0]!.url).toBe(`/api/hedge/phoenix-account?owner=${OWNER}`);
  });
});

describe("ProtectSheet Phoenix onboarding (O3, O5)", () => {
  const snapshot = buildShowcaseSnapshot();
  const analytics = analyzePortfolio(snapshot);

  function stepBuilt(solDebit: number): BuiltOnboardingTransaction {
    return {
      transactionBase64: "AA==",
      simulation: { ok: true, unitsConsumed: 24_623, error: null, solDebit },
    };
  }

  function fakeOnboarding(
    readAccount: PhoenixOnboarding["readAccount"]
  ): PhoenixOnboarding & { settle: (err?: Error) => Promise<void> } {
    let pending: { resolve: () => void; reject: (e: Error) => void } | null = null;
    return {
      readAccount: vi.fn(readAccount),
      prepare: vi.fn(async (step) => stepBuilt(step === "register" ? 0.027889 : 0.002039)),
      run: vi.fn(
        (step, _plan, onBuilt) =>
          new Promise<{ signature: string }>((resolve, reject) => {
            onBuilt?.(stepBuilt(step === "register" ? 0.027889 : 0.002039));
            pending = { resolve: () => resolve({ signature: "5ig" }), reject };
          })
      ),
      settle: async (err?: Error) => {
        await act(async () => (err ? pending?.reject(err) : pending?.resolve()));
      },
    };
  }

  function renderSheet(onboarding: PhoenixOnboarding, isWatchOnly = false) {
    return render(
      <ProtectSheet
        plans={[deltaPlan]}
        initialIndex={0}
        snapshot={snapshot}
        analytics={analytics}
        isWatchOnly={isWatchOnly}
        onClose={vi.fn()}
        onOpenWalletConnect={vi.fn()}
        onExecutePlan={vi.fn()}
        phoenixOnboarding={onboarding}
      />
    );
  }

  it("walks create account, deposit, then hedge: one signature per step, no skipping", async () => {
    const onboarding = fakeOnboarding(async () => "no_account");
    renderSheet(onboarding);

    const createBtn = await screen.findByRole("button", { name: "Create Phoenix account" });
    expect(await screen.findByText(/0\.027889 SOL/)).toBeTruthy();
    expect(screen.queryByText(/deposited collateral is required/)).toBeNull();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();
    expect(screen.queryByLabelText("Slide to confirm in Wallet")).toBeNull();
    expect(screen.queryByRole("button", { name: "Deposit collateral" })).toBeNull();

    fireEvent.click(createBtn);
    fireEvent.click(createBtn);
    expect(onboarding.run).toHaveBeenCalledTimes(1);
    expect(onboarding.run).toHaveBeenLastCalledWith("register", deltaPlan, expect.any(Function));
    expect(screen.getAllByText("Waiting for wallet…").length).toBeGreaterThan(0);

    await onboarding.settle();
    const depositBtn = await screen.findByRole("button", { name: "Deposit collateral" });
    expect(screen.getByText("Done")).toBeTruthy();
    expect(screen.getByText(/\$1\.17 USDC/)).toBeTruthy();
    await waitFor(() => expect(onboarding.prepare).toHaveBeenCalledWith("deposit", deltaPlan));
    expect(await screen.findByText(/0\.002039 SOL/)).toBeTruthy();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();

    fireEvent.click(depositBtn);
    await onboarding.settle(new Error("Pre-flight simulation failed: insufficient USDC."));
    expect(screen.getByText("Failed")).toBeTruthy();
    expect(screen.getByText(/insufficient USDC/)).toBeTruthy();
    expect(screen.queryByText("Confirm & Sign in Wallet")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Deposit collateral" }));
    await onboarding.settle();
    expect(await screen.findByText("Confirm & Sign in Wallet")).toBeTruthy();
    expect(screen.getAllByText("Done")).toHaveLength(2);
    expect(onboarding.run).toHaveBeenCalledTimes(3);
  });

  it("starts at the deposit for an account without collateral and skips setup when ready", async () => {
    const view = renderSheet(fakeOnboarding(async () => "no_collateral"));
    expect(await screen.findByRole("button", { name: "Deposit collateral" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create Phoenix account" })).toBeNull();
    view.unmount();

    const ready = fakeOnboarding(async () => "ready");
    renderSheet(ready);
    expect(await screen.findByText("Confirm & Sign in Wallet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Deposit collateral" })).toBeNull();
    expect(ready.prepare).not.toHaveBeenCalled();
  });

  it("does not read the account in watch-only mode", () => {
    const onboarding = fakeOnboarding(async () => "no_account");
    renderSheet(onboarding, true);
    expect(onboarding.readAccount).not.toHaveBeenCalled();
  });

  it("shows a readable message when the account cannot be read", async () => {
    renderSheet(
      fakeOnboarding(async () => {
        throw new Error("Could not read the Phoenix account (HTTP 503).");
      })
    );
    expect(
      await screen.findByText(
        "Could not read your Phoenix account: Could not read the Phoenix account (HTTP 503)."
      )
    ).toBeTruthy();
  });

  it("shows Phoenix's refusal of the account creation", async () => {
    const onboarding = fakeOnboarding(async () => "no_account");
    renderSheet(onboarding);
    fireEvent.click(await screen.findByRole("button", { name: "Create Phoenix account" }));
    await onboarding.settle(
      new Error(
        "Phoenix did not create the account: Trader authority is not whitelisted (HTTP 403)."
      )
    );
    expect(screen.getByText(/Trader authority is not whitelisted \(HTTP 403\)/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Phoenix account" })).toBeTruthy();
  });

  it("speaks French", async () => {
    useWorkspaceStore.setState({ locale: "fr" });
    renderSheet(fakeOnboarding(async () => "no_account"));
    expect(await screen.findByRole("button", { name: "Créer le compte Phoenix" })).toBeTruthy();
    expect(screen.getByText(/Déposer le collatéral/)).toBeTruthy();
    expect(await screen.findByText(/0\.027889 SOL · simulation OK/)).toBeTruthy();
  });
});
