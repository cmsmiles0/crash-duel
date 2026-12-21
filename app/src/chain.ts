// Talks to the Crash Duel program on Solana and on the Ephemeral Rollup.
//
// The wallet signs once, to stake. After that a session key held by this browser
// asks for ticks and cashes out on the rollup, where transactions are free, and
// pays the small fees to settle on Solana.

import "./polyfills";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import idl from "./idl/crash_duel.json";
import type { CrashDuel } from "./idl/crash_duel";
import {
  DELEGATION_PROGRAM_ID,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  delegationAccounts,
} from "./delegation";
import { ROLLUP_RPC } from "./links";

const env = import.meta.env;
const BASE_RPC = env.VITE_BASE_RPC ?? "https://rpc.magicblock.app/devnet";
const VALIDATOR = new PublicKey(
  env.VITE_VALIDATOR ?? "MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e",
);
const ORACLE_QUEUE = new PublicKey("5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc");
const PROGRAM_ID = new PublicKey(idl.address);
/** Lets the session key pay Solana fees to settle. Topped up only when low. */
const SESSION_FLOAT = 0.004 * LAMPORTS_PER_SOL;
const SESSION_MINIMUM = 0.0025 * LAMPORTS_PER_SOL;
/** Where `status` sits in a duel account: 8-byte discriminator, then the id. */
const STATUS_OFFSET = 16;

export const base = new Connection(BASE_RPC, "confirmed");
export const rollup = new Connection(ROLLUP_RPC, {
  commitment: "confirmed",
  wsEndpoint: ROLLUP_RPC.replace(/^http/, "ws"),
});

// Instructions are built here and signed elsewhere, so no wallet is needed.
const program = new Program<CrashDuel>(
  idl as CrashDuel,
  new AnchorProvider(base, {} as never, {}),
);

const pda = (...seeds: Uint8Array[]) =>
  PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
const text = (s: string) => new TextEncoder().encode(s);
const duelPda = (id: string) =>
  pda(text("duel"), new BN(id).toArrayLike(Uint8Array as never, "le", 8));
const vaultPda = (duel: PublicKey) => pda(text("vault"), duel.toBytes());

export type SignTransaction = (tx: Transaction) => Promise<Transaction>;
export interface Wallet {
  publicKey: PublicKey;
  signTransaction: SignTransaction;
}

export type Status = "open" | "flying" | "over" | "finished" | "settled" | "cancelled";
export type Outcome = "undecided" | "creator" | "challenger" | "tie";

/** Everything the screen needs about a duel, in plain numbers and strings. */
export interface DuelView {
  id: string;
  stake: number;
  /** Creator first, then challenger (null while open). */
  players: [string, string | null];
  sessions: [string, string | null];
  createdAt: number;
  /** Unix seconds when the rocket may lift off. */
  launchAt: number;
  multiplier: number;
  ticks: number;
  crashed: boolean;
  cashed: [number, number];
  pending: boolean;
  status: Status;
  outcome: Outcome;
  /** Where it was read: Solana, or the rollup while it is handed over. */
  home: "solana" | "rollup";
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Sends a signed transaction and waits for it, by polling. */
async function send(
  connection: Connection,
  instructions: TransactionInstruction[],
  feePayer: PublicKey,
  sign: SignTransaction,
): Promise<string> {
  const onRollup = connection === rollup;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight });
  tx.add(...instructions);
  const raw = (await sign(tx)).serialize();
  const signature = await connection.sendRawTransaction(raw, {
    skipPreflight: onRollup,
    preflightCommitment: "confirmed",
  });

  const deadline = Date.now() + (onRollup ? 10_000 : 60_000);
  let resendAt = Date.now() + 2_500;
  while (Date.now() < deadline) {
    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];
    if (status?.err) throw new Error(await explainFailure(connection, signature));
    if (status?.confirmationStatus && status.confirmationStatus !== "processed") {
      return signature;
    }
    if (!onRollup && Date.now() > resendAt) {
      resendAt = Date.now() + 2_500;
      await connection.sendRawTransaction(raw, { skipPreflight: true }).catch(() => {});
    }
    await sleep(onRollup ? 60 : 500);
  }
  throw new Error("The network took too long to confirm. Please try again.");
}

async function explainFailure(connection: Connection, signature: string) {
  const tx = await connection
    .getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 })
    .catch(() => null);
  const line = tx?.meta?.logMessages?.find((l) => l.includes("Error Message:"));
  return line?.split("Error Message:")[1].trim() ?? `Transaction failed: ${signature}`;
}

