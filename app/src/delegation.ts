// Addresses of MagicBlock's delegation program, as in @magicblock-labs/ephemeral-rollups-sdk.
// Written out here because the SDK would add about 230 KB to the download.
import { PublicKey } from "@solana/web3.js";

export const DELEGATION_PROGRAM_ID = new PublicKey(
  "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh",
);
export const MAGIC_PROGRAM_ID = new PublicKey(
  "Magic11111111111111111111111111111111111111",
);
export const MAGIC_CONTEXT_ID = new PublicKey(
  "MagicContext1111111111111111111111111111111",
);

const find = (seed: string, account: PublicKey, program: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [new TextEncoder().encode(seed), account.toBytes()],
    program,
  )[0];

/** The extra accounts needed to delegate `account`, owned by `owner`. */
export const delegationAccounts = (account: PublicKey, owner: PublicKey) => ({
  buffer: find("buffer", account, owner),
  record: find("delegation", account, DELEGATION_PROGRAM_ID),
  metadata: find("delegation-metadata", account, DELEGATION_PROGRAM_ID),
});
