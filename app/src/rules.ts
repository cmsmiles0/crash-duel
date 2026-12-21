// The same flight rules as the program's engine.rs, for drawing and practice.
export const START = 100;
const GROWTH_BPS = 700;
export const CRASH_BPS = 600;
export const MAX_TICKS = 120;
/** Lamports: 0.01, 0.05 and 0.1 SOL. */
export const STAKES = [10_000_000, 50_000_000, 100_000_000];
export const LAUNCH_SECS = 5;

export const grow = (m: number) => m + Math.max(1, Math.floor((m * GROWTH_BPS) / 10_000));

/** 214 → "2.14×" */
export const times = (m: number) => `${(m / 100).toFixed(2)}×`;
export const sol = (lamports: number) => `${+(lamports / 1e9).toFixed(3)} SOL`;
