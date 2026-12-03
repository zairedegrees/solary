import { VersionedTransaction } from "@solana/web3.js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { broadcastSignedTransaction } from "@/services/solana/hedgeBuilder";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isSignedTransaction(base64: string): boolean {
  try {
    return VersionedTransaction.deserialize(Buffer.from(base64, "base64")).signatures.some((sig) =>
      sig.some((byte) => byte !== 0)
    );
  } catch {
    return false;
  }
}

const submitSchema = z.object({
  signedTransactionBase64: z
    .string()
    .min(64, "Missing signed transaction payload")
    .refine(isSignedTransaction, "Payload is not a signed Solana transaction"),
});

/**
 * POST /api/hedge/submit
 *
 * Broadcasts a wallet-signed Solana VersionedTransaction through OrbitFlare Mainnet RPC
 * and waits for confirmation, keeping RPC credentials strictly server-side.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = submitSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join("; ") },
        { status: 400 }
      );
    }

    const result = await broadcastSignedTransaction(parsed.data.signedTransactionBase64);
    return NextResponse.json(result, { status: result.confirmed ? 200 : 202 });
  } catch (error: unknown) {
    console.error("[Solary /api/hedge/submit] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to broadcast transaction." },
      { status: 500 }
    );
  }
}
