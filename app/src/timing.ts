import { useEffect, useState } from "react";

/** Runs a job once the page is quiet, so it never holds up a tap or an animation. */
export const whenIdle = (f: () => void) =>
  "requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 1_500 }) : setTimeout(f, 300);

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
/** Whether this player asked their device for less motion. */
export const prefersStill = () => reduced.matches;

/** Whole seconds left until `launchAt` (unix seconds). Redraws once a second. */
export function useCountdown(launchAt: number | null, active: boolean) {
  const [left, setLeft] = useState(() => secondsTo(launchAt));
  useEffect(() => {
    let timer = 0;
    const next = () => {
      const secs = secondsTo(launchAt);
      setLeft(secs);
      // Wake exactly when the next whole second begins.
      if (active && secs > 0) timer = window.setTimeout(next, launchAt! * 1000 - Date.now() - (secs - 1) * 1000 + 4);
    };
    next();
    return () => clearTimeout(timer);
  }, [launchAt, active]);
  return left;
}

const secondsTo = (launchAt: number | null) =>
  launchAt === null ? 0 : Math.max(0, Math.ceil(launchAt - Date.now() / 1000));
