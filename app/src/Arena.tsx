// The game screen: the sky, both players, the multiplier and every big moment.
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { botById, pick } from "./bots";
import type { DuelView } from "./chain";
import { short } from "./format";
import { burstFrom } from "./fx";
import { Avatar, BotFace } from "./icons";
import { START, sol, times } from "./rules";
import { Sky, type OnDemo } from "./Sky";
import { prefersStill, useCountdown } from "./timing";
import type { Verdict } from "./useDuel";

export type ArenaMode = "idle" | "waiting" | "flight" | "result";

/** Multipliers worth a cheer as the rocket passes them. */
export const MILESTONES: [number, string][] = [
  [200, "Double!"],
  [300, "Triple!"],
  [500, "5× Moonshot!"],
  [1000, "10× Legendary!"],
  [2000, "20× Unreal!"],
  [5000, "50× Cosmic!"],
];

/** Time spent waiting, as m:ss. */
function Elapsed() {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);
  const secs = Math.floor((now - start) / 1000);
  return <span className="elapsed">{`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}</span>;
}

/** The big number in three parts, so its digits stay still while they change. */
const Figure = forwardRef<HTMLSpanElement>((_, ref) => (
  <span ref={ref} className="multiplier">
    <b>1</b>
    <i>.00</i>
    <em>×</em>
  </span>
));

/** Writes straight to the page: this can run every frame, too often for React. */
function setFigure(el: HTMLElement | null, m: number) {
  if (!el) return;
  const [whole, part] = (m / 100).toFixed(2).split(".");
  const [a, b] = el.children;
  if (a.textContent !== whole) a.textContent = whole;
  if (b.textContent !== `.${part}`) b.textContent = `.${part}`;
}

/** The flight's multiplier. It counts up fast, so it always shows what a tap would lock in. */
function Multiplier({ value }: { value: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let frame = 0;
    const step = (now: number) => {
      const t = prefersStill() ? 1 : Math.min(1, Math.max(0, now - start) / 160);
      from.current = a + (value - a) * t;
      setFigure(el.current, Math.round(from.current));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    if (value !== a && !prefersStill()) {
      el.current!.animate([{ transform: "scale(1)" }, { transform: "scale(1.035)" }, { transform: "scale(1)" }], {
        duration: 220,
        easing: "ease-out",
      });
    }
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <Figure ref={el} />;
}

interface Props {
  mode: ArenaMode;
  view: DuelView | null;
  seat: number;
  practice: boolean;
  /** Your wallet address, for your avatar. */
  me: string | null;
  verdict: Verdict | null;
  /** The stake being waited on, before the duel account is read. */
  stake: number;
}

const HEADLINE = { won: "You win", lost: "You lose", draw: "Draw" };

export function Arena({ mode, view, seat, practice, me, verdict, stake }: Props) {
  const duel = mode === "flight" || mode === "result" ? view : null;
  const bot = practice && duel ? botById(duel.players[1]) : null;
  const rivalName = bot ? bot.name.split(" ")[1] : "Rival";
  const rivalKey = duel ? duel.players[1 - seat] : null;
  const mine = duel?.cashed[seat] ?? 0;
  const theirs = duel?.cashed[1 - seat] ?? 0;
  const launched = (duel?.ticks ?? 0) > 0;
  const over = !duel || duel.status !== "flying";
  const crashed = !!duel?.crashed;
  const m = duel?.multiplier ?? START;
  const countdown = useCountdown(duel?.launchAt ?? null, !!duel && !over && !launched);

  const stamp = useRef<HTMLDivElement>(null);
  const [banner, setBanner] = useState<{ id: string; text: string } | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);

  // The lobby's demo flight writes its own number and caption.
  const demoFigure = useRef<HTMLSpanElement>(null);
  const demoCaption = useRef<HTMLParagraphElement>(null);
  const onDemo = useCallback<OnDemo>((multiplier, caption, tone, down) => {
    setFigure(demoFigure.current, multiplier);
    demoFigure.current?.classList.toggle("down", down);
    const el = demoCaption.current;
    if (!el || el.textContent === caption) return;
    el.textContent = caption;
    el.className = `note ${tone}`;
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1_500);
    return () => clearTimeout(t);
  }, [banner]);
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 2_600);
    return () => clearTimeout(t);
  }, [bubble]);

  // Milestones, and the bot's comments.
  const seen = useRef({ id: "", multiplier: START, cashed: [0, 0], crashed: false });
  useEffect(() => {
    if (!duel) return;
    const p = seen.current;
    seen.current = { id: duel.id, multiplier: duel.multiplier, cashed: [...duel.cashed], crashed: duel.crashed };
    if (p.id !== duel.id) {
      setBanner(null);
      setBubble(null);
      return;
    }
    const passed = MILESTONES.filter(([v]) => p.multiplier < v && duel.multiplier >= v).pop();
    if (passed && !duel.crashed) setBanner({ id: `${duel.id}-${duel.ticks}`, text: passed[1] });
    if (bot) {
      if (duel.cashed[1] && !p.cashed[1]) setBubble(pick(bot.quips.cash));
      else if (duel.crashed && !p.crashed && !duel.cashed[1]) setBubble(pick(bot.quips.crash));
    }
  }, [duel, bot]);

  // Confetti from the verdict when you win.
  useEffect(() => {
    if (mode !== "result" || verdict !== "won") return;
    const a = setTimeout(() => burstFrom(stamp.current, { count: 44, spread: 1.3 }), 180);
    const b = setTimeout(() => burstFrom(stamp.current, { count: 26 }), 750);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [mode, verdict, duel?.id]);

  let note = "Cash out before it crashes";
  let tone = "";
  if (crashed) [note, tone] = mine ? ["You got out in time", "safe"] : ["You were still on board", "down"];
  else if (duel && over)
    [note, tone] =
      mine > theirs ? ["You got out higher", "safe"] : mine < theirs ? [`${rivalName} got out higher`, "behind"] : ["Dead even", ""];
  else if (!launched) note = countdown > 0 ? "Get ready" : "Lift-off";
  else if (mine) [note, tone] = [`You're safe at ${times(mine)}`, "safe"];
  else if (theirs && m > theirs) [note, tone] = ["You're ahead. Cash out to win", "safe"];
  else if (theirs) [note, tone] = [`${rivalName} cashed out at ${times(theirs)}. Beat it`, "behind"];

  const status = (cashed: number) =>
    cashed ? `Out at ${times(cashed)}` : crashed ? "Crashed" : launched ? "Riding" : "Ready";
  const toneOf = (cashed: number) => (cashed ? "safe" : crashed ? "lost" : "");

  return (
    <div className={`arena ${mode} ${crashed ? "crashed" : ""}`}>
      <Sky view={duel} seat={seat} rival={rivalName} demo={mode === "idle"} onDemo={onDemo} />

      {mode === "idle" && (
        <div className="readout" aria-hidden="true">
          <Figure ref={demoFigure} />
          <p ref={demoCaption} className="note">
            Ready for lift-off
          </p>
        </div>
      )}

      {mode === "waiting" && (
        <div className="scan">
          <div className="versus" aria-hidden="true">
            <Avatar seed={me ?? "you"} tone="you" size={64} />
            <span>vs</span>
            <i />
          </div>
          <h2>Looking for a rival</h2>
          <p>
            {stake ? `${sol(stake)} locked in the duel's vault` : "Opening your duel on Solana"}
            <Elapsed />
          </p>
        </div>
      )}

      {duel && (
        <>
          <div className={`duelist you ${toneOf(mine)}`}>
            <Avatar seed={me ?? "you"} tone="you" size={34} />
            <span>
              <b>You</b>
              <small key={status(mine)}>{status(mine)}</small>
            </span>
          </div>
          <div className={`duelist rival ${toneOf(theirs)}`}>
            <span>
              <b>{bot ? bot.name : rivalKey ? short(rivalKey) : "Rival"}</b>
              <small key={status(theirs)}>{status(theirs)}</small>
            </span>
            {bot ? <BotFace id={bot.id} /> : <Avatar seed={rivalKey ?? "rival"} tone="rival" size={34} />}
            {bubble && (
              <span className="bubble" key={bubble}>
                {bubble}
              </span>
            )}
          </div>

          <div className="readout">
            {mode === "result" && verdict ? (
              <div ref={stamp} className={`stamp ${verdict}`}>
                <span className="word">{HEADLINE[verdict]}</span>
                <span className="note">
                  {crashed ? `Crashed at ${times(m)}` : `Flight ended at ${times(m)}`}
                  {!practice && verdict === "won" && ` · +${sol(duel.stake)}`}
                </span>
              </div>
            ) : launched || crashed ? (
              <Multiplier value={m} />
            ) : (
              <span key={`count${countdown}`} className={`count ${countdown ? "" : "go"}`}>
                {countdown || "GO!"}
              </span>
            )}
            {mode === "flight" && (
              <p role="status" className={`note ${tone}`} key={note}>
                {note}
              </p>
            )}
          </div>

          {banner && (
            <div key={banner.id} className="banner" aria-hidden="true">
              {banner.text}
            </div>
          )}
        </>
      )}
    </div>
  );
}