const signWith =
  (keypair: Keypair): SignTransaction =>
  async (tx) => {
    tx.sign(keypair);
    return tx;
  };

/** The browser's session key for this wallet. Holds only devnet pocket change. */
function sessionFor(player: PublicKey): Keypair {
  const slot = `crash-duel:session:${player.toBase58()}`;
  const saved = localStorage.getItem(slot);
  if (saved) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
  const fresh = Keypair.generate();
  localStorage.setItem(slot, JSON.stringify([...fresh.secretKey]));
  return fresh;
}

type DuelAccount = Awaited<ReturnType<typeof program.account.duel.fetch>>;

const decode = (data: Uint8Array): DuelAccount =>
  program.coder.accounts.decode("duel", data as Buffer);

const keyOrNull = (key: PublicKey) => (key.equals(PublicKey.default) ? null : key.toBase58());

function toView(a: DuelAccount, home: DuelView["home"]): DuelView {
  return {
    home,
    id: a.id.toString(),
    stake: a.stake.toNumber(),
    players: [a.players[0].toBase58(), keyOrNull(a.players[1])],
    sessions: [a.sessions[0].toBase58(), keyOrNull(a.sessions[1])],
    createdAt: a.createdAt.toNumber(),
    launchAt: a.launchAt.toNumber(),
    multiplier: a.multiplier,
    ticks: a.ticks,
    crashed: a.crashed,
    cashed: [a.cashed[0], a.cashed[1]],
    pending: a.pending,
    status: Object.keys(a.status)[0] as Status,
    outcome: Object.keys(a.outcome)[0] as Outcome,
  };
}

/** A random id, so anyone can open a duel without a central counter. */
export function newDuelId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  bytes[7] &= 0x1f; // keep it short enough to read in a link
  return new BN(bytes, "le").toString();
}

/** Reads a duel wherever it currently lives: Solana, or the rollup while flying. */
export async function fetchDuel(id: string): Promise<DuelView | null> {
  const key = duelPda(id);
  const onBase = await base.getAccountInfo(key, "confirmed");
  if (!onBase) return null;
  if (onBase.owner.equals(PROGRAM_ID)) return toView(decode(onBase.data), "solana");
  const onRollup = await rollup.getAccountInfo(key, "confirmed");
  return onRollup ? toView(decode(onRollup.data), "rollup") : null;
}

/** True only when Solana answers that the duel's account no longer exists: settling
 *  and cancelling close it. A network error throws instead of saying yes. */
export async function isClosed(id: string) {
  return (await base.getAccountInfo(duelPda(id), "confirmed")) === null;
}

/** Reads a duel that is on the rollup. Fast enough to poll many times a second. */
export async function fetchFlying(id: string): Promise<DuelView | null> {
  const info = await rollup.getAccountInfo(duelPda(id), "confirmed").catch(() => null);
  return info ? toView(decode(info.data), "rollup") : null;
}

/** Duels waiting for a challenger, oldest first. */
export async function openDuels(): Promise<DuelView[]> {
  const all = await program.account.duel.all([
    { memcmp: { offset: STATUS_OFFSET, bytes: "1" } }, // "1" is a 0 byte: Open
  ]);
  return all.map(({ account }) => toView(account, "solana")).sort((a, b) => a.createdAt - b.createdAt);
}

/** The latest transaction that touched the duel's vault: after settling, the payout. */
export async function lastVaultSignature(id: string) {
  // A losing race to send the payout also lands, as a failure: skip those.
  const recent = await base.getSignaturesForAddress(vaultPda(duelPda(id)), { limit: 5 });
  return recent.find((s) => !s.err)?.signature ?? null;
}

export async function balanceOf(owner: PublicKey) {
  return (await base.getBalance(owner)) / LAMPORTS_PER_SOL;
}

/** Everything one wallet does in a duel. */
export class DuelClient {
  private readonly session: Keypair;

  constructor(private readonly wallet: Wallet) {
    this.session = sessionFor(wallet.publicKey);
  }

  get me() {
    return this.wallet.publicKey.toBase58();
  }

  /** Tops up the session key so it can pay to settle later. */
  private async topUp(): Promise<TransactionInstruction[]> {
    const float = await base.getBalance(this.session.publicKey);
    if (float >= SESSION_MINIMUM) return [];
    return [
      SystemProgram.transfer({
        fromPubkey: this.wallet.publicKey,
        toPubkey: this.session.publicKey,
        lamports: SESSION_FLOAT - float,
      }),
    ];
  }

