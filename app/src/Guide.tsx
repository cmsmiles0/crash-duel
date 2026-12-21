// Two guides under the game, closed until you open them: how to play, and how Crash
// Duel works on Solana and MagicBlock.
import { memo, useId, useState, type ReactNode } from "react";
import { explorer, PROGRAM } from "./links";
import { CRASH_BPS, LAUNCH_SECS, STAKES, START, grow } from "./rules";

const CLIMB = grow(START) - START; // percent a tick, from the rules
const CRASH = CRASH_BPS / 100;
/** "0.01, 0.05 or 0.1 SOL" */
const AMOUNTS = new Intl.ListFormat("en-GB", { type: "disjunction" }).format(STAKES.map((s) => `${s / 1e9}`)) + " SOL";

/** A card that opens and closes on click, animating its height. */
function Fold(props: { title: string; art: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <article className={`fold ${open ? "expanded" : ""}`}>
      <button className="fold-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} data-sfx>
        <span className="fold-art" aria-hidden="true">
          {props.art}
        </span>
        <span className="fold-title">
          <b>{props.title}</b>
        </span>
        <span className="fold-toggle" aria-hidden="true">
          <i />
          <i />
        </span>
      </button>
      <div className="fold-body" id={id} role="region" aria-label={props.title}>
        <div className="fold-inner">{props.children}</div>
      </div>
    </article>
  );
}

/** A tiny flight that draws itself, then cashes out. */
const FlightArt = () => (
  <svg viewBox="0 0 56 56" className="art-flight">
    <path className="art-ground" d="M8 46h40" />
    <path className="art-line" d="M8 46 C 22 45, 32 38, 44 16" pathLength={1} />
    <circle className="art-cash" cx="44" cy="16" r="3.2" />
  </svg>
);

/** A dot travelling Solana → MagicBlock → Solana. */
const FlowArt = () => (
  <svg viewBox="0 0 56 56" className="art-flow">
    <path className="art-track" d="M12 40 C 12 14, 44 14, 44 40" />
    <circle className="art-node sol" cx="12" cy="40" r="4" />
    <circle className="art-node mb" cx="28" cy="20.5" r="4" />
    <circle className="art-node sol" cx="44" cy="40" r="4" />
    <circle className="art-runner" r="2.6" />
  </svg>
);

export const Guide = memo(function Guide() {
  return (
    <section id="how" className="guide" aria-label="Guides">
      <Fold title="How to play" art={<FlightArt />}>
        <ol className="play-steps">
          <li>
            <b>Connect a wallet</b>
            <span>Or start in Practice against a bot. Practice is free.</span>
          </li>
          <li>
            <b>Pick your stake</b>
            <span>{AMOUNTS}. You and your rival lock the same amount.</span>
          </li>
          <li>
            <b>Find a rival</b>
            <span>Join an open duel, open your own, or send a friend your invite link.</span>
          </li>
          <li>
            <b>Ride</b>
            <span>
              After a {LAUNCH_SECS}-second countdown the rocket lifts off. The multiplier climbs {CLIMB}% every tick.
            </span>
          </li>
          <li>
            <b>Cash out</b>
            <span>
              Tap <em>Cash out</em> or press <kbd>Space</kbd> to lock in your multiplier before it crashes.
            </span>
          </li>
        </ol>
        <ul className="outcomes">
          <li className="win">
            <i aria-hidden="true" />
            <span>
              <b>Higher cash-out</b> takes both stakes.
            </span>
          </li>
          <li className="lose">
            <i aria-hidden="true" />
            <span>
              <b>Ride into the crash</b> and you get nothing.
            </span>
          </li>
          <li className="even">
            <i aria-hidden="true" />
            <span>
              <b>Both crash, or a tie,</b> and both stakes go back.
            </span>
          </li>
        </ul>
      </Fold>

      <Fold title="How Crash Duel works" art={<FlowArt />}>
        <p className="lead">
          Two players, one rocket. You both stake SOL and ride the same flight. Cash out higher than your rival before it
          crashes, and you take both stakes.
        </p>
        <ol className="flow">
          <li>
            <small>Solana</small>
            <b>Stake</b>
            <span>Both stakes are locked in a vault owned by the Crash Duel contract.</span>
          </li>
          <li className="mb">
            <small>Ephemeral Rollup</small>
            <b>Flight</b>
            <span>The duel moves to a rollup, so ticks and cash-outs land in milliseconds with no fees or wallet pop-ups.</span>
          </li>
          <li>
            <small>Solana</small>
            <b>Settle</b>
            <span>The result is committed back to Solana, the winner is paid from the vault, and the accounts close.</span>
          </li>
        </ol>
        <div className="fair">
          <b>Fair by design</b>
          <span>
            Every tick asks a verifiable random function (VRF) whether the rocket crashes ({CRASH}% a tick).
            Anyone can check its answers, so neither the players nor this site can pick when it crashes.
          </span>
        </div>
        <a className="fold-link" href={explorer("address", PROGRAM)} target="_blank" rel="noreferrer">
          See the contract on Solana Explorer
        </a>
      </Fold>
    </section>
  );
});
