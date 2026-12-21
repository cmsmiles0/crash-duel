// Plain facts about the program. Kept free of Solana libraries so the page loads fast.
import { address } from "./idl/crash_duel.json";

export const PROGRAM = address;
export const ROLLUP_RPC: string =
  import.meta.env.VITE_ROLLUP_RPC ?? "https://devnet-eu.magicblock.app";

/** The Solana network the app runs on. Set VITE_NETWORK=mainnet-beta when going live. */
export const NETWORK: string = import.meta.env.VITE_NETWORK ?? "devnet";
export const MAINNET = NETWORK === "mainnet-beta";
export const NETWORK_LABEL = MAINNET ? "Mainnet" : NETWORK.charAt(0).toUpperCase() + NETWORK.slice(1);

export const explorer = (kind: "tx" | "address", id: string) =>
  `https://explorer.solana.com/${kind}/${id}${MAINNET ? "" : `?cluster=${NETWORK}`}`;
export const rollupExplorer = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=custom&customUrl=${encodeURIComponent(ROLLUP_RPC)}`;

/** A link that opens a duel for a friend to join. */
export const inviteLink = (id: string) => `${location.origin}${location.pathname}?duel=${id}`;

/** Opens this page inside a phone wallet, where the wallet can connect. These are each
 *  wallet's documented "browse" links; Jupiter has none. */
export const walletBrowsers = () => {
  const page = encodeURIComponent(location.href);
  const ref = encodeURIComponent(location.origin);
  return [
    { name: "Phantom", href: `https://phantom.com/ul/browse/${page}?ref=${ref}` },
    { name: "Solflare", href: `https://solflare.com/ul/v1/browse/${page}?ref=${ref}` },
    { name: "Backpack", href: `https://backpack.app/ul/v1/browse/${page}?ref=${ref}` },
  ];
};
