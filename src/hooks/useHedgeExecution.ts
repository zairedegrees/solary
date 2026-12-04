"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import type { DetailedHedgePlan } from "@/lib/quant";
import type {
  BuiltHedgeTransaction,
  BuiltOnboardingTransaction,
  PhoenixAccountState,
} from "@/services/solana/hedgeBuilder";

export type PhoenixOnboardingStep = "register" | "deposit";

export interface PhoenixOnboarding {
  readAccount: (requiredUsd?: number) => Promise<PhoenixAccountState>;
  prepare: (
    step: PhoenixOnboardingStep,
    plan: DetailedHedgePlan
  ) => Promise<BuiltOnboardingTransaction>;
  run: (
    step: PhoenixOnboardingStep,
    plan: DetailedHedgePlan,
    onBuilt?: (built: BuiltOnboardingTransaction) => void
  ) => Promise<{ signature: string }>;
}

type SignTransaction = NonNullable<ReturnType<typeof useWallet>["signTransaction"]>;

/** USD deposit actually signed for a Jupiter Prediction order ($5 venue minimum). */
export function predictionDepositUsd(plan: DetailedHedgePlan): number {
  return Math.max(5, plan.upfrontCostUsd);
}

export function hasLiveInsuranceMarket(
  plan: DetailedHedgePlan
): plan is DetailedHedgePlan & { matchedMarket: NonNullable<DetailedHedgePlan["matchedMarket"]> } {
  return plan.matchedMarket?.marketId.startsWith("SIM-") === false;
}

export function isSignablePlan(plan: DetailedHedgePlan): boolean {
  if (plan.kind === "event_insurance") return hasLiveInsuranceMarket(plan);
  return plan.kind === "phoenix_delta_hedge" && Boolean(plan.targetAsset && plan.linearOrder);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function readJson<T>(res: Response, fallback: string): Promise<T & { error?: string }> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    return { error: `${fallback} (HTTP ${res.status}).` } as T & { error?: string };
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

/** Builds an unsigned transaction on the server and refuses it unless its simulation passed. */
async function buildSimulated<T extends BuiltOnboardingTransaction>(
  buildPayload: Record<string, unknown>
): Promise<T> {
  const buildRes = await fetch("/api/hedge/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(buildPayload),
  });
  const built = await readJson<T>(buildRes, "The hedge builder returned an unreadable error");
  if (!buildRes.ok || !built.transactionBase64) {
    throw new Error(built.error || `Failed to build transaction (${buildRes.status}).`);
  }
  if (!built.simulation?.ok) {
    throw new Error(
      `Pre-flight simulation failed: ${built.simulation?.error ?? "unknown error"}. Nothing was sent to your wallet.`
    );
  }
  return built;
}

/** Asks the wallet for one signature, then posts the signed bytes to `submitUrl`. */
async function signAndSubmit(
  transactionBase64: string,
  signTransaction: SignTransaction,
  submitUrl: string
): Promise<string> {
  const unsignedTx = VersionedTransaction.deserialize(base64ToBytes(transactionBase64));
  const signedTx = await signTransaction(unsignedTx);
  const signedTransactionBase64 = bytesToBase64(signedTx.serialize());

  const submitRes = await fetch(submitUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ signedTransactionBase64 }),
  });
  const submitted = await readJson<{ signature?: string; confirmed?: boolean }>(
    submitRes,
    "Broadcast status unknown: check your wallet activity before signing again"
  );
  if (!submitRes.ok || !submitted.signature) {
    throw new Error(submitted.error || `Broadcast failed (${submitRes.status}).`);
  }
  if (submitted.confirmed === false) {
    throw new Error(
      `Sent but not confirmed yet: ${submitted.signature}. Check it on Solscan before signing again.`
    );
  }
  return submitted.signature;
}

/**
 * Client-side non-custodial execution hook for Solary's 1-Click Protect sheet.
 * Builds unsigned transactions on the server (Jupiter Prediction / Phoenix Rise SDK),
 * requests user signature in Solflare/Phantom, and broadcasts via OrbitFlare Mainnet RPC.
 * Phoenix account registrations are relayed to Phoenix instead, which co-signs and submits them.
 */
