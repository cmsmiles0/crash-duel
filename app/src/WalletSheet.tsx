import { useEffect, useRef, useState } from "react";
import { copyText, short } from "./format";
import { Avatar, Close } from "./icons";
import { KNOWN_WALLETS, isWallet, walletLogo } from "./knownWallets";
import { MAINNET, NETWORK_LABEL, explorer, walletBrowsers } from "./links";
import type { useWallets } from "./useWallets";

interface Props {
  open: boolean;
  onClose: () => void;
  wallets: ReturnType<typeof useWallets>;
  /** In SOL, or null until it is known. */
  balance: number | null;
  onFunded: () => void;
}

const onPhone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);

/** Every logo on the same tile, so the four look like one set. */
const WalletLogo = ({ icon }: { icon: string }) => (
  <span className="wallet-logo">
    <img src={icon} alt="" />
  </span>
);

/** Choose, inspect or leave a wallet. A bottom sheet on phones. */
export function WalletSheet({ open, onClose, wallets, balance, onFunded }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { wallet, isGuest, ready, options, walletName, walletIcon } = wallets;
  const address = wallet?.publicKey.toBase58();
  const logo = isGuest ? null : walletLogo(walletName, walletIcon);

  useEffect(() => {
    const d = dialog.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) {
      setProblem(null);
      setCopied(false);
    }
  }, [open]);

  const fund = async (target = wallet) => {
    if (!target) return;
    setBusy(true);
    setProblem(null);
    try {
      const { getTestSol } = await import("./guest");
      await getTestSol(target.publicKey);
      onFunded();
      onClose();
    } catch (error) {
      console.error(error);
      setProblem("The free faucet is busy. Try again in a minute, or use the link below.");
    } finally {
      setBusy(false);
    }
  };

  const playAsGuest = async () => {
    setBusy(true);
    try {
      await fund(await wallets.makeGuest());
    } catch (error) {
      console.error(error);
      setProblem("Could not create the guest wallet. Check your connection and try again.");
      setBusy(false);
    }
  };

  const copy = () =>
    copyText(address!).then(
      () => setCopied(true),
      () => setProblem("Copying was blocked. Press and hold the address instead."),
    );

  const others = options.filter((o) => !KNOWN_WALLETS.some((k) => isWallet(o.name, k.name)));
  const inApp = onPhone ? walletBrowsers() : [];

  const choices = (
    <>
      <div className="options">
        {KNOWN_WALLETS.map(({ name, href, icon }) => {
          const found = options.find((o) => isWallet(o.name, name));
          const app = inApp.find((a) => a.name === name);
          const face = (
            <>
              <WalletLogo icon={icon} />
              <span>{name}</span>
            </>
          );
          if (found)
            return (
              <button
                key={name}
                className="option"
                aria-label={`Connect ${name}`}
                onClick={() => {
                  found.connect();
                  onClose();
                }}
              >
                {face}
              </button>
            );
          return (
            <a
              key={name}
              className={`option ${app ? "" : "missing"}`}
              href={app?.href ?? href}
              target={app ? undefined : "_blank"}
              rel="noreferrer"
              aria-label={app ? `Open in ${name}` : `Install ${name}`}
              title={app ? `Open in ${name}` : `Install ${name}`}
            >
              {face}
            </a>
          );
        })}
        {others.map((option) => (
          <button
            key={option.name}
            className="option"
            onClick={() => {
              option.connect();
              onClose();
            }}
          >
            <WalletLogo icon={option.icon} />
            <span>{option.name}</span>
          </button>
        ))}
      </div>
      {ready && options.length === 0 && (
        <p className="fine">
          {onPhone
            ? "Pick your wallet to open Crash Duel inside its app."
            : "No wallet found in this browser. Pick one to install it, then reload."}
        </p>
      )}
    </>
  );

  const network = MAINNET ? null : (
    <p className="net-note">
      <i aria-hidden="true" />
      <span>
        Crash Duel runs on <b>Solana {NETWORK_LABEL}</b>. Switch your wallet to {NETWORK_LABEL} in its settings
        before you connect.
      </span>
    </p>
  );

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="wallet-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-body">
        <div className="row">
          <h2 id="wallet-title">{wallet && !isGuest ? "Your wallet" : "Connect a wallet"}</h2>
          <button className="square" aria-label="Close" onClick={onClose}>
            <Close />
          </button>
        </div>

        {(!wallet || isGuest) && (
          <>
            {network}
            {choices}
          </>
        )}

        {wallet && address && (
          <div className="account">
            <div className="row">
              <span className="who-wallet">
                {logo ? <WalletLogo icon={logo} /> : <Avatar seed={address} tone="you" size={38} />}
                <span>
                  <b>{isGuest ? "Guest wallet" : (walletName ?? "Wallet")}</b>
                  <code>{short(address)}</code>
                </span>
              </span>
              <span className="net-tag">
                <i aria-hidden="true" />
                {NETWORK_LABEL}
              </span>
            </div>
            <p className="big-balance">
              <span>Balance</span>
              <b>{balance === null ? "…" : `${balance.toFixed(3)} SOL`}</b>
            </p>
            <div className="row">
              <button className="small" onClick={copy}>
                {copied ? "Copied" : "Copy address"}
              </button>
              <a href={explorer("address", address)} target="_blank" rel="noreferrer">
                View in explorer
              </a>
            </div>
            {!MAINNET && (
              <button onClick={() => fund()} disabled={busy}>
                {busy ? "Getting free test SOL…" : "Get free test SOL"}
              </button>
            )}
            {isGuest ? (
              <p className="fine">This guest wallet lives only in this browser.</p>
            ) : (
              <button
                className="ghost"
                onClick={() => {
                  wallets.disconnect?.();
                  onClose();
                }}
              >
                Disconnect
              </button>
            )}
          </div>
        )}

        {!wallet && !MAINNET && (
          <button className="guest-option" onClick={playAsGuest} disabled={busy}>
            <span>
              <b>{busy ? "Getting your free test SOL…" : "No wallet? Play as a guest"}</b>
              <small>A wallet in this browser, with free test SOL</small>
            </span>
          </button>
        )}

        {problem && (
          <p className="problem" role="alert">
            {problem}{" "}
            <a href="https://faucet.solana.com" target="_blank" rel="noreferrer">
              faucet.solana.com
            </a>
          </p>
        )}
      </div>
    </dialog>
  );
}
