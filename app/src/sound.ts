// Plays the sounds and music that synth.ts writes, through ordinary <audio> elements.
// Web Audio would be simpler, but starting it can freeze the page for over half a
// second on some computers.
//
// Phones only let a page play sound from an element that first played during a tap.
// So on the first tap a small pool of players is unlocked and reused after that.
import { ALL_SOUNDS, TOP_MILESTONE, TOP_TICK, silence, write } from "./synth";
import { whenIdle } from "./timing";

const SLOT = "crash-duel:muted";
const MUSIC_SLOT = "crash-duel:music";
const POOL = 12;
let muted = localStorage.getItem(SLOT) === "1";
let lastPlayed = 0;

export const isMuted = () => muted;
export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem(SLOT, value ? "1" : "0");
  if (value) engine.stop();
  else writeAll();
  music.apply();
}

// Finished sounds, by name.
const urls = new Map<string, string>();
const asUrl = (data: ArrayBuffer) => URL.createObjectURL(new Blob([data], { type: "audio/wav" }));

function keep(key: string, data: ArrayBuffer) {
  if (urls.has(key)) return;
  urls.set(key, asUrl(data));
  if (key === "lobby" || key === "flight") music.apply();
}

let writing = false;
/** Writes every sound in the background, so none is ever made in the middle of a tap. */
function writeAll() {
  if (writing) return;
  writing = true;
  const here = () => {
    // No worker in this browser: write one sound at a time, between frames.
    const left = ALL_SOUNDS.filter((key) => !urls.has(key));
    const next = () => {
      const key = left.shift();
      if (!key) return;
      keep(key, write(key));
      whenIdle(next);
    };
    whenIdle(next);
  };
  try {
    const worker = new Worker(new URL("./synth.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => keep(data.key, data.data);
    worker.onerror = () => {
      worker.terminate();
      here();
    };
  } catch {
    here();
  }
}

let quietUrl = "";
const silent = () => (quietUrl ||= asUrl(silence()));

// Players: unlocked on the first tap, then reused.
const pool: HTMLAudioElement[] = [];
let turn = 0;

function voice() {
  if (!pool.length) return new Audio();
  for (let k = 0; k < pool.length; k++) {
    const a = pool[(turn + k) % pool.length];
    if (a.paused || a.ended) {
      turn = (turn + k + 1) % pool.length;
      return a;
    }
  }
  const a = pool[turn];
  turn = (turn + 1) % pool.length;
  return a;
}

function play(key: string) {
  if (muted) return;
  try {
    // Effects are short enough to write on the spot if the worker has not got there yet.
    if (!urls.has(key)) keep(key, write(key));
    lastPlayed = performance.now();
    const a = voice();
    a.src = urls.get(key)!;
    a.play().catch(() => {
      // Blocked or no sound device. The game works the same.
    });
  } catch (error) {
    console.error(error); // A missing sound must never stop the button that made it.
  }
}

function unlock() {
  if (pool.length) return;
  for (let i = 0; i < POOL; i++) {
    const a = new Audio(silent());
    a.preload = "auto";
    a.play().catch(() => {});
    pool.push(a);
  }
  engine.unlock();
  music.unlock();
}

// The sound device sleeps after about 10 quiet seconds and takes a moment to wake,
// so wake it as soon as a finger or mouse goes down, before the tap's sound is due.
const wake = () => {
  unlock();
  if (!muted && performance.now() - lastPlayed > 8_000) {
    lastPlayed = performance.now();
    const a = voice();
    a.src = silent();
    a.play().catch(() => {});
  }
};
addEventListener("pointerdown", wake, { capture: true, passive: true });
addEventListener("keydown", wake, { capture: true, passive: true });

/** A short vibration on phones that allow it, only once the player has tapped. */
const buzz = (pattern: number | number[]) => {
  if (muted || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  navigator.vibrate(pattern);
};

type Player = HTMLAudioElement & { preservesPitch: boolean };
/** A looping player, unlocked now with silence. Its real sound is swapped in later. */
function looper() {
  const a = new Audio(silent()) as Player;
  a.preload = "auto";
  a.preservesPitch = false;
  a.play().catch(() => {});
  return a;
}

/** The rocket's engine: a rumble that loops and rises in pitch as the multiplier climbs. */
const engine = (() => {
  let el: Player | null = null;
  return {
    unlock() {
      el ??= looper();
    },
    start() {
      const url = urls.get("engine");
      if (muted || !el || !url) return;
      if (el.src !== url) {
        el.src = url;
        el.loop = true;
      }
      el.currentTime = 0;
      el.volume = 0.4;
      el.playbackRate = 0.8;
      el.play().catch(() => {});
    },
    /** Higher pitch as the rocket climbs. */
    speed(multiplier: number) {
      if (!el || el.paused) return;
      el.playbackRate = Math.min(2.4, 0.8 + 0.5 * Math.log2(multiplier / 100));
    },
    /** Quieter once you're safe. Phones ignore volume, which is fine. */
    soften() {
      if (el) el.volume = 0.18;
    },
    stop() {
      el?.pause();
    },
  };
})();

type Track = "lobby" | "flight";
const TRACKS: Track[] = ["lobby", "flight"];

/** A laid-back loop for the lobby, and a driving one that speeds up with the rocket. */
const music = (() => {
  let on = localStorage.getItem(MUSIC_SLOT) !== "0";
  let want: Track | null = null;
  const players: Partial<Record<Track, Player>> = {};
  const fades = new Map<HTMLAudioElement, number>();
  const level: Record<Track, number> = { lobby: 0.5, flight: 0.55 };

  const stopFade = (a: HTMLAudioElement) => {
    clearInterval(fades.get(a));
    fades.delete(a);
  };
  const fadeOut = (a: HTMLAudioElement) => {
    if (a.paused || fades.has(a)) return;
    const from = a.volume;
    let step = 0;
    fades.set(
      a,
      window.setInterval(() => {
        step++;
        a.volume = Math.max(0, from * (1 - step / 8));
        if (step >= 8) {
          stopFade(a);
          a.pause();
        }
      }, 35),
    );
  };

  const api = {
    /** During the first tap: unlock one player per track. */
    unlock() {
      for (const track of TRACKS) players[track] ??= looper();
      api.apply();
    },
    apply() {
      const playing = on && !muted && !document.hidden ? want : null;
      for (const track of TRACKS) {
        const a = players[track];
        if (a && track !== playing) fadeOut(a);
      }
      if (!playing) return;
      const a = players[playing];
      const url = urls.get(playing);
      if (!a || !url) return;
      stopFade(a);
      if (a.src !== url) {
        a.src = url;
        a.loop = true;
      }
      a.volume = level[playing];
      if (a.paused) {
        if (playing === "flight") {
          a.currentTime = 0;
          a.playbackRate = 1;
        }
        a.play().catch(() => {});
      }
    },
    /** Which loop should play now, or none. */
    set(track: Track | null) {
      if (track === want) return;
      want = track;
      api.apply();
    },
    /** The flight loop speeds up and rises in pitch with the multiplier. */
    rate(multiplier: number) {
      const a = players.flight;
      if (a && want === "flight") a.playbackRate = Math.min(1.6, 1 + 0.2 * Math.log2(multiplier / 100));
    },
    isOn: () => on,
    setOn(value: boolean) {
      on = value;
      localStorage.setItem(MUSIC_SLOT, value ? "1" : "0");
      api.apply();
    },
  };
  document.addEventListener("visibilitychange", () => api.apply());
  return api;
})();

if (!muted) whenIdle(writeAll);

export { music };

let lastHover = 0;

export const sound = {
  engine,
  tap: () => play("tap"),
  /** A very quiet tick as the mouse moves onto a button. */
  hover: () => {
    const now = performance.now();
    if (now - lastHover < 60) return;
    lastHover = now;
    play("hover");
  },
  /** Picking from a row of up to three choices. */
  select: (index: number) => play(`select${index}`),
  whoosh: () => play("whoosh"),
  notify: () => play("notify"),
  error: () => {
    play("error");
    buzz([30, 40, 30]);
  },
  /** While waiting for a rival. */
  ping: () => play("ping"),
  /** 3, 2, 1. */
  countdown: (n: number) => {
    play(`count${n}`);
    buzz(12);
  },
  launch: () => {
    play("launch");
    buzz([20, 40, 40]);
  },
  /** One step of the climb: the blip rises an octave every time the multiplier doubles. */
  tick: (multiplier: number) => play(`tick${Math.min(TOP_TICK, Math.round(12 * Math.log2(multiplier / 100)))}`),
  /** Passing 2x, 3x, 5x, 10x and so on. */
  milestone: (level: number) => {
    play(`milestone${Math.min(TOP_MILESTONE, level)}`);
    buzz([15, 30, 15]);
  },
  /** Your multiplier just passed your rival's cash-out. */
  overtake: () => {
    play("overtake");
    buzz([15, 25, 15, 25, 15]);
  },
  cash: () => {
    play("cash");
    buzz(25);
  },
  rivalCash: () => {
    play("rivalCash");
    buzz([10, 40, 10]);
  },
  crash: () => {
    engine.stop();
    music.set(null);
    play("crash");
    buzz([70, 40, 90]);
  },
  /** The verdict lands with a thump, then its fanfare, then coins for a win. */
  result: (verdict: "won" | "lost" | "draw") => {
    engine.stop();
    play("stamp");
    setTimeout(() => play(verdict), 180);
    if (verdict === "won") {
      setTimeout(() => play("coins"), 750);
      buzz([30, 50, 30, 50, 90]);
    }
    if (verdict === "lost") buzz(140);
  },
  matched: () => {
    play("matched");
    buzz([40, 60, 40]);
  },
  levelUp: () => {
    play("levelUp");
    buzz([20, 30, 20, 30, 60]);
  },
  badge: () => {
    play("badge");
    buzz(30);
  },
  xp: () => play("xp"),
};
