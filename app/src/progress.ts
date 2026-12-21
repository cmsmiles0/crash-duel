// The player's progress, kept in this browser: XP, level, streaks and badges.
// It never touches the chain, so practice and real duels both count.
import { useEffect, useState } from "react";
import { BOTS } from "./bots";
import type { DuelView } from "./chain";
import { grow, times } from "./rules";

export interface Profile {
  xp: number;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
  /** Best cash-out, in hundredths. */
  bestCash: number;
  badges: string[];
  /** Practice bots beaten at least once. */
  beaten: string[];
  /** The last duel counted, so a duel never counts twice. */
  last: string;
}

export interface Badge {
  id: string;
  name: string;
  about: string;
}

export const BADGES: Badge[] = [
  { id: "first-flight", name: "First flight", about: "Finish your first duel." },
  { id: "first-win", name: "First win", about: "Win a duel." },
  { id: "double-up", name: "Double up", about: "Cash out at 2× or more." },
  { id: "moon", name: "To the moon", about: "Cash out at 5× or more." },
  { id: "nerves", name: "Nerves of steel", about: "Win after your rival cashed out first." },
  { id: "photo", name: "Photo finish", about: "Win by a single tick." },
  { id: "close-call", name: "Close call", about: "Cash out one tick before the crash." },
  { id: "hat-trick", name: "Hat trick", about: "Win 3 duels in a row." },
  { id: "on-chain", name: "On chain", about: "Finish a real duel on Solana devnet." },
  { id: "high-roller", name: "High roller", about: "Play a 0.1 SOL duel." },
  { id: "bot-hunter", name: "Bot hunter", about: "Beat all three practice bots." },
];

const RANKS = ["Cadet", "Cadet", "Pilot", "Pilot", "Ace", "Ace", "Captain", "Captain", "Commander", "Commander"];

/** XP needed to go from `level` to the next one. */
const need = (level: number) => 80 + 40 * (level - 1);

export function levelOf(xp: number) {
  let level = 1;
  let into = xp;
  while (into >= need(level)) {
    into -= need(level);
    level++;
  }
  return { level, into, span: need(level), rank: RANKS[level - 1] ?? "Legend" };
}

const extra = new URLSearchParams(location.search).get("player");
const SLOT = `crash-duel:profile${extra ? `:${extra}` : ""}`;
const CHANGED = "crash-duel:profile";

const fresh = (): Profile => ({
  xp: 0,
  played: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  streak: 0,
  bestStreak: 0,
  bestCash: 0,
  badges: [],
  beaten: [],
  last: "",
});

export function loadProfile(): Profile {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(SLOT) ?? "{}") };
  } catch {
    return fresh();
  }
}

function save(profile: Profile) {
  localStorage.setItem(SLOT, JSON.stringify(profile));
  // A result screen saves while it draws: let the rest of the app hear about it
  // once that drawing is done, as React requires.
  queueMicrotask(() => dispatchEvent(new Event(CHANGED)));
}

/** The profile, kept current when a duel adds to it. */
export function useProfile() {
  const [profile, setProfile] = useState(loadProfile);
  useEffect(() => {
    const update = () => setProfile(loadProfile());
    addEventListener(CHANGED, update);
    addEventListener("storage", update);
    return () => {
      removeEventListener(CHANGED, update);
      removeEventListener("storage", update);
    };
  }, []);
  return profile;
}

export interface Award {
  /** What earned XP: the flight first, then any new badges. */
  lines: { label: string; xp: number; badge?: string; streak?: boolean }[];
  before: Profile;
  after: Profile;
}

/** Counts a finished duel once: XP, stats and any new badges. */
export function award(input: {
  view: DuelView;
  seat: number;
  verdict: "won" | "lost" | "draw";
  practice: boolean;
}): Award {
  const { view, seat, verdict, practice } = input;
  const before = loadProfile();
  if (before.last === view.id) {
    return { lines: [], before, after: before };
  }
  const mine = view.cashed[seat];
  const theirs = view.cashed[1 - seat];
  const scale = practice ? 0.5 : 1;
  const xp = (n: number) => Math.max(1, Math.round(n * scale));

  const after: Profile = { ...before, badges: [...before.badges], beaten: [...before.beaten], last: view.id };
  after.played++;
  if (verdict === "won") {
    after.wins++;
    after.streak++;
  } else {
    after.streak = 0;
    if (verdict === "lost") after.losses++;
    else after.draws++;
  }
  after.bestStreak = Math.max(after.bestStreak, after.streak);
  after.bestCash = Math.max(after.bestCash, mine);
  const bot = practice ? (view.players[1] ?? "") : "";
  if (practice && verdict === "won" && !after.beaten.includes(bot)) after.beaten.push(bot);

  const lines: Award["lines"] = [{ label: practice ? "Practice flight" : "Duel on chain", xp: xp(10) }];
  if (verdict === "won") lines.push({ label: "Win", xp: xp(30) });
  if (verdict === "draw") lines.push({ label: "Draw", xp: xp(8) });
  if (mine) lines.push({ label: `Cash-out ${times(mine)}`, xp: xp(Math.min(40, (mine - 100) / 5)) });
  if (verdict === "won" && after.streak >= 2) {
    lines.push({ label: `${after.streak} wins in a row`, xp: xp(Math.min(25, 5 * after.streak)), streak: true });
  }

  const earned: Record<string, boolean> = {
    "first-flight": true,
    "first-win": verdict === "won",
    "double-up": mine >= 200,
    moon: mine >= 500,
    nerves: verdict === "won" && theirs > 0,
    photo: verdict === "won" && theirs > 0 && mine === grow(theirs),
    "close-call": mine > 0 && view.crashed && view.multiplier === mine,
    "hat-trick": after.streak >= 3,
    "on-chain": !practice,
    "high-roller": !practice && view.stake >= 100_000_000,
    "bot-hunter": BOTS.every((b) => after.beaten.includes(b.id)),
  };
  for (const b of BADGES) {
    if (!earned[b.id] || after.badges.includes(b.id)) continue;
    after.badges.push(b.id);
    lines.push({ label: `${b.name} badge`, xp: 25, badge: b.id });
  }

  after.xp += lines.reduce((sum, l) => sum + l.xp, 0);
  save(after);
  return { lines, before, after };
}
