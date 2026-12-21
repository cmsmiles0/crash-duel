// A throwaway devnet wallet kept in this browser, for playing without an extension.
import "./polyfills";
import { Keypair, LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { base, type Wallet } from "./chain";

// `?player=2` keeps a second guest in the same browser, to duel yourself in two tabs.
const extra = new URLSearchParams(location.search).get("player");
const SLOT = `crash-duel:guest${extra ? `:${extra}` : ""}`;

const asWallet = (key: Keypair): Wallet => ({
  publicKey: key.publicKey,
  signTransaction: async (tx) => {
    tx.partialSign(key);
    return tx;
  },
});

export function savedGuest(): Wallet | null {
  const saved = localStorage.getItem(SLOT);
  return saved
    ? asWallet(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved))))
    : null;
}

export function createGuest(): Wallet {
  const key = Keypair.generate();
  localStorage.setItem(SLOT, JSON.stringify([...key.secretKey]));
  return asWallet(key);
}

/** Asks the devnet faucet for SOL and waits until it lands. */
export async function getTestSol(owner: PublicKey) {
  const before = await base.getBalance(owner);
  await base.requestAirdrop(owner, 0.5 * LAMPORTS_PER_SOL);
  for (let i = 0; i < 40; i++) {
    await new Promise((done) => setTimeout(done, 500));
    if ((await base.getBalance(owner)) > before) return;
  }
  throw new Error("The faucet did not answer in time.");
}