  private fees() {
    return [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 20_000 }),
    ];
  }

  /** Solana: stake and open a duel. One signature. */
  async create(stake: number): Promise<{ id: string; signature: string }> {
    const id = newDuelId();
    const duel = duelPda(id);
    const creator = this.wallet.publicKey;
    const instructions = [
      ...this.fees(),
      ...(await this.topUp()),
      await program.methods
        .createDuel(new BN(id), new BN(stake), this.session.publicKey)
        .accountsPartial({ creator, duel, vault: vaultPda(duel) })
        .instruction(),
    ];
    const signature = await send(base, instructions, creator, this.wallet.signTransaction);
    return { id, signature };
  }

  /** Solana: match the stake and hand the duel to the rollup. One signature. */
  async join(id: string): Promise<string> {
    const duel = duelPda(id);
    const challenger = this.wallet.publicKey;
    const delegation = delegationAccounts(duel, PROGRAM_ID);
    const instructions = [
      ...this.fees(),
      ...(await this.topUp()),
      await program.methods
        .joinDuel(this.session.publicKey)
        .accountsPartial({ challenger, duel, vault: vaultPda(duel) })
        .instruction(),
      await program.methods
        .delegateDuel(new BN(id))
        .accountsPartial({
          payer: challenger,
          duel,
          bufferDuel: delegation.buffer,
          delegationRecordDuel: delegation.record,
          delegationMetadataDuel: delegation.metadata,
          ownerProgram: PROGRAM_ID,
          delegationProgram: DELEGATION_PROGRAM_ID,
        })
        .remainingAccounts([{ pubkey: VALIDATOR, isSigner: false, isWritable: false }])
        .instruction(),
    ];
    return send(base, instructions, challenger, this.wallet.signTransaction);
  }

  /** Solana: take the stake back while nobody has joined. */
  async cancel(id: string): Promise<string> {
    const duel = duelPda(id);
    const instruction = await program.methods
      .cancelDuel()
      .accountsPartial({ creator: this.wallet.publicKey, duel, vault: vaultPda(duel) })
      .instruction();
    return send(base, [instruction], this.wallet.publicKey, this.wallet.signTransaction);
  }

  /** The session key plays without wallet popups, if this browser opened the duel. */
  private signerFor(view: DuelView): { key: PublicKey; sign: SignTransaction } {
    const seat = view.players.indexOf(this.me);
    const session = this.session.publicKey.toBase58();
    return view.sessions[seat] === session
      ? { key: this.session.publicKey, sign: signWith(this.session) }
      : { key: this.wallet.publicKey, sign: this.wallet.signTransaction };
  }

  /** Rollup: ask the VRF oracle for the next tick. */
  async tick(view: DuelView): Promise<string> {
    const { key, sign } = this.signerFor(view);
    const instruction = await program.methods
      .tick()
      .accountsPartial({ signer: key, duel: duelPda(view.id), oracleQueue: ORACLE_QUEUE })
      .instruction();
    return send(rollup, [instruction], key, sign);
  }

  /** Rollup: lock in the multiplier the player saw when they tapped. */
  async cashOut(view: DuelView): Promise<string> {
    const { key, sign } = this.signerFor(view);
    const instruction = await program.methods
      .cashOut(view.multiplier)
      .accountsPartial({ signer: key, duel: duelPda(view.id) })
      .instruction();
    return send(rollup, [instruction], key, sign);
  }

  /** Rollup: send the result back to Solana. */
  async finish(view: DuelView): Promise<string> {
    const { key, sign } = this.signerFor(view);
    const instruction = await program.methods
      .finishDuel()
      .accountsPartial({
        payer: key,
        duel: duelPda(view.id),
        magicProgram: MAGIC_PROGRAM_ID,
        magicContext: MAGIC_CONTEXT_ID,
      })
      .instruction();
    return send(rollup, [instruction], key, sign);
  }

  /** Solana: pay out. The session key pays the fee when it can, so no popup. */
  async settle(view: DuelView): Promise<string> {
    const duel = duelPda(view.id);
    const funded = (await base.getBalance(this.session.publicKey)) >= 10_000;
    const payer = funded ? this.session.publicKey : this.wallet.publicKey;
    const instruction = await program.methods
      .settleDuel()
      .accountsPartial({
        duel,
        vault: vaultPda(duel),
        creator: new PublicKey(view.players[0]),
        challenger: new PublicKey(view.players[1]!),
      })
      .instruction();
    return send(
      base,
      [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 20_000 }), instruction],
      payer,
      funded ? signWith(this.session) : this.wallet.signTransaction,
    );
  }
}
