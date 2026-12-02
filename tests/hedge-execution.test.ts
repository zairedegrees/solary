import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";

import { kitIxToWeb3Ix } from "@/services/solana/hedgeBuilder";

describe("kitIxToWeb3Ix (@solana/kit -> @solana/web3.js v1 bridge)", () => {
  it("preserves programId, data bytes, and all 4 AccountRole bitmask combinations", () => {
    const program = new PublicKey("11111111111111111111111111111111").toBase58();
    const k0 = new PublicKey("So11111111111111111111111111111111111111112").toBase58();
    const k1 = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v").toBase58();
    const k2 = new PublicKey("Hdf9eaWg7YwRGDY55yg6px3prWzChgMN9x72no9WiXf6").toBase58();
    const k3 = new PublicKey("4RUnKDDTF5zYVb6KgpR8Batmmffsd71BrfjnFn77D51P").toBase58();

    const ix = kitIxToWeb3Ix({
      programAddress: program,
      accounts: [
        { address: k0, role: 0 }, // readonly
        { address: k1, role: 1 }, // writable
        { address: k2, role: 2 }, // readonly signer
        { address: k3, role: 3 }, // writable signer
      ],
      data: new Uint8Array([1, 2, 3, 4]),
    });

    expect(ix.programId.toBase58()).toBe(program);
    expect([...ix.data]).toEqual([1, 2, 3, 4]);
    expect(ix.keys[0]).toMatchObject({ isWritable: false, isSigner: false });
    expect(ix.keys[1]).toMatchObject({ isWritable: true, isSigner: false });
    expect(ix.keys[2]).toMatchObject({ isWritable: false, isSigner: true });
    expect(ix.keys[3]).toMatchObject({ isWritable: true, isSigner: true });
  });
});
