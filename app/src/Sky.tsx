// The flight, drawn on one canvas that lives as long as the page: a night sky, the line
// the rocket has flown, where each player cashed out, and the rocket itself.
import { memo, useEffect, useRef } from "react";
import type { DuelView } from "./chain";
import { START, grow, times } from "./rules";
import { prefersStill } from "./timing";

// The arena is a night sky in both themes, so its colours are fixed.
const ME = "#14f195";
const RIVAL = "#b67cff";
const DOWN = "#ff4d7d";
const INK = "#d6cdfa";
const DIM = "#8a81b3";
const BG = "#0e0a1e";
const TAU = Math.PI * 2;
const UP = -Math.PI / 2;

/** The lobby's demo flight: seconds on the pad, per tick, and after the crash. */
const DEMO_PAD = 1.3;
const DEMO_TICK = 0.42;
const DEMO_REST = 2.4;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const wrap = (v: number, size: number) => ((v % size) + size) % size;

/** Multipliers for ticks 0..n, from the same rule the program uses. */
function curve(ticks: number) {
  const points = [START];
  for (let i = 0; i < ticks; i++) points.push(grow(points[i]));
  return points;
}

/** The multiplier part-way between two ticks: it grows by a share each time, so the line
 *  is one smooth curve, not a row of straight pieces. */
function valueAt(points: number[], tick: number) {
  const i = clamp(Math.floor(tick), 0, points.length - 1);
  const next = points[i + 1];
  return next ? points[i] * (next / points[i]) ** (tick - i) : points[i];
}

/** Stars, placed once: position as a share of the arena, size, depth and colour. */
const STARS = Array.from({ length: 130 }, (_, i) => {
  const r = Math.random();
  return {
    x: Math.random(),
    y: Math.random(),
    r: r < 0.72 ? 1 : r < 0.94 ? 1.7 : 2.6,
    depth: 0.2 + Math.random() * 0.8,
    alpha: 0.3 + Math.random() * 0.55,
    phase: Math.random() * TAU,
    color: i % 9 === 0 ? RIVAL : i % 13 === 0 ? "#6ee7ff" : INK,
  };
});

// The rocket, nose to the right, with the point (0, 0) at its nozzle.
const HULL = new Path2D("M27 0C20.5-8.4 9.5-8.6 0-5.4V5.4C9.5 8.6 20.5 8.4 27 0Z");
const NOSE = new Path2D("M27 0C24.6-3.1 21.6-5.1 18.4-6.3Q20.6 0 18.4 6.3C21.6 5.1 24.6 3.1 27 0Z");
const FINS = new Path2D("M9.5-6.6L-4.5-13.2-1.6-4.6ZM9.5 6.6L-4.5 13.2-1.6 4.6Z");
const NOZZLE = new Path2D("M.4-3.8H-2.4V3.8H.4Z");

function drawFlame(ctx: CanvasRenderingContext2D, length: number, width: number, color: string, alpha: number) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-2, -width);
  ctx.quadraticCurveTo(-2 - length * 0.55, -width * 1.15, -2 - length, 0);
  ctx.quadraticCurveTo(-2 - length * 0.55, width * 1.15, -2, width);
  ctx.fill();
}

