// Follows one duel from stake to payout, on chain or in practice against a bot.
//
// On chain, the duel account decides what the screen shows: open means waiting
// for a rival, flying means the rocket is up, over means it lands on Solana.
import { useCallback, useEffect, useRef, useState } from "react";
import { botById, botTarget, chase, random, type BotId } from "./bots";
import type { DuelClient, DuelView, Wallet } from "./chain";
import { CRASH_BPS, MAX_TICKS, START, grow } from "./rules";

const loadChain = () => import("./chain");
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const SLOT = "crash-duel:current";

export type Phase =
  | "lobby"
  | "creating"
  | "waiting"
  | "joining"
  | "flying"
  | "landing"
  | "done";

/** Links to the transactions that prove what happened. */
export interface Proof {
  stake?: string;
  cash?: string;
  /** From the tap to confirmed on the rollup, in milliseconds. */
  cashMs?: number;
  settle?: string;
}

/** Who won, from one player's side, as soon as the flight is over. */
export type Verdict = "won" | "lost" | "draw";

export function verdictFor(view: DuelView, seat: number): Verdict {
  const [mine, theirs] = seat === 0 ? view.cashed : [view.cashed[1], view.cashed[0]];
  return mine > theirs ? "won" : mine < theirs ? "lost" : "draw";
}

function phaseOf(status: DuelView["status"]): Phase {
  switch (status) {
    case "open":
      return "waiting";
    case "flying":
      return "flying";
    case "over":
    case "finished":
      return "landing";
    case "settled":
      return "done";
    case "cancelled":
      return "lobby";
  }
}

/** A friendly message for errors that need the player to do something. */
function explain(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/insufficient|lamports|0x1\b/i.test(message)) {
    return "Not enough test SOL. Open your wallet at the top to get more, free.";
  }
  if (/rejected|declined|cancel/i.test(message)) return "You cancelled in your wallet.";
  if (/NotOpen|no longer open/i.test(message)) return "Someone else joined that duel first.";
  if (/dynamically imported|fetch/i.test(message)) {
    return "Connection lost. Check your internet and try again.";
  }
  return message;
}

/** A practice duel against a bot that picks its own cash-out point. */
function practiceDuel(bot: BotId): DuelView {
  return {
    // Each round its own id, so the screen starts fresh and progress counts it once.
    id: `practice-${bot}-${Date.now()}`,
    stake: 0,
    players: ["you", bot],
    sessions: ["you", bot],
    createdAt: Date.now() / 1000,
    launchAt: Date.now() / 1000 + 3,
    multiplier: START,
    ticks: 0,
    crashed: false,
    cashed: [0, 0],
    pending: false,
    status: "flying",
    outcome: "undecided",
    home: "rollup",
  };
}

/** One tick every ~0.65 s at most, so players can react to each one. */
const TICK_MS = 650;

