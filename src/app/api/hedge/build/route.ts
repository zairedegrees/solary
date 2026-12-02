import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  buildEventInsuranceTransaction,
  buildPhoenixDeltaHedgeTransaction,
} from "@/services/solana/hedgeBuilder";

export const dynamic = "force-dynamic";

const buildHedgeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("event_insurance"),
    ownerPubkey: z.string().min(32),
    marketId: z.string().min(1),
    outcome: z.enum(["YES", "NO"]),
    spendUsd: z.number().positive().max(25_000),
  }),
  z.object({
    kind: z.literal("phoenix_delta_hedge"),
    ownerPubkey: z.string().min(32),
    symbol: z.string().min(1).max(16),
    side: z.enum(["LONG", "SHORT"]),
    sizeUsd: z.number().positive().max(500_000),
    markPrice: z.number().positive(),
  }),
]);

/**
 * POST /api/hedge/build
 *
 * Constructs an unsigned Solana VersionedTransaction for either Jupiter Prediction
 * (Event Insurance) or Phoenix Perps (Delta Hedge via Rise SDK) and runs a pre-flight
 * simulation against OrbitFlare Mainnet RPC.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = buildHedgeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const built =
      input.kind === "event_insurance"
        ? await buildEventInsuranceTransaction({
            ownerPubkey: input.ownerPubkey,
            marketId: input.marketId,
            outcome: input.outcome,
            spendUsd: input.spendUsd,
          })
        : await buildPhoenixDeltaHedgeTransaction({
            ownerPubkey: input.ownerPubkey,
            symbol: input.symbol,
            side: input.side,
            sizeUsd: input.sizeUsd,
            markPrice: input.markPrice,
          });

    return NextResponse.json(built, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to build hedge transaction.";
    const isClientError =
      message.includes("Invalid Solana") ||
      message.includes("Insufficient funds") ||
      message.includes("Positive sizeUsd");

    if (!isClientError) {
      console.error("[Solary /api/hedge/build] error:", error);
    }

    return NextResponse.json({ error: message }, { status: isClientError ? 400 : 500 });
  }
}