export function useHedgeExecution() {
  const { publicKey, signTransaction } = useWallet();
  const queryClient = useQueryClient();
  const owner = publicKey?.toBase58();

  const executePlan = useCallback(
    async (
      plan: DetailedHedgePlan,
      onBuilt?: (built: BuiltHedgeTransaction) => void
    ): Promise<{ signature?: string; mode: "mainnet" | "demo" }> => {
      if (!publicKey || !signTransaction) {
        throw new Error("Connect Solflare or Phantom with signing support to execute on Mainnet.");
      }

      const ownerPubkey = publicKey.toBase58();
      let buildPayload: Record<string, unknown>;

      if (plan.kind === "event_insurance") {
        if (!hasLiveInsuranceMarket(plan)) {
          throw new Error(
            "No live correlated market matched right now — refresh catalog or pick a live Jupiter Prediction contract."
          );
        }
        buildPayload = {
          kind: "event_insurance",
          ownerPubkey,
          marketId: plan.matchedMarket.marketId,
          outcome: plan.matchedMarket.outcome,
          spendUsd: predictionDepositUsd(plan),
        };
      } else if (plan.kind === "phoenix_delta_hedge" && plan.targetAsset && plan.linearOrder) {
        buildPayload = {
          kind: "phoenix_delta_hedge",
          ownerPubkey,
          symbol: plan.targetAsset,
          side: plan.linearOrder.side,
          sizeUsd: plan.linearOrder.sizeUsd,
        };
      } else {
        throw new Error(
          plan.kind === "margin_topup"
            ? "Margin Top-Up opens directly in Jupiter Perps or Phoenix collateral manager."
            : plan.kind === "phoenix_venue_switch"
              ? "Venue switch is manual: close the position on its current venue, then reopen it on the cheaper one."
              : "Partial sell is routed on the native prediction venue — select Event Insurance or Phoenix Delta for 1-click execution."
        );
      }

      // 1. Build unsigned tx + pre-flight simulate via OrbitFlare BFF
      const built = await buildSimulated<BuiltHedgeTransaction>(buildPayload);
      onBuilt?.(built);

      // 2. Sign in Solflare / Phantom (100% non-custodial), 3. broadcast through OrbitFlare
      const signature = await signAndSubmit(
        built.transactionBase64,
        signTransaction,
        "/api/hedge/submit"
      );

      // 4. Refresh live portfolio immediately
      await queryClient.invalidateQueries({ queryKey: ["solary-portfolio"] });

      return { signature, mode: "mainnet" };
    },
    [publicKey, signTransaction, queryClient]
  );

  const phoenixOnboarding = useMemo<PhoenixOnboarding>(() => {
    const requireOwner = () => {
      if (!owner) {
        throw new Error("Connect Solflare or Phantom with signing support to execute on Mainnet.");
      }
      return owner;
    };
    const prepare: PhoenixOnboarding["prepare"] = async (step, plan) =>
      buildSimulated(
        step === "register"
          ? { kind: "phoenix_register", ownerPubkey: requireOwner() }
          : {
              kind: "phoenix_deposit",
              ownerPubkey: requireOwner(),
              amountUsd: plan.collateralRequiredUsd,
            }
      );

    return {
      readAccount: async (requiredUsd) => {
        const res = await fetch(
          `/api/hedge/phoenix-account?owner=${requireOwner()}${requiredUsd ? `&requiredUsd=${requiredUsd}` : ""}`
        );
        const body = await readJson<{ state?: PhoenixAccountState }>(
          res,
          "Phoenix account lookup returned an unreadable error"
        );
        if (!res.ok || !body.state) {
          throw new Error(body.error || `Phoenix account lookup failed (HTTP ${res.status}).`);
        }
        return body.state;
      },
      prepare,
      run: async (step, plan, onBuilt) => {
        if (!signTransaction) {
          throw new Error(
            "Connect Solflare or Phantom with signing support to execute on Mainnet."
          );
        }
        const built = await prepare(step, plan);
        onBuilt?.(built);
        const signature = await signAndSubmit(
          built.transactionBase64,
          signTransaction,
          step === "register" ? "/api/hedge/phoenix-account" : "/api/hedge/submit"
        );
        await queryClient.invalidateQueries({ queryKey: ["solary-portfolio"] });
        return { signature };
      },
    };
  }, [owner, signTransaction, queryClient]);

  return { executePlan, phoenixOnboarding };
}
