import { useEffect, useRef, useState, type CSSProperties } from "react";
import { botById, pick } from "./bots";
import type { DuelView } from "./chain";
import { short } from "./format";
import { burstFrom } from "./fx";
import { recordFlight } from "./history";
import { BadgeIcon, BotFace, External, Flame } from "./icons";
import { explorer, rollupExplorer } from "./links";
import { award, levelOf } from "./progress";
import { START, sol, times } from "./rules";
import { sound } from "./sound";
import { verdictFor, type Proof } from "./useDuel";

interface Props {
  view: DuelView;
  seat: number;
  practice: boolean;
  paid: boolean;
  proof: Proof;
  onAgain: () => void;
  onLobby: () => void;
}

const TITLE = { won: "Victory", lost: "Defeat", draw: "Dead even" };

/** One player's flight as a bar: how high they cashed out, or how far they rode into the crash. */
function Ride({ name, cashed, peak, who }: { name: string; cashed: number; peak: number; who: "me" | "rival" }) {
  const share = (m: number) => Math.max(0.04, (m - START) / Math.max(1, peak - START));
  return (
    <li className={`${who} ${cashed ? "" : "lost"}`}>
      <span>{name}</span>
      <b>{cashed ? times(cashed) : `Crashed at ${times(peak)}`}</b>
      <i style={{ "--to": share(cashed || peak) } as CSSProperties} />
    </li>
  );
}

/** How the duel ended, the XP it earned, and the money once it lands on Solana. */
export function Result({ view, seat, practice, paid, proof, onAgain, onLobby }: Props) {
  const verdict = verdictFor(view, seat);
  const bot = practice ? botById(view.players[1]) : null;
  const rival = bot ? bot.name.split(" ")[1] : "Your rival";
  const rivalKey = view.players[1 - seat];

  // Counted once, the moment the result is known.
  const [result] = useState(() => {
    recordFlight(view, seat, verdict, practice);
    return award({ view, seat, verdict, practice });
  });
  const [quip] = useState(() =>
    bot ? pick(verdict === "won" ? bot.quips.lose : verdict === "lost" ? bot.quips.win : bot.quips.crash) : null,
  );
  const before = levelOf(result.before.xp);
  const after = levelOf(result.after.xp);
  const [shown, setShown] = useState(0);
  const [bar, setBar] = useState({ level: before.level, rank: before.rank, share: before.into / before.span, move: false });
  const [leveled, setLeveled] = useState(false);
  const level = useRef<HTMLSpanElement>(null);

  // The reveal: verdict, what earned XP one line at a time, then the bar filling and a level up.
  useEffect(() => {
    sound.result(verdict);
    const timers: number[] = [];
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    let at = 700;
    result.lines.forEach((line, i) => {
      later(at, () => {
        setShown(i + 1);
        if (line.badge) sound.badge();
        else sound.xp();
      });
      at += line.badge ? 550 : 220;
    });
    if (after.level > before.level) {
      later(at, () => setBar((s) => ({ ...s, share: 1, move: true })));
      later(at + 700, () => {
        setBar({ level: after.level, rank: after.rank, share: 0, move: false });
        setLeveled(true);
        sound.levelUp();
        burstFrom(level.current, { count: 30, spread: 1.2 });
      });
      later(at + 780, () => setBar((s) => ({ ...s, share: after.into / after.span, move: true })));
    } else if (result.lines.length) {
      later(at, () => setBar((s) => ({ ...s, share: after.into / after.span, move: true })));
    }
    return () => timers.forEach(clearTimeout);
    // The reveal plays once, when the result appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let money = "";
  if (!practice) {
    if (verdict === "won") money = `${sol(view.stake * 2)} ${paid ? "sent to your wallet" : "on its way to your wallet"}`;
    else if (verdict === "draw") money = `Both stakes ${paid ? "returned" : "on their way back"}`;
    else money = `${rival} takes the ${sol(view.stake * 2)} pot`;
  }

  const gained = result.lines.slice(0, shown).reduce((sum, l) => sum + l.xp, 0);
  const ready = practice || paid;
  return (
    <section className={`result-panel ${verdict}`} aria-live="polite">
      <div className="panel-head">
        <h2>{TITLE[verdict]}</h2>
        <span className="pot">
          {practice ? (
            "Practice"
          ) : (
            <>
              Pot <b>{sol(view.stake * 2)}</b>
            </>
          )}
        </span>
      </div>

      <ul className="rides">
        <Ride who="me" name="You" cashed={view.cashed[seat]} peak={view.multiplier} />
        <Ride
          who="rival"
          name={bot ? bot.name : rivalKey ? short(rivalKey) : "Rival"}
          cashed={view.cashed[1 - seat]}
          peak={view.multiplier}
        />
      </ul>

      {bot && quip && (
        <p className="quip">
          <BotFace id={bot.id} />“{quip}”
        </p>
      )}
      {money && (
        <p className="money">
          {!ready && <i className="spin" aria-hidden="true" />}
          {money}
        </p>
      )}

      {result.lines.length > 0 && (
        <div className="xp">
          <div className="xp-head">
            <span ref={level} className={`lvl ${leveled ? "up" : ""}`}>
              {bar.level}
            </span>
            {leveled ? (
              <span className="level-up">
                <b>Level up!</b> {after.rank === before.rank ? after.rank : `Now ${after.rank}`}
              </span>
            ) : (
              <span>
                <b>Level {bar.level}</b> {bar.rank}
              </span>
            )}
            <span className="gain">+{gained} XP</span>
          </div>
          <div className="bar">
            <i className={bar.move ? "move" : ""} style={{ "--to": bar.share } as CSSProperties} />
          </div>
          <ul className="lines">
            {result.lines.slice(0, shown).map((line) => (
              <li key={line.label} className={line.badge ? "new" : undefined}>
                {line.badge && (
                  <span className="badge-chip got">
                    <BadgeIcon id={line.badge} />
                  </span>
                )}
                {line.streak && <Flame />}
                <span>{line.label}</span>
                <b>+{line.xp}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!practice && (
        <p className="proof">
          {proof.stake && (
            <a href={explorer("tx", proof.stake)} target="_blank" rel="noreferrer">
              Stake <External />
            </a>
          )}
          {proof.cash && (
            <a href={rollupExplorer(proof.cash)} target="_blank" rel="noreferrer">
              Cash-out{proof.cashMs ? ` in ${proof.cashMs} ms` : ""} <External />
            </a>
          )}
          {proof.settle && (
            <a href={explorer("tx", proof.settle)} target="_blank" rel="noreferrer">
              Payout <External />
            </a>
          )}
        </p>
      )}
      <div className="pair">
        <button className="primary" data-sfx disabled={!ready} onClick={onAgain}>
          {bot ? `Rematch ${rival}` : ready ? "Duel again" : "Paying out…"}
        </button>
        <button className="ghost" data-sfx disabled={!ready} onClick={onLobby}>
          Lobby
        </button>
      </div>
    </section>
  );
}
