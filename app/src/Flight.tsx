import { useCallback, useEffect, useRef, useState } from "react";
import { MILESTONES } from "./Arena";
import { botById } from "./bots";
import type { DuelView } from "./chain";
import { short } from "./format";
import { burstFrom } from "./fx";
import { Avatar, BotFace } from "./icons";
import { sol, times } from "./rules";
import { music, sound } from "./sound";
import { useCountdown } from "./timing";

interface Props {
  view: DuelView;
  seat: number;
  practice: boolean;
  cashing: boolean;
  me: string | null;
  onCashOut: () => void;
}

interface Entry {
  id: number;
  text: string;
  tone: string;
}

/** How many rolls fit in the strip. */
const STRIP = 26;

/** Every tick is one random roll: a bar for each one survived, red for the crash. */
function Rolls({ ticks, crashed }: { ticks: number; crashed: boolean }) {
  const total = ticks + (crashed ? 1 : 0);
  const first = Math.max(0, total - STRIP + (crashed ? 0 : 1));
  return (
    <div className="rolls" aria-hidden="true">
      {Array.from({ length: STRIP }, (_, i) => {
        const roll = first + i;
        const kind = roll < ticks ? "safe" : crashed && roll === ticks ? "crash" : roll === ticks && ticks ? "next" : "";
        return <i key={roll} className={kind} />;
      })}
    </div>
  );
}

