import {
  DEFAULT_MARKET_ORDER_SLIPPAGE,
  Side,
  baseLotsToBaseUnits,
  createPhoenixClient,
} from "@ellipsis-labs/rise";
import {
  ComputeBudgetProgram,
  LAMPORTS_PER_SOL,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";

import { getServerEnv, getServerEnvStatus } from "@/lib/env";
import { JUPUSD_MINT, USDC_MINT } from "@/services/solana/constants";
import { getOrbitFlareConnection, validateSolanaAddresses } from "@/services/solana/rpc";

const JUPITER_PREDICTION_ORDERS_URL = "https://api.jup.ag/prediction/v1/orders";
const MIN_PREDICTION_DEPOSIT_MICRO_USD = 5_000_000; // $5.00 Jupiter minimum
const PHOENIX_MARKET_ORDER_CU_LIMIT = 600_000; // one market order measured at ~325k-377k CU
const PHOENIX_PRIORITY_FEE_MICRO_LAMPORTS = 100_000; // 0.00006 SOL at the CU limit
const SUBMIT_CONFIRM_TIMEOUT_MS = 30_000; // inside /api/hedge/submit maxDuration

export interface PreFlightSimulation {
  ok: boolean;
  unitsConsumed: number | null;
  error: string | null;
  solDebit?: number | null;
}

export interface BuiltHedgeTransaction {
  transactionBase64: string;
  venue: "jupiter-prediction" | "phoenix";
  simulation: PreFlightSimulation;
  quoteSummary: {
    estimatedFeeUsd: number;
    expectedSharesOrUnits: number;
    expectedPayoutOrNotionalUsd: number;
    depositMintUsed?: string;
  };
}

export interface KitInstructionLike {
  programAddress: string;
  accounts?: ReadonlyArray<{ address: string; role: number }>;
  data?: Uint8Array;
}

/**
 * Pure converter translating a `@solana/kit` instruction (returned by `@ellipsis-labs/rise`)
 * into a `@solana/web3.js` v1 `TransactionInstruction` for Wallet Adapter signing.
 *
 * `@solana/kit` AccountRole bitmask: 0=readonly, 1=writable, 2=readonlySigner, 3=writableSigner.
 *
 * @param ix - Kit-format instruction object.
 * @returns Compatible `@solana/web3.js` `TransactionInstruction`.
 */
export function kitIxToWeb3Ix(ix: KitInstructionLike): TransactionInstruction {
  // POURQUOI: @ellipsis-labs/rise v0.10 retourne des instructions au format @solana/kit,
  // alors que Wallet Adapter (Solflare/Phantom) signe des VersionedTransaction @solana/web3.js v1.
  const keys = (ix.accounts ?? []).map((acc) => ({
    pubkey: new PublicKey(acc.address),
    isWritable: (acc.role & 1) === 1,
    isSigner: (acc.role & 2) === 2,
  }));

  return new TransactionInstruction({
    programId: new PublicKey(ix.programAddress),
    keys,
    data: Buffer.from(ix.data ?? new Uint8Array()),
  });
}

/**
 * Runs a non-custodial pre-flight simulation of an unsigned base64 VersionedTransaction
 * against OrbitFlare Mainnet RPC (`sigVerify: false`) before returning it to the user's wallet.
 *
 * @param transactionBase64 - Base64-encoded unsigned VersionedTransaction.
 * @returns Pre-flight simulation result with compute units and any runtime error.
 */
export async function simulateBase64Transaction(
  transactionBase64: string
): Promise<PreFlightSimulation> {
  try {
    const conn = getOrbitFlareConnection();
    const rawBytes = Buffer.from(transactionBase64, "base64");
    const tx = VersionedTransaction.deserialize(rawBytes);
    const payer = tx.message.staticAccountKeys[0]!;

    const sim = await conn.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
      accounts: { encoding: "base64", addresses: [payer.toBase58()] },
    });
    const postLamports = sim.value.accounts?.[0]?.lamports;
    const preLamports =
      postLamports === undefined
        ? null
        : await conn.getBalance(payer, "processed").catch(() => null);

    return {
      ok: sim.value.err === null,
      unitsConsumed: sim.value.unitsConsumed ?? null,
      error: sim.value.err ? JSON.stringify(sim.value.err) : null,
      solDebit:
        preLamports === null || postLamports === undefined
          ? null
          : (preLamports - postLamports) / LAMPORTS_PER_SOL,
    };
  } catch (error: unknown) {
    return {
      ok: false,
      unitsConsumed: null,
      error: error instanceof Error ? error.message : "Pre-flight simulation failed.",
    };
  }
}

