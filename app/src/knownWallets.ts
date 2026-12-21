// The wallets always on show, with their own logos.
import backpack from "./assets/wallets/backpack.png";
import jupiter from "./assets/wallets/jupiter.svg";
import phantom from "./assets/wallets/phantom.png";
import solflare from "./assets/wallets/solflare.png";

export interface KnownWallet {
  name: string;
  /** Where to install it. */
  href: string;
  icon: string;
}

export const KNOWN_WALLETS: KnownWallet[] = [
  { name: "Phantom", href: "https://phantom.com", icon: phantom },
  { name: "Solflare", href: "https://solflare.com", icon: solflare },
  { name: "Backpack", href: "https://backpack.exchange", icon: backpack },
  { name: "Jupiter", href: "https://jup.ag/mobile", icon: jupiter },
];

/** Whether a wallet found in the browser is this one: "Jupiter Wallet" is Jupiter. */
export const isWallet = (found: string, name: string) => found.toLowerCase().split(" ")[0] === name.toLowerCase();

/** A wallet's logo: ours when we know it, so it always fits the page's colours. */
export const walletLogo = (name: string | null, own: string | null) =>
  KNOWN_WALLETS.find((k) => name && isWallet(name, k.name))?.icon ?? own;