/** The controls while the rocket flies: both players, every roll, and the cash-out button. */
export function FlightPanel({ view, seat, practice, cashing, me, onCashOut }: Props) {
  const rivalSeat = 1 - seat;
  const bot = practice ? botById(view.players[1]) : null;
  const rivalName = bot ? bot.name.split(" ")[1] : "Rival";
  const rivalKey = view.players[rivalSeat];
  const mine = view.cashed[seat];
  const theirs = view.cashed[rivalSeat];
  const over = view.status !== "flying";
  const launched = view.ticks > 0;
  const countdown = useCountdown(view.launchAt, !over && !launched);
  const button = useRef<HTMLButtonElement>(null);
  const seq = useRef(0);
  const [log, setLog] = useState<Entry[]>(() => [
    {
      id: 0,
      text: practice ? `Practice duel against ${bot!.name}` : `Both stakes locked: ${sol(view.stake * 2)} in the pot`,
      tone: "",
    },
  ]);
  const add = (text: string, tone = "") => setLog((l) => [{ id: ++seq.current, text, tone }, ...l].slice(0, 6));

  // The engine runs while the rocket flies, also after a reload mid-flight.
  useEffect(() => {
    if (launched && !over) sound.engine.start();
    return () => sound.engine.stop();
    // Only on arrival and leaving: ticks and the countdown handle the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sounds and log lines for whatever just changed on chain (or in practice).
  const heard = useRef({ ticks: view.ticks, crashed: view.crashed, cashed: [...view.cashed], multiplier: view.multiplier });
  useEffect(() => {
    const h = heard.current;
    if (view.ticks > h.ticks) {
      sound.tick(view.multiplier);
      sound.engine.speed(view.multiplier);
      music.rate(view.multiplier);
      if (h.ticks === 0) add("Lift-off", "go");
      const passed = MILESTONES.filter(([m]) => h.multiplier < m && view.multiplier >= m).pop();
      if (passed && !view.crashed) {
        sound.milestone(MILESTONES.indexOf(passed) + 1);
        add(`Passed ${passed[0] / 100}×`);
      }
      const t = view.cashed[rivalSeat];
      if (t && !view.cashed[seat] && !view.crashed && h.multiplier <= t && view.multiplier > t) {
        sound.overtake();
        add(`You passed ${rivalName}'s ${times(t)}`, "me");
      }
    }
    if (view.crashed && !h.crashed) {
      sound.crash();
      add(`Crashed at ${times(view.multiplier)}`, "down");
    }
    if (view.cashed[seat] && !h.cashed[seat]) {
      sound.cash();
      sound.engine.soften();
      burstFrom(button.current, { kind: "coin", count: 18 });
      add(`You cashed out at ${times(view.cashed[seat])}`, "me");
    }
    if (view.cashed[rivalSeat] && !h.cashed[rivalSeat]) {
      sound.rivalCash();
      add(`${rivalName} cashed out at ${times(view.cashed[rivalSeat])}`, "rival");
    }
    if (view.status !== "flying" && !view.crashed) sound.engine.stop();
    heard.current = { ticks: view.ticks, crashed: view.crashed, cashed: [...view.cashed], multiplier: view.multiplier };
  }, [view, seat, rivalSeat, rivalName]);

  // Countdown beeps, rising, then ignition. Starts unset, so the first number beeps too.
  const counted = useRef(-1);
  useEffect(() => {
    if (countdown === counted.current || launched || over) return;
    if (countdown >= 1 && countdown <= 3) sound.countdown(countdown);
    if (countdown === 0) {
      sound.launch();
      sound.engine.start();
    }
    counted.current = countdown;
  }, [countdown, launched, over]);

  const canCash = !over && launched && !mine && !cashing;
  const cash = useCallback(() => {
    if (canCash) onCashOut();
  }, [canCash, onCashOut]);

  // Space bar cashes out on a computer, only while the rocket flies.
  useEffect(() => {
    if (over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      cash();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [over, cash]);

  const ahead = !!theirs && !mine && view.multiplier > theirs;
  const hint = ahead ? "and win" : theirs && !mine ? `You need more than ${times(theirs)}` : `Beat ${rivalName}`;

  // The button's three lines: what a press does, the number, and why.
  let face: [string, string?, string?];
  if (mine) {
    const them = theirs ? `got ${times(theirs)}` : view.crashed ? "crashed" : "is still riding";
    face = ["Cashed out", times(mine), `${rivalName} ${them}`];
  } else if (cashing) face = ["Cashing out…", times(view.multiplier)];
  else if (!launched) face = [countdown ? "Get ready" : "Lift-off"];
  else if (over) face = ["Crashed", times(view.multiplier)];
  else face = ["Cash out", times(view.multiplier), hint];

  const row = (who: "me" | "rival", cashed: number) => {
    const state = cashed ? times(cashed) : view.crashed ? "Crashed" : launched ? "Riding" : "Ready";
    const tone = cashed ? "safe" : view.crashed ? "lost" : "";
    return (
      <li className={`${who} ${tone}`}>
        {who === "me" ? (
          <Avatar seed={me ?? "you"} tone="you" size={30} />
        ) : bot ? (
          <BotFace id={bot.id} />
        ) : (
          <Avatar seed={rivalKey ?? "rival"} tone="rival" size={30} />
        )}
        <b>{who === "me" ? "You" : bot ? bot.name : rivalKey ? short(rivalKey) : "Rival"}</b>
        <span key={state}>{state}</span>
      </li>
    );
  };

  return (
    <section className="flight-panel" aria-label="Flight controls">
      <div className="panel-head">
        <h2>{practice ? "Practice" : "Live duel"}</h2>
        <span className="pot">
          {practice ? (
            "No SOL at stake"
          ) : (
            <>
              Pot <b>{sol(view.stake * 2)}</b>
            </>
          )}
        </span>
      </div>

      <ul className="duelists">
        {row("me", mine)}
        {row("rival", theirs)}
      </ul>

      <div>
        <div className="rolls-head">
          <span>{practice ? "Crash rolls" : "VRF crash rolls"}</span>
          <b className={view.crashed ? "down" : ""}>
            {view.crashed ? "Crashed" : launched ? `${view.ticks} survived` : "6% crash chance each"}
          </b>
        </div>
        <Rolls ticks={view.ticks} crashed={view.crashed} />
      </div>

      <ol className="log" aria-live="polite">
        {log.map((e) => (
          <li key={e.id} className={e.tone}>
            {e.text}
          </li>
        ))}
      </ol>

      <button
        ref={button}
        className={`cash ${mine ? "done" : ""} ${ahead ? "ahead" : ""} ${launched ? "" : "early"}`}
        disabled={!canCash}
        onPointerDown={(e) => {
          // On the finger going down, not up: every millisecond counts here.
          if (e.button === 0) cash();
        }}
        onClick={(e) => {
          // Keyboard presses arrive as clicks with no pointer.
          if (e.detail === 0) cash();
        }}
      >
        <span className="what">{face[0]}</span>
        {face[1] && <b className="worth">{face[1]}</b>}
        {face[2] && <small>{face[2]}</small>}
      </button>
      <p className="keys">
        Press <kbd>Space</kbd> to cash out
      </p>
    </section>
  );
}