function drawRocket(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, k: number, thrust: number, now: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  const base = ctx.globalAlpha;
  if (thrust > 0.02) {
    // Two sine waves out of step make a flicker that never jumps.
    const flicker = 1 + 0.16 * Math.sin(now / 31) + 0.1 * Math.sin(now / 17);
    drawFlame(ctx, 26 * thrust * flicker, 4.4, ME, 0.34 * base);
    drawFlame(ctx, 17 * thrust * flicker, 3.4, ME, 0.75 * base);
    drawFlame(ctx, 9 * thrust * flicker, 2.1, INK, base);
  }
  ctx.globalAlpha = base;
  ctx.fillStyle = RIVAL;
  ctx.fill(FINS);
  ctx.fillStyle = "#6a5a99";
  ctx.fill(NOZZLE);
  ctx.fillStyle = ME;
  ctx.fill(HULL);
  ctx.fillStyle = "#0fbf77";
  ctx.fill(NOSE);
  ctx.fillStyle = BG;
  ctx.beginPath();
  ctx.arc(12.4, 0, 3.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#6ee7ff";
  ctx.beginPath();
  ctx.arc(12.4, 0, 2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A ringed planet, drawn once per size and reused every frame. */
function paintPlanet(r: number, ratio: number) {
  const sprite = document.createElement("canvas");
  const half = r * 1.9;
  sprite.width = sprite.height = Math.ceil(half * 2 * ratio);
  const ctx = sprite.getContext("2d")!;
  ctx.scale(ratio, ratio);
  ctx.translate(half, half);
  const ring = (from: number, to: number) => {
    ctx.strokeStyle = "rgba(182, 124, 255, 0.34)";
    ctx.lineWidth = Math.max(1.2, r * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.42, -0.32, from, to);
    ctx.stroke();
  };
  ring(Math.PI, TAU); // the far half goes behind the planet
  const body = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r);
  body.addColorStop(0, "#43307c");
  body.addColorStop(1, "#1a1136");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ring(0, Math.PI);
  return { sprite, half };
}

/** A soft puff of exhaust or dust, growing as it fades. */
interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}
/** A piece of the rocket after a crash. */
interface Shard extends Puff {
  spin: number;
  angle: number;
}
/** Where a player left the flight. */
interface Mark {
  tick: number;
  m: number;
  yours: boolean;
  name: string;
  at: number;
}

export type DemoTone = "" | "safe" | "behind" | "down";
/** Called whenever the demo flight's number or caption changes. */
export type OnDemo = (multiplier: number, caption: string, tone: DemoTone, crashed: boolean) => void;

interface SkyProps {
  view: DuelView | null;
  seat: number;
  rival: string;
  /** Loop a demo duel while there is no real one, so the lobby shows how the game goes. */
  demo: boolean;
  onDemo: OnDemo;
}

export const Sky = memo(function Sky({ view, seat, rival, demo, onDemo }: SkyProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({
    view,
    seat,
    rival,
    demo,
    onDemo,
    id: "",
    fresh: true,
    /** When the latest tick arrived, and the usual gap between ticks, in milliseconds. */
    arrived: 0,
    gap: 650,
    /** How far along the line the rocket is, in ticks, and how fast it moves. */
    head: 0,
    speed: 0,
    launchedAt: 0,
    endedAt: 0,
    /** When the crash is shown: once the rocket has reached the last tick. */
    boomAt: 0,
    cashedAt: [0, 0],
  });

  useEffect(() => {
    const s = state.current;
    const now = performance.now();
    const id = view?.id ?? "";
    const over = !!view && view.status !== "flying";
    if (id !== s.id) {
      const ticks = view?.ticks ?? 0;
      Object.assign(s, {
        id,
        fresh: true,
        arrived: now,
        gap: 650,
        head: ticks,
        speed: 0,
        launchedAt: ticks ? now - 5_000 : 0,
        endedAt: over ? now : 0,
        boomAt: 0,
        cashedAt: [0, 0],
      });
    } else if (view && s.view) {
      if (view.ticks !== s.view.ticks) {
        if (s.view.ticks) s.gap = clamp(s.gap * 0.55 + (now - s.arrived) * 0.45, 350, 1_800);
        else s.launchedAt = now;
        s.arrived = now;
      }
      if (over && s.view.status === "flying") s.endedAt = now;
      view.cashed.forEach((m, i) => {
        if (m && !s.view!.cashed[i]) s.cashedAt[i] = now;
      });
    }
    Object.assign(s, { view, seat, rival, demo, onDemo });
  }, [view, seat, rival, demo, onDemo]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const family = getComputedStyle(el).fontFamily;
    let frame = 0;
    let last = performance.now();
    let ratio = 1;
    let size = { w: 0, h: 0 };
    let planet: ReturnType<typeof paintPlanet> | null = null;
    let planetR = 0;

    const puffs: Puff[] = [];
    const shards: Shard[] = [];
    let owed = 0; // puffs still to blow, so their number doesn't depend on the screen's speed
    let angle = UP;
    let burst = 0; // the crash already drawn as an explosion
    let pace = 4;
    let drift = 0;
    let climb = 0;
    let cache = { ticks: 0, points: [START] };
    // The demo duel: when it began, and the ticks where it crashes and each side leaves.
    let show = { start: 0, crash: 0, rival: 0, you: 0 };
    let told = "";

    const newShow = (now: number) => {
      const crash = 9 + Math.floor(Math.random() * 15);
      const rival = 3 + Math.floor(Math.random() * (crash - 6));
      // One time in four you ride into the crash instead.
      const you = Math.random() < 0.25 ? 0 : rival + 1 + Math.floor(Math.random() * (crash - rival - 1));
      show = { start: now, crash, rival, you };
    };

    const chip = (text: string, x: number, y: number, fill: string, ink: string, pop: number) => {
      ctx.save();
      ctx.font = `700 12px ${family}`;
      const width = ctx.measureText(text).width + 14;
      ctx.translate(x + width / 2, y + 11);
      ctx.scale(pop, pop);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-width / 2, -11, width, 22, 7);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.textBaseline = "middle";
      ctx.fillText(text, -width / 2 + 7, 0.5);
      ctx.restore();
    };

    const paint = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { w, h } = size;
      if (w < 50) return;
      const s = state.current;
      const { view, seat } = s;
      const still = prefersStill();
      if (s.fresh) {
        puffs.length = shards.length = 0;
        angle = UP;
        show.start = 0;
        s.fresh = false;
      }

      // 1. What is happening: a real flight, the lobby's demo, or a rocket on its pad.
      let ticks = view?.ticks ?? 0;
      let head = 0;
      let launched = ticks > 0;
      let crashedAt = 0;
      let leftAt = 0; // both players are out: the rocket flies on without them
      let ignition = 0; // 0 to 1 as the engine starts
      let veil = 1;
      const marks: Mark[] = [];
      const demoing = !view && s.demo && !still;
      if (demoing) {
        const length = DEMO_PAD + show.crash * DEMO_TICK + DEMO_REST;
        if (!show.start || (now - show.start) / 1000 > length) newShow(now);
        const t = (now - show.start) / 1000;
        const since = t - DEMO_PAD;
        ticks = show.crash;
        head = clamp(since / DEMO_TICK, 0, ticks);
        launched = since > 0;
        ignition = clamp(t / DEMO_PAD, 0, 1);
        if (head >= ticks) crashedAt = show.start + (DEMO_PAD + ticks * DEMO_TICK) * 1000;
        veil = Math.min(1, t / 0.3, Math.max(0, DEMO_PAD + ticks * DEMO_TICK + DEMO_REST - t) / 0.3);
      } else if (view) {
        const over = view.status !== "flying";
        // Head for the newest tick, arriving just as the next one is due, so the rocket
        // never stops and starts. Once the flight is over it catches up in a blink.
        const left = Math.max(60, s.gap * 1.05 - (now - s.arrived)) / 1000;
        if (over) s.speed = 12;
        else s.speed += ((ticks - s.head) / left - s.speed) * Math.min(1, dt * 14);
        s.head = still ? ticks : clamp(s.head + s.speed * dt, 0, ticks);
        head = s.head;
        const toLaunch = view.launchAt - Date.now() / 1000;
        ignition = launched ? 1 : over ? 0 : clamp(1 - toLaunch / 1.6, 0, 1);
        if (view.crashed && head >= ticks) crashedAt = s.boomAt ||= now;
        else if (over && !view.crashed) leftAt = s.endedAt;
      }
      if (cache.ticks !== ticks) cache = { ticks, points: curve(ticks) };
      const points = cache.points;
      const headM = valueAt(points, head);
      const crashed = crashedAt > 0;
      const climbing = launched && !crashed && !leftAt;

      if (demoing) {
        const add = (tick: number, yours: boolean) =>
          tick > 0 &&
          head >= tick &&
          marks.push({ tick, m: points[tick], yours, name: yours ? "You" : "Rival", at: show.start + (DEMO_PAD + tick * DEMO_TICK) * 1000 });
        add(show.rival, false);
        add(show.you, true);
        const you = marks.find((m) => m.yours);
        const them = marks.find((m) => !m.yours);
        const [caption, tone]: [string, DemoTone] = crashed
          ? you
            ? ["You win", "safe"]
            : ["Crashed. Your rival wins", "down"]
          : you
            ? [`You cashed out at ${times(you.m)}`, "safe"]
            : them
              ? [`Rival cashed out at ${times(them.m)}`, "behind"]
              : ["Demo flight", ""];
        const shown = Math.round(headM);
        const line = `${shown} ${caption}`;
        if (line !== told) s.onDemo(shown, caption, tone, crashed);
        told = line;
      } else if (view) {
        view.cashed.forEach((m, i) => {
          const tick = m ? points.indexOf(m) : -1;
          if (tick >= 0) marks.push({ tick, m, yours: i === seat, name: i === seat ? "You" : s.rival, at: s.cashedAt[i] });
        });
      }

      // 2. The camera: the line always fills the arena, whatever the multiplier.
      const k = clamp(w / 460, 1.15, 1.8);
      const small = w < 520;
      // On phones the number and its caption sit right above the flight, so stay below them.
      const top = small ? (h < 330 ? 156 : 178) : h * 0.38;
      const pad = { l: small ? 26 : 44, r: small ? 46 : 64, t: top, b: small ? 34 : 46 };
      const spanX = Math.max(9, head * 1.2 + 1);
      const topM = Math.max(190, headM * 1.24);
      const x = (tick: number) => pad.l + (tick / spanX) * (w - pad.l - pad.r);
      const y = (m: number) => h - pad.b - ((m - START) / (topM - START)) * (h - pad.t - pad.b);
      const floor = Math.round(y(START)) + 0.5;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (crashed && !still) {
        // One jolt that dies away, as a wave and not as noise.
        const t = (now - crashedAt) / 1000;
        const jolt = (demoing ? 3 : 7) * Math.exp(-7 * t);
        if (jolt > 0.2) ctx.translate(Math.sin(t * 62) * jolt, Math.cos(t * 51) * jolt * 0.6);
      }

      // 3. The sky: a planet, and stars that stream past faster as the rocket climbs.
      const target = still ? 0 : climbing ? 34 + 26 * Math.log2(headM / 100 + 0.6) : 5;
      pace += (target - pace) * Math.min(1, dt * 2.2);
      drift += dt * pace;
      climb += ((climbing ? Math.min(h * 0.16, head * 2.4) : 0) - climb) * Math.min(1, dt * 0.9);
      const r = Math.round(clamp(Math.min(w, h) * 0.13, 34, 86));
      if (r !== planetR) {
        planetR = r;
        planet = paintPlanet(r, ratio);
      }
      const { sprite, half } = planet!;
      ctx.drawImage(sprite, w * (small ? 0.12 : 0.15) - half, h * (small ? 0.52 : 0.43) + climb - half, half * 2, half * 2);
      const streak = pace > 46 ? Math.min(18, (pace - 46) * 0.24) : 0;
      ctx.lineCap = "round";
      for (const star of STARS) {
        const sx = wrap(star.x * w - drift * star.depth * 0.5, w);
        const sy = wrap(star.y * h + drift * star.depth, h);
        ctx.globalAlpha = star.alpha * (still ? 0.8 : 0.62 + 0.38 * Math.sin(now / 900 + star.phase));
        if (streak > 2 && star.depth > 0.6) {
          ctx.strokeStyle = star.color;
          ctx.lineWidth = star.r * 0.7;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + streak * star.depth * 0.5, sy - streak * star.depth);
          ctx.stroke();
        } else {
          ctx.fillStyle = star.color;
          if (star.r > 1) {
            ctx.beginPath();
            ctx.arc(sx, sy, star.r / 2, 0, TAU);
            ctx.fill();
          } else ctx.fillRect(sx, sy, 1, 1);
        }
      }
      ctx.globalAlpha = 1;

      // 4. The ground, and a few round multipliers up the right edge.
      ctx.fillStyle = "#1b1336";
      ctx.fillRect(-20, floor, w + 40, h);
      ctx.fillStyle = "rgba(182, 124, 255, 0.26)";
      ctx.fillRect(-20, floor - 0.5, w + 40, 1);
      if (launched) {
        ctx.font = `600 12px ${family}`;
        ctx.textBaseline = "middle";
        ctx.fillStyle = DIM;
        ctx.globalAlpha = veil;
        let below = floor;
        for (const m of [120, 150, 200, 300, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000]) {
          if (m > topM) break;
          const gy = y(m);
          if (below - gy < 24 || topM / m > 6) continue;
          below = gy;
          ctx.fillText(`${m / 100}×`, w - pad.r + 14, gy);
        }
      }

      // 5. The line flown so far, with a soft fade under it. Red after a crash.
      const tone = crashed ? DOWN : ME;
      if (launched) {
        const path = new Path2D();
        path.moveTo(x(0), floor);
        const steps = Math.ceil(clamp(head * 3, 12, 150));
        for (let i = 1; i <= steps; i++) {
          const tick = (head * i) / steps;
          path.lineTo(x(tick), y(valueAt(points, tick)));
        }
        const area = new Path2D(path);
        area.lineTo(x(head), floor);
        area.closePath();
        const fade = ctx.createLinearGradient(0, y(headM), 0, floor);
        fade.addColorStop(0, crashed ? "rgba(255, 77, 125, 0.2)" : "rgba(20, 241, 149, 0.17)");
        fade.addColorStop(1, crashed ? "rgba(255, 77, 125, 0)" : "rgba(20, 241, 149, 0)");
        ctx.globalAlpha = veil;
        ctx.fillStyle = fade;
        ctx.fill(area);
        ctx.lineJoin = "round";
        ctx.strokeStyle = tone;
        ctx.globalAlpha = 0.16 * veil;
        ctx.lineWidth = 9;
        ctx.stroke(path);
        ctx.globalAlpha = veil;
        ctx.lineWidth = 3.2;
        ctx.stroke(path);
      }

      // 6. The rocket: on its pad until lift-off, then at the head of the line.
      const hx = x(head);
      const hy = y(headM);
      let aim = UP;
      if (launched) {
        const back = Math.max(0, head - 0.5);
        aim = head > 0.02 ? Math.atan2(hy - y(valueAt(points, back)), hx - x(back)) : -0.6;
        aim = clamp(aim, -1.3, -0.12);
      }
      angle += (aim - angle) * (still ? 1 : Math.min(1, dt * 5));
      let rx = hx;
      // It stands on its fins, and lifts a little as the engine builds.
      const liftedAt = demoing ? show.start + DEMO_PAD * 1000 : s.launchedAt;
      const grounded = launched ? 1 - easeOut(clamp((now - liftedAt) / 600, 0, 1)) : 1;
      let ry = hy - grounded * (5 + 6 * easeOut(ignition)) * k;
      let shown = crashed ? 0 : veil;
      let thrust = 0;
      if (!launched) {
        thrust = ignition * 0.8;
        if (!still && ignition > 0.1) rx += Math.sin(now / 13) * 0.7 * ignition;
        ctx.globalAlpha = veil;
        ctx.fillStyle = "#4a3d75";
        ctx.beginPath();
        ctx.roundRect(hx - 17 * k, floor - 3, 34 * k, 3, 1.5);
        ctx.fill();
      } else if (climbing) thrust = 1;
      else if (leftAt) {
        const t = still ? 2 : Math.max(0, (now - leftAt) / 1000 - 0.15);
        const flown = 60 * t + 260 * t * t;
        rx += Math.cos(angle) * flown;
        ry += Math.sin(angle) * flown;
        shown = still ? 1 : clamp(1.5 - t, 0, 1);
        if (still) [rx, ry] = [hx, hy];
        thrust = 1.2;
      }

      if (!still && thrust > 0.3 && shown > 0.5) {
        owed += dt * (launched ? 46 : 60 * ignition);
        for (; owed >= 1; owed--) {
          const spread = (Math.random() - 0.5) * 0.5;
          const v = 40 + Math.random() * 60;
          if (launched) {
            puffs.push({
              x: rx - Math.cos(angle) * 16 * k,
              y: ry - Math.sin(angle) * 16 * k,
              vx: -Math.cos(angle + spread) * v,
              vy: -Math.sin(angle + spread) * v,
              age: 0,
              life: 0.45 + Math.random() * 0.4,
              size: (1.6 + Math.random() * 1.8) * k,
              color: Math.random() < 0.4 ? ME : "#7c6fae",
            });
          } else {
            // Dust rolling out along the ground.
            const side = Math.random() < 0.5 ? -1 : 1;
            puffs.push({
              x: hx + side * 6 * k,
              y: floor - 3,
              vx: side * (30 + Math.random() * 90) * ignition,
              vy: -6 - Math.random() * 12,
              age: 0,
              life: 0.7 + Math.random() * 0.6,
              size: (2 + Math.random() * 2.4) * k,
              color: "#7c6fae",
            });
          }
        }
      }

      // The crash: the rocket breaks into pieces that fall away.
      if (crashed && burst !== crashedAt) {
        burst = crashedAt;
        if (!still) {
          const colors = [DOWN, DOWN, ME, RIVAL, "#8a81b3"];
          const middle = { x: hx + Math.cos(angle) * 12 * k, y: hy + Math.sin(angle) * 12 * k };
          for (let i = 0; i < 34; i++) {
            const a = Math.random() * TAU;
            const v = 60 + Math.random() * 230;
            const kind = { ...middle, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, age: 0, color: colors[i % 5] };
            shards.push({ ...kind, life: 0.9 + Math.random() * 0.8, size: (2 + Math.random() * 3.4) * k, spin: (Math.random() - 0.5) * 16, angle: a });
          }
          for (let i = 0; i < 16; i++) {
            const a = Math.random() * TAU;
            const v = 14 + Math.random() * 60;
            puffs.push({ ...middle, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.6 + Math.random() * 0.6, size: (4 + Math.random() * 5) * k, color: i % 3 ? "#5b3a6e" : DOWN });
          }
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const t = p.age / p.life;
        ctx.globalAlpha = 0.4 * (1 - t) * veil;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + t), 0, TAU);
        ctx.fill();
      }

      // Where each player cashed out: a dot on the line, a hairline to the floor, a label.
      for (const mark of marks) {
        const tick = Math.min(mark.tick, head);
        const px = x(tick);
        const py = y(valueAt(points, tick));
        const color = mark.yours ? ME : RIVAL;
        const pop = still ? 1 : easeOutBack(clamp((now - mark.at) / 300, 0, 1));
        ctx.globalAlpha = 0.5 * veil;
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(px), py, 1, floor - py);
        ctx.globalAlpha = veil;
        ctx.fillStyle = BG;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0, 7.5 * pop), 0, TAU);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0, 5 * pop), 0, TAU);
        ctx.fill();
      }

      if (shown > 0) {
        ctx.globalAlpha = shown;
        drawRocket(ctx, rx, ry, angle, k, thrust, now);
      }

      // Labels go on last, clear of the rocket: yours above the line, theirs below it.
      for (const mark of marks) {
        const tick = Math.min(mark.tick, head);
        const px = x(tick);
        const py = y(valueAt(points, tick));
        const text = `${mark.name} ${times(mark.m)}`;
        ctx.font = `700 12px ${family}`;
        const width = ctx.measureText(text).width + 14;
        const beside = mark.yours ? px - width + 8 : px - 12;
        const lx = clamp(beside, 8, w - 8 - width);
        const ly = mark.yours ? py - 36 : Math.min(py + 14, floor + 6);
        ctx.globalAlpha = veil;
        chip(text, lx, ly, mark.yours ? ME : RIVAL, BG, still ? 1 : Math.max(0, easeOutBack(clamp((now - mark.at) / 300, 0, 1))));
      }

      for (let i = shards.length - 1; i >= 0; i--) {
        const p = shards[i];
        p.age += dt;
        if (p.age >= p.life) {
          shards.splice(i, 1);
          continue;
        }
        p.vy += 320 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        const [c, d] = [Math.cos(p.angle) * p.size, Math.sin(p.angle) * p.size];
        ctx.globalAlpha = Math.min(1, 2 * (1 - p.age / p.life)) * veil;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x + c, p.y + d);
        ctx.lineTo(p.x - d * 0.8, p.y + c * 0.8);
        ctx.lineTo(p.x - c * 0.7, p.y - d * 0.7);
        ctx.fill();
      }
      if (crashed && !still) {
        // One thin ring, once.
        const t = (now - crashedAt) / 550;
        if (t < 1) {
          ctx.globalAlpha = 0.8 * (1 - t);
          ctx.strokeStyle = DOWN;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hx, hy, (10 + 90 * easeOut(clamp(t, 0, 1))) * k, 0, TAU);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      paint(now);
    };
    // Rest while the arena is scrolled out of view.
    const eye = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    });
    eye.observe(el);
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      ratio = Math.min(devicePixelRatio || 1, 2);
      size = { w: width, h: height };
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      planetR = 0;
      // Resizing wipes the canvas just before the screen updates: paint again now, or
      // the sky blinks when the phone turns.
      paint(performance.now());
    });
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      eye.disconnect();
      resize.disconnect();
    };
  }, []);

  return <canvas ref={canvas} className="sky" aria-hidden="true" />;
});
