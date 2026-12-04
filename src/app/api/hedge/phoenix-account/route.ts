import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  isSignedTransaction,
  readPhoenixAccountState,
  relayPhoenixRegisterTransaction,
} from "@/services/solana/hedgeBuilder";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const registerSchema = z.object({
  signedTransactionBase64: z
    .string()
    .min(64, "Missing signed transaction payload")
    .refine(isSignedTransaction, "Payload is not a signed Solana transaction"),
});

/**
 * GET /api/hedge/phoenix-account?owner=<wallet>[&requiredUsd=<collateral the plan needs>]
 *
 * Reads the wallet's Phoenix trader state: no_account, no_collateral or ready.
 */
export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const owner = params.get("owner") ?? "";
  const requiredUsd = Number(params.get("requiredUsd"));
  try {
    return NextResponse.json({
      state: await readPhoenixAccountState(owner, requiredUsd > 0 ? requiredUsd : 0),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not read the Phoenix account.";
    return NextResponse.json(
      { error: message },
      { status: message.includes("Solana wallet address") ? 400 : 502 }
    );
  }
}

/**
 * POST /api/hedge/phoenix-account
 *
 * Relays a wallet-signed Phoenix registration to Phoenix's send-register-ixs (which adds the
 * onboarder signature and submits it), then confirms the signature on OrbitFlare.
 */
export async function POST(request: NextRequest) {
  try {
    const parsed = registerSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await relayPhoenixRegisterTransaction(parsed.data.signedTransactionBase64);
    return NextResponse.json(result, { status: result.confirmed ? 200 : 202 });
  } catch (error: unknown) {
    console.error("[Solary /api/hedge/phoenix-account] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Phoenix account creation failed." },
      { status: 502 }
    );
  }
}