interface JupiterOrderResponse {
  transaction?: string;
  order?: {
    contractsDecimal?: string;
    payoutUsd?: string;
    estimatedTotalFeeUsd?: string;
  };
  message?: string;
  code?: string;
}

/**
 * Builds an unsigned Solana transaction for Event Insurance / Prediction Market hedging
 * via Jupiter Prediction API (`POST /prediction/v1/orders`), trying USDC first and falling back
 * to JupUSD automatically if the wallet holds JupUSD, then pre-flight simulating on OrbitFlare.
 */
export async function buildEventInsuranceTransaction(params: {
  ownerPubkey: string;
  marketId: string;
  outcome: "YES" | "NO";
  spendUsd: number;
}): Promise<BuiltHedgeTransaction> {
  const [owner] = validateSolanaAddresses([params.ownerPubkey]);
  const { JUPITER_API_KEY } = getServerEnv();
  const depositMicro = Math.max(
    MIN_PREDICTION_DEPOSIT_MICRO_USD,
    Math.round(params.spendUsd * 1_000_000)
  );

  const candidateMints = [USDC_MINT, JUPUSD_MINT];
  let lastError = "Unable to build Jupiter Prediction order.";

  for (const depositMint of candidateMints) {
    const response = await fetch(JUPITER_PREDICTION_ORDERS_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": JUPITER_API_KEY,
      },
      body: JSON.stringify({
        ownerPubkey: owner,
        marketId: params.marketId,
        isBuy: true,
        isYes: params.outcome === "YES",
        depositAmount: String(depositMicro),
        depositMint,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const payload = (await response.json().catch(() => ({}))) as JupiterOrderResponse;
    if (response.ok && payload.transaction) {
      const simulation = await simulateBase64Transaction(payload.transaction);
      return {
        transactionBase64: payload.transaction,
        venue: "jupiter-prediction",
        simulation,
        quoteSummary: {
          estimatedFeeUsd: Number(payload.order?.estimatedTotalFeeUsd ?? 0) / 1_000_000,
          expectedSharesOrUnits: Number(payload.order?.contractsDecimal ?? 0),
          expectedPayoutOrNotionalUsd: Number(payload.order?.payoutUsd ?? 0) / 1_000_000,
          depositMintUsed: depositMint,
        },
      };
    }

    lastError = payload.message || `Jupiter Prediction order failed (HTTP ${response.status})`;
    if (payload.code !== "INSUFFICIENT_FUNDS") {
      break;
    }
  }

  throw new Error(lastError);
}

/**
 * Builds an unsigned Solana VersionedTransaction for a linear Delta Hedge or Venue Switch
 * on Phoenix Perps using the official `@ellipsis-labs/rise` SDK, compiled with a fresh
 * OrbitFlare blockhash and pre-flight simulated on OrbitFlare Mainnet RPC.
 */
export async function buildPhoenixDeltaHedgeTransaction(params: {
  ownerPubkey: string;
  symbol: string;
  side: "LONG" | "SHORT";
  sizeUsd: number;
}): Promise<BuiltHedgeTransaction> {
  const [owner] = validateSolanaAddresses([params.ownerPubkey]);
  if (!owner) {
    throw new Error("Invalid Solana wallet address.");
  }
  if (params.sizeUsd <= 0) {
    throw new Error("Positive sizeUsd is required to build a Phoenix hedge order.");
  }

  const { phoenixApiUrl } = getServerEnvStatus();
  const phoenix = createPhoenixClient({ apiUrl: phoenixApiUrl });

  try {
    const [{ snapshot }, { mid }] = await Promise.all([
      phoenix.api.traders().getTraderStateSnapshot(owner),
      phoenix.api.orderbook().getOrderbook(params.symbol),
    ]);
    const crossMargin = snapshot.subaccounts.find((s) => s.subaccountIndex === 0);
    if (
      !snapshot.capabilities.capabilities.placeMarketOrder.immediate ||
      !(Number(crossMargin?.collateral) > 0)
    ) {
      throw new Error(
        "A Phoenix account with deposited collateral is required for this hedge. Open and fund one on Phoenix, then retry."
      );
    }
    if (!mid || mid <= 0) {
      throw new Error(`No Phoenix mid price available for ${params.symbol}.`);
    }

    const isBid = params.side === "LONG";
    const baseUnits = Number((params.sizeUsd / mid).toFixed(4));
    const orderPacket = await phoenix.orderPackets.buildMarketOrderPacket({
      symbol: params.symbol,
      side: isBid ? Side.Bid : Side.Ask,
      baseUnits,
      priceLimitUsd:
        mid * (isBid ? 1 + DEFAULT_MARKET_ORDER_SLIPPAGE : 1 - DEFAULT_MARKET_ORDER_SLIPPAGE),
    });

    const riseIx = await phoenix.ixs.buildPlaceMarketOrder({
      authority: owner as Parameters<typeof phoenix.ixs.buildPlaceMarketOrder>[0]["authority"],
      symbol: params.symbol as Parameters<typeof phoenix.ixs.buildPlaceMarketOrder>[0]["symbol"],
      orderPacket,
    });

    const web3Ix = kitIxToWeb3Ix(riseIx as unknown as KitInstructionLike);
    const conn = getOrbitFlareConnection();
    const { blockhash } = await conn.getLatestBlockhash("confirmed");

    const messageV0 = new TransactionMessage({
      payerKey: new PublicKey(owner),
      recentBlockhash: blockhash,
      instructions: [
        ComputeBudgetProgram.setComputeUnitLimit({ units: PHOENIX_MARKET_ORDER_CU_LIMIT }),
        ComputeBudgetProgram.setComputeUnitPrice({
          microLamports: PHOENIX_PRIORITY_FEE_MICRO_LAMPORTS,
        }),
        web3Ix,
      ],
    }).compileToV0Message();

    const tx = new VersionedTransaction(messageV0);
    const transactionBase64 = Buffer.from(tx.serialize()).toString("base64");
    const simulation = await simulateBase64Transaction(transactionBase64);
    const signedUnits = baseLotsToBaseUnits(
      orderPacket.numBaseLots,
      phoenix.exchange.market(params.symbol)!.baseLotsDecimals
    );

    return {
      transactionBase64,
      venue: "phoenix",
      simulation,
      quoteSummary: {
        estimatedFeeUsd: signedUnits * mid * 0.00035,
        expectedSharesOrUnits: signedUnits,
        expectedPayoutOrNotionalUsd: signedUnits * mid,
      },
    };
  } finally {
    await phoenix.dispose();
  }
}

/**
 * Broadcasts a user-signed Solana VersionedTransaction through OrbitFlare Mainnet RPC
 * (keeping the OrbitFlare API key strictly server-side) and confirms inclusion.
 *
 * @param signedTransactionBase64 - Base64-encoded signed VersionedTransaction from Solflare/Phantom.
 * @returns Signature, Solscan explorer link, and whether it confirmed within the time budget.
 */
export async function broadcastSignedTransaction(signedTransactionBase64: string): Promise<{
  signature: string;
  solscanUrl: string;
  confirmed: boolean;
}> {
  const raw = Buffer.from(signedTransactionBase64, "base64");
  if (raw.length < 64) {
    throw new Error("Signed transaction payload is invalid or empty.");
  }

  const conn = getOrbitFlareConnection();
  const signature = await conn.sendRawTransaction(raw, {
    skipPreflight: false,
    preflightCommitment: "confirmed",
    maxRetries: 3,
  });

  const solscanUrl = `https://solscan.io/tx/${signature}`;

  const latest = await conn.getLatestBlockhash("confirmed");
  const confirmation = await conn
    .confirmTransaction(
      {
        signature,
        blockhash: latest.blockhash,
        lastValidBlockHeight: latest.lastValidBlockHeight,
        abortSignal: AbortSignal.timeout(SUBMIT_CONFIRM_TIMEOUT_MS),
      },
      "confirmed"
    )
    .catch(() => null);

  if (!confirmation) {
    return { signature, solscanUrl, confirmed: false };
  }
  if (confirmation.value.err) {
    throw new Error(`Transaction failed on-chain: ${JSON.stringify(confirmation.value.err)}`);
  }

  return { signature, solscanUrl, confirmed: true };
}