export function useDuel(wallet: Wallet | null) {
  const [phase, setPhase] = useState<Phase>("lobby");
  const [view, setView] = useState<DuelView | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [practice, setPractice] = useState(false);
  // Counts practice rounds, so "Practice again" restarts the bot's clock.
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [proof, setProof] = useState<Proof>({});
  const [cashing, setCashing] = useState(false);
  const cashingRef = useRef(false);
  const clients = useRef(new Map<string, DuelClient>());
  const viewRef = useRef(view);
  viewRef.current = view;

  const me = practice ? "you" : (wallet?.publicKey.toBase58() ?? null);
  const seat = view && me ? view.players.indexOf(me) : -1;

  const client = useCallback(async () => {
    if (!wallet) throw new Error("Connect a wallet first.");
    const key = wallet.publicKey.toBase58();
    let made = clients.current.get(key);
    if (!made) {
      const { DuelClient } = await loadChain();
      made = new DuelClient(wallet);
      clients.current.set(key, made);
    }
    return made;
  }, [wallet]);

  /** Only redraw when something the screen shows has changed. */
  const publish = useCallback((next: DuelView) => {
    const was = viewRef.current;
    const same =
      was &&
      was.id === next.id &&
      was.status === next.status &&
      was.ticks === next.ticks &&
      was.crashed === next.crashed &&
      was.pending === next.pending &&
      was.cashed[0] === next.cashed[0] &&
      was.cashed[1] === next.cashed[1] &&
      was.players[1] === next.players[1] &&
      was.home === next.home;
    if (!same) {
      viewRef.current = next;
      setView(next);
    }
  }, []);

  const follow = useCallback((id: string) => {
    localStorage.setItem(SLOT, id);
    setProof((p) => (p.stake ? p : {}));
    setActiveId(id);
  }, []);

  // Pick up a duel this browser was in before a reload.
  useEffect(() => {
    if (!wallet || activeId || practice) return;
    const id = localStorage.getItem(SLOT);
    if (!id) return;
    let stop = false;
    loadChain()
      .then((chain) => chain.fetchDuel(id))
      .then((found) => {
        if (stop) return;
        const mine = found?.players.includes(wallet.publicKey.toBase58());
        if (!found || !mine || found.status === "settled" || found.status === "cancelled") {
          localStorage.removeItem(SLOT);
          return;
        }
        publish(found);
        setPhase(phaseOf(found.status));
        setActiveId(id);
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [wallet, activeId, practice, publish]);

  // The on-chain loop: watch the duel, ask for ticks, then land and pay out.
  useEffect(() => {
    if (!activeId || !wallet || practice) return;
    let stop = false;
    const me = wallet.publicKey.toBase58();
    (async () => {
      const chain = await loadChain();
      const duel = await client();
      let lastProgress = performance.now();
      let tickSentAt = -Infinity;
      let ticking = false;
      let finishedAt = -Infinity;
      let settledAt = -Infinity;
      // Settling closes the duel's accounts, so once the flight is over, a duel that is
      // gone from Solana has been paid out: by this browser or the other one.
      const paidOut = async () => {
        if (!(await chain.isClosed(activeId).catch(() => false))) return false;
        const last = viewRef.current;
        if (last?.id === activeId) {
          publish({ ...last, status: "settled", home: "solana" });
        }
        setPhase("done");
        localStorage.removeItem(SLOT);
        chain
          .lastVaultSignature(activeId)
          .then((signature) => signature && setProof((p) => (p.settle ? p : { ...p, settle: signature })))
          .catch(() => {});
        return true;
      };
      while (!stop) {
        const known = viewRef.current;
        const fast = known?.id === activeId && (known.status === "flying" || known.status === "over");
        const next = fast
          ? await chain.fetchFlying(activeId)
          : await chain.fetchDuel(activeId).catch(() => null);
        if (stop) return;
        if (!next) {
          const ended = known?.id === activeId && (known.status === "over" || known.status === "finished");
          if (ended && (await paidOut())) return;
          await sleep(fast ? 100 : 800);
          continue;
        }
        if (!known || next.ticks !== known.ticks || next.crashed !== known.crashed) {
          lastProgress = performance.now();
        }
        // The rollup may still show the duel after it went back to Solana.
        const stale = fast && next.status === "finished";
        if (!stale) {
          publish(next);
          setPhase(phaseOf(next.status));
        }
        const now = performance.now();

        if (next.status === "flying") {
          // The creator's browser asks for ticks; the rival's steps in if it stalls.
          const launched = Date.now() / 1000 >= next.launchAt;
          const free = !next.pending || now - tickSentAt > 6_000;
          const turn = next.players[0] === me || now - lastProgress > 1_500;
          const paced = now - tickSentAt > TICK_MS;
          if (launched && free && turn && !ticking && paced) {
            ticking = true;
            tickSentAt = now;
            duel
              .tick(next)
              .catch((e) => console.debug("tick:", e.message))
              .finally(() => (ticking = false));
          }
          await sleep(90);
          continue;
        }

        if (next.status === "over" && now - finishedAt > 4_000) {
          finishedAt = now;
          duel.finish(next).catch((e) => console.debug("finish:", e.message));
        }
        if (stale || (next.status === "finished" && next.home === "rollup")) {
          // Wait for Solana to own the duel again.
          const settled = await chain.fetchDuel(activeId).catch(() => null);
          if (settled && settled.home === "solana") {
            publish(settled);
            setPhase(phaseOf(settled.status));
          } else if (!settled && (await paidOut())) {
            return;
          }
          await sleep(700);
          continue;
        }
        if (next.status === "finished" && next.home === "solana" && now - settledAt > 5_000) {
          settledAt = now;
          duel
            .settle(next)
            .then((signature) => setProof((p) => ({ ...p, settle: signature })))
            .catch((e) => console.debug("settle:", e.message));
        }
        if (next.status === "settled" || next.status === "cancelled") {
          localStorage.removeItem(SLOT);
          // The other browser may have sent the payout: find it for the proof links.
          if (next.status === "settled") {
            chain
              .lastVaultSignature(activeId)
              .then((signature) => signature && setProof((p) => (p.settle ? p : { ...p, settle: signature })))
              .catch(() => {});
          }
          return;
        }
        await sleep(next.status === "open" ? 1_500 : 500);
      }
    })().catch((e) => setError(explain(e)));
    return () => {
      stop = true;
    };
  }, [activeId, wallet, practice, client, publish]);

  // Practice: the same rules, played locally against a bot.
  useEffect(() => {
    if (!practice || !viewRef.current) return;
    const bot = botById(viewRef.current.players[1]);
    let target = botTarget(bot);
    let timer = 0;
    const step = () => {
      const was = viewRef.current;
      if (!was || was.status !== "flying") return;
      const next = { ...was, cashed: [...was.cashed] as [number, number] };
      if (random() * 10_000 < CRASH_BPS || next.ticks + 1 >= MAX_TICKS) {
        next.crashed = true;
        next.status = "over";
      } else {
        next.multiplier = grow(next.multiplier);
        next.ticks += 1;
        // Bold bots ride on to beat a player who cashed out first.
        target = chase(bot, target, next.cashed[0]);
        if (!next.cashed[1] && next.multiplier >= target) next.cashed[1] = next.multiplier;
        if (next.cashed[0] && next.cashed[1]) next.status = "over";
      }
      publish(next);
      if (next.status === "flying") timer = window.setTimeout(step, TICK_MS);
      else setPhase("done");
    };
    const start = viewRef.current!;
    timer = window.setTimeout(step, Math.max(0, start.launchAt * 1000 - Date.now()) + TICK_MS);
    return () => clearTimeout(timer);
  }, [practice, round, publish]);

  const create = useCallback(
    async (stake: number) => {
      setError(null);
      setPhase("creating");
      try {
        const { id, signature } = await (await client()).create(stake);
        setProof({ stake: signature });
        follow(id);
        setPhase("waiting");
      } catch (e) {
        setError(explain(e));
        setPhase("lobby");
      }
    },
    [client, follow],
  );

  const join = useCallback(
    async (id: string) => {
      setError(null);
      setPhase("joining");
      try {
        const signature = await (await client()).join(id);
        setProof({ stake: signature });
        follow(id);
        setPhase("flying");
      } catch (e) {
        setError(explain(e));
        setPhase("lobby");
      }
    },
    [client, follow],
  );

  /** Takes the stake back. True once it has landed. */
  const cancel = useCallback(async () => {
    const current = viewRef.current;
    if (!current) return false;
    setError(null);
    try {
      await (await client()).cancel(current.id);
      localStorage.removeItem(SLOT);
      setActiveId(null);
      setView(null);
      setPhase("lobby");
      return true;
    } catch (e) {
      setError(explain(e));
      return false;
    }
  }, [client]);

  const cashOut = useCallback(async () => {
    const current = viewRef.current;
    if (!current || current.status !== "flying" || !current.ticks || seat < 0) return;
    // A tap and a key press, or a double tap, must not send two cash-outs.
    if (current.cashed[seat] || cashingRef.current) return;
    if (practice) {
      const next = { ...current, cashed: [...current.cashed] as [number, number] };
      next.cashed[seat] = current.multiplier;
      if (next.cashed[0] && next.cashed[1]) next.status = "over";
      publish(next);
      if (next.status === "over") setPhase("done");
      return;
    }
    cashingRef.current = true;
    setCashing(true);
    const tappedAt = performance.now();
    try {
      const cash = await (await client()).cashOut(current);
      const cashMs = Math.round(performance.now() - tappedAt);
      setProof((p) => ({ ...p, cash, cashMs }));
    } catch (e) {
      const message = explain(e);
      setError(/NotFlying|not flying/i.test(message) ? "Too late: the rocket crashed first." : message);
    } finally {
      cashingRef.current = false;
      setCashing(false);
    }
  }, [client, practice, publish, seat]);

  const startPractice = useCallback((bot: BotId) => {
    setError(null);
    setProof({});
    setActiveId(null);
    const duel = practiceDuel(bot);
    viewRef.current = duel;
    setView(duel);
    setPractice(true);
    setRound((n) => n + 1);
    setPhase("flying");
  }, []);

  const clearError = useCallback(() => setError(null), []);

  /** Back to the lobby after a duel. */
  const leave = useCallback(() => {
    if (activeId && phase !== "done") return;
    setPractice(false);
    setActiveId(null);
    viewRef.current = null;
    setView(null);
    setProof({});
    setError(null);
    setPhase("lobby");
  }, [activeId, phase]);

  return {
    phase,
    view,
    seat,
    practice,
    proof,
    error,
    cashing,
    clearError,
    create,
    join,
    cancel,
    cashOut,
    startPractice,
    leave,
  };
}

