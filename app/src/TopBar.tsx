import { memo, useState } from "react";
import { short } from "./format";
import { Avatar, Logo, Moon, MusicOff, MusicOn, SoundOff, SoundOn, Sun } from "./icons";
import { walletLogo } from "./knownWallets";
import { NETWORK_LABEL } from "./links";
import { isMuted, music, setMuted } from "./sound";
import type { useWallets } from "./useWallets";

interface Props {
  wallets: ReturnType<typeof useWallets>;
  /** In SOL, or null until it is known. */
  balance: number | null;
  onWallet: () => void;
}

/** The logo, the sections, sound and colour switches, and your wallet. */
export const TopBar = memo(function TopBar({ wallets, balance, onWallet }: Props) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme!);
  const [quiet, setQuiet] = useState(isMuted);
  const [tunes, setTunes] = useState(music.isOn);
  const { wallet, isGuest, walletName, walletIcon } = wallets;
  const me = wallet?.publicKey.toBase58();
  const logo = walletLogo(walletName, walletIcon);

  const flipTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    window.useTheme(next); // from index.html, which also sets it before the first paint
    localStorage.setItem("crash-duel:theme", next);
    setTheme(next);
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#play">
          <Logo />
          Crash Duel
          <small className="net">{NETWORK_LABEL}</small>
        </a>
        <nav className="links" aria-label="Sections">
          <a href="#play">Play</a>
          <a href="#progress">Progress</a>
          <a href="#how">How to play</a>
        </nav>
        <div className="actions">
          <button
            className="square"
            data-sfx
            onClick={() => {
              music.setOn(!tunes);
              setTunes(!tunes);
            }}
            aria-label={tunes ? "Turn music off" : "Turn music on"}
            aria-pressed={tunes}
            title={tunes ? "Music on" : "Music off"}
          >
            {tunes ? <MusicOn /> : <MusicOff />}
          </button>
          <button
            className="square"
            data-sfx
            onClick={() => {
              setMuted(!quiet);
              setQuiet(!quiet);
            }}
            aria-label={quiet ? "Turn sound on" : "Turn sound off"}
            aria-pressed={!quiet}
            title={quiet ? "Sound off" : "Sound on"}
          >
            {quiet ? <SoundOff /> : <SoundOn />}
          </button>
          <button
            className="square"
            data-sfx
            onClick={flipTheme}
            aria-label={theme === "dark" ? "Use light colours" : "Use dark colours"}
            title={theme === "dark" ? "Light colours" : "Dark colours"}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          {me && !isGuest ? (
            <button className="wallet on" data-sfx onClick={onWallet} aria-label="Your wallet">
              {logo ? <img src={logo} alt="" width="22" height="22" /> : <Avatar seed={me} tone="you" size={22} />}
              <span className="wallet-name">{short(me)}</span>
              {balance !== null && (
                <b>
                  {balance.toFixed(3)}
                  <span className="unit"> SOL</span>
                </b>
              )}
            </button>
          ) : (
            <>
              {me && balance !== null && (
                <button className="wallet on guest" data-sfx onClick={onWallet} title="Your guest wallet">
                  <span className="wallet-name">Guest</span>
                  <b>{balance.toFixed(3)} SOL</b>
                </button>
              )}
              <button className="wallet" data-sfx onClick={onWallet} aria-label="Connect wallet">
                Connect<span className="wide">wallet</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
});
