// The last flights played in this browser, for the strip of recent crash points and
// the flight log. Like the profile, it never touches the chain.
import { useEffect, useState } from "react";
import type { DuelView } from "./chain";
import type { Verdict } from "./useDuel";

export interface FlightRecord {
  id: string;
  /** Unix milliseconds. */
  at: number;
  /** Where the flight ended, in hundredths. */
  peak: number;
  crashed: boolean;
  mine: number;
  theirs: number;
  verdict: Verdict;
  practice: boolean;
  /** A bot's id, or the rival's address. */
  rival: string;
  stake: number;
}

const extra = new URLSearchParams(location.search).get("player");
const SLOT = `crash-duel:flights${extra ? `:${extra}` : ""}`;
const CHANGED = "crash-duel:flights";
const KEEP = 30;

export function loadFlights(): FlightRecord[] {
  try {
    const list = JSON.parse(localStorage.getItem(SLOT) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Adds a finished flight once, newest first. */
export function recordFlight(view: DuelView, seat: number, verdict: Verdict, practice: boolean) {
  const list = loadFlights();
  if (list.some((f) => f.id === view.id)) return;
  const record: FlightRecord = {
    id: view.id,
    at: Date.now(),
    peak: view.multiplier,
    crashed: view.crashed,
    mine: view.cashed[seat],
    theirs: view.cashed[1 - seat],
    verdict,
    practice,
    rival: view.players[1 - seat] ?? "",
    stake: view.stake,
  };
  localStorage.setItem(SLOT, JSON.stringify([record, ...list].slice(0, KEEP)));
  queueMicrotask(() => dispatchEvent(new Event(CHANGED)));
}

export function useFlights() {
  const [flights, setFlights] = useState(loadFlights);
  useEffect(() => {
    const update = () => setFlights(loadFlights());
    addEventListener(CHANGED, update);
    addEventListener("storage", update);
    return () => {
      removeEventListener(CHANGED, update);
      removeEventListener("storage", update);
    };
  }, []);
  return flights;
}
