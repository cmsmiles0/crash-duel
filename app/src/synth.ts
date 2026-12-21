// Writes every sound and both music loops as small WAV files in memory. It is only
// maths, with no access to the page, so a worker can do it while the game stays smooth.
const RATE = 22_050;

type Wave = "sine" | "triangle" | "square" | "sawtooth" | "noise";
interface Note {
  /** Pitch in Hz. For noise, the cut-off of its low-pass filter. */
  frequency: number;
  seconds: number;
  wave?: Wave;
  gain?: number;
  delay?: number;
  /** Glide to this frequency (or cut-off) by the end of the note. */
  slideTo?: number;
  /** How fast the note fades: higher is shorter. */
  decay?: number;
  /** Seconds to swell in. Short by default, slow for pads. */
  attack?: number;
  /** Stay at full volume, for loops. */
  flat?: boolean;
  /** Wobble the pitch this many times a second. */
  vibrato?: number;
  /** Soften bright waves above this frequency. */
  lowpass?: number;
}

const shapes: Record<Exclude<Wave, "noise">, (phase: number) => number> = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  triangle: (p) => 1 - 4 * Math.abs(p - Math.floor(p + 0.5)),
  square: (p) => (p % 1 < 0.5 ? 1 : -1),
  sawtooth: (p) => 2 * (p - Math.floor(p + 0.5)),
};

// Repeatable noise, so a sound is the same every time it is written.
let seed = 1;
const noise = () => {
  seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
  return seed / 0x3fffffff - 1;
};

/** How much a one-pole low-pass filter lets through per sample at this cut-off. */
const smoothing = (cutoff: number) => 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);

function mix(notes: Note[], length: number) {
  const out = new Float32Array(length);
  for (const n of notes) {
    const { frequency, seconds, wave = "sine", gain = 0.05, delay = 0, slideTo, decay = 5 } = n;
    const from = Math.floor(delay * RATE);
    const count = Math.min(Math.floor(seconds * RATE), length - from);
    const attack = RATE * (n.attack ?? 0.006);
    const release = RATE * 0.004;
    const shape = wave === "noise" ? null : shapes[wave];
    // The pitch and the volume change by the same factor every sample, so nothing
    // heavy has to run inside the loop.
    const slide = slideTo ? (slideTo / frequency) ** (1 / count) : 1;
    const fade = n.flat ? 1 : Math.exp(-decay / count);
    const soften = n.lowpass ? smoothing(n.lowpass) : 1;
    let cut = shape ? 1 : smoothing(frequency);
    let pitch = frequency;
    let level = gain;
    let phase = 0;
    let low = 0;
    for (let i = 0; i < count; i++) {
      let sample: number;
      if (shape) {
        const bend = n.vibrato ? 1 + 0.025 * Math.sin((2 * Math.PI * n.vibrato * i) / RATE) : 1;
        phase += (pitch * bend) / RATE;
        low += soften * (shape(phase) - low);
        sample = low;
      } else {
        // White noise through a low-pass: the lower the cut-off, the deeper the rumble.
        if (slideTo) cut = smoothing(pitch);
        low += cut * (noise() - low);
        sample = low * 2.2;
      }
      // The last few milliseconds fade out, so a note never stops with a click.
      const edge = n.flat ? 1 : Math.min(1, i / attack, (count - i) / release);
      out[from + i] += sample * level * edge;
      pitch *= slide;
      level *= fade;
    }
  }
  return out;
}

/** Samples as a 16-bit mono WAV file. */
function wav(samples: Float32Array) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  // A soft limiter, so loud moments round off instead of crackling.
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, Math.tanh(samples[i] * 1.4) * 0.72 * 32_767, true);
  }
  return buffer;
}

const endOf = (notes: Note[]) => Math.max(...notes.map((n) => (n.delay ?? 0) + n.seconds));

function once(notes: Note[]) {
  seed = 1;
  return wav(mix(notes, Math.ceil(endOf(notes) * RATE) + 64));
}

/** A seamless loop: the tail fades into the start, so there's no click. */
function loop(notes: Note[], seconds: number) {
  seed = 1;
  const length = Math.floor(seconds * RATE);
  const fade = Math.floor(0.15 * RATE);
  const raw = mix(notes, length + fade);
  const out = raw.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    out[i] = raw[i] * t + raw[length + i] * (1 - t);
  }
  return wav(out);
}

/** Music that loops in time: whatever still rings past the end wraps round to the start. */
function song(notes: Note[], seconds: number) {
  seed = 1;
  const length = Math.floor(seconds * RATE);
  const raw = mix(notes, Math.max(length, Math.ceil(endOf(notes) * RATE)) + 16);
  const out = raw.slice(0, length);
  for (let i = length; i < raw.length; i++) out[(i - length) % length] += raw[i];
  return wav(out);
}

/** A frequency `steps` semitones above `base`. */
const semi = (base: number, steps: number) => base * 2 ** (steps / 12);
/** A frequency `steps` semitones from A4. */
const hz = (steps: number) => semi(440, steps);

const effects: Record<string, () => Note[]> = {
  tap: () => [{ frequency: 1100, slideTo: 700, seconds: 0.04, gain: 0.05, decay: 6 }],
  hover: () => [{ frequency: 2600, seconds: 0.03, gain: 0.03, decay: 9 }],
  whoosh: () => [
    { frequency: 300, slideTo: 4200, seconds: 0.32, wave: "noise", gain: 0.06, decay: 2.5, attack: 0.08 },
  ],
  notify: () => [
    { frequency: 988, seconds: 0.16, gain: 0.05, decay: 5 },
    { frequency: 1480, seconds: 0.3, gain: 0.045, delay: 0.08, decay: 5 },
  ],
  error: () => [
    { frequency: 233, seconds: 0.12, wave: "square", gain: 0.04, lowpass: 1200, decay: 3 },
    { frequency: 196, seconds: 0.22, wave: "square", gain: 0.04, lowpass: 1200, delay: 0.13, decay: 3 },
  ],
  ping: () => [
    { frequency: 1318, seconds: 0.9, gain: 0.035, decay: 5 },
    { frequency: 1318, seconds: 0.7, gain: 0.012, delay: 0.26, decay: 6 },
    { frequency: 2637, seconds: 0.25, gain: 0.008, decay: 8 },
  ],
  launch: () => [
    { frequency: 6000, slideTo: 700, seconds: 0.7, wave: "noise", gain: 0.16, decay: 3 },
    { frequency: 110, slideTo: 38, seconds: 0.6, gain: 0.32, decay: 4 },
    ...[0, 7, 12].map((step) => ({
      frequency: semi(440, step),
      seconds: 0.45,
      wave: "triangle" as Wave,
      gain: 0.05,
      delay: 0.02,
      decay: 4,
    })),
  ],
  cash: () => [
    // A punchy body under a bright two-note "ka-ching", the loudest good news in the game.
    { frequency: 330, slideTo: 150, seconds: 0.16, gain: 0.2, decay: 6 },
    { frequency: 988, seconds: 0.08, wave: "square", gain: 0.11, lowpass: 3800, decay: 2 },
    { frequency: 1319, seconds: 0.5, wave: "square", gain: 0.11, lowpass: 3800, delay: 0.075, decay: 4.5 },
    { frequency: 2637, seconds: 0.55, gain: 0.08, delay: 0.08, decay: 5 },
    { frequency: 3951, seconds: 0.4, gain: 0.04, delay: 0.12, decay: 6 },
  ],
  rivalCash: () => [
    { frequency: 4200, slideTo: 700, seconds: 0.28, wave: "noise", gain: 0.06, decay: 3 },
    { frequency: 784, seconds: 0.12, wave: "triangle", gain: 0.08, delay: 0.05 },
    { frequency: 587, seconds: 0.22, wave: "triangle", gain: 0.08, delay: 0.15 },
  ],
  overtake: () => [
    { frequency: 800, slideTo: 5000, seconds: 0.3, wave: "noise", gain: 0.05, decay: 3, attack: 0.05 },
    ...[0, 4, 7, 12, 16].map((step, i) => ({
      frequency: semi(587, step),
      seconds: 0.14,
      wave: "square" as Wave,
      gain: 0.065,
      lowpass: 3200,
      delay: 0.05 + i * 0.045,
      decay: 4,
    })),
  ],
  crash: () => [
    { frequency: 2600, slideTo: 160, seconds: 1.3, wave: "noise", gain: 0.3, decay: 3.4 },
    { frequency: 95, slideTo: 32, seconds: 0.7, gain: 0.35, decay: 3 },
    { frequency: 190, slideTo: 55, seconds: 0.32, wave: "square", gain: 0.05, lowpass: 900, decay: 4 },
  ],
  stamp: () => [
    { frequency: 160, slideTo: 48, seconds: 0.38, gain: 0.3, decay: 6 },
    { frequency: 1800, slideTo: 400, seconds: 0.16, wave: "noise", gain: 0.09, decay: 6 },
  ],
  coins: () =>
    [0, 0.07, 0.12, 0.2, 0.25, 0.33, 0.4, 0.5, 0.58].flatMap((delay, i) => [
      {
        frequency: semi(1319, (i * 5) % 9),
        seconds: 0.06,
        wave: "square" as Wave,
        gain: 0.025,
        lowpass: 4000,
        delay,
        decay: 3,
      },
      { frequency: semi(2637, (i * 5) % 9), seconds: 0.22, gain: 0.02, delay: delay + 0.05, decay: 6 },
    ]),
  won: () => [
    ...[0, 4, 7].map((step, i) => ({
      frequency: semi(523, step),
      seconds: 0.16,
      wave: "triangle" as Wave,
      gain: 0.1,
      delay: i * 0.11,
      decay: 3,
    })),
    ...[0, 4, 7, 12].map((step) => ({
      frequency: semi(523, step),
      seconds: 0.95,
      wave: "triangle" as Wave,
      gain: 0.065,
      delay: 0.34,
      decay: 2.6,
    })),
    ...[24, 28, 31, 36].map((step, i) => ({
      frequency: semi(523, step),
      seconds: 0.25,
      gain: 0.025,
      delay: 0.42 + i * 0.07,
    })),
  ],
  lost: () =>
    [196, 185, 175, 165].map((frequency, i) => ({
      frequency,
      seconds: i === 3 ? 1.0 : 0.3,
      wave: "sawtooth" as Wave,
      gain: 0.09,
      delay: i * 0.31,
      decay: i === 3 ? 1.6 : 1.2,
      lowpass: 1100,
      vibrato: i === 3 ? 6 : undefined,
    })),
  draw: () => [
    { frequency: 523, seconds: 0.2, wave: "triangle", gain: 0.08 },
    { frequency: 659, seconds: 0.35, wave: "triangle", gain: 0.08, delay: 0.14 },
  ],
  matched: () => [
    { frequency: 600, slideTo: 2400, seconds: 0.18, wave: "noise", gain: 0.07, decay: 4 },
    { frequency: 392, seconds: 0.14, wave: "square", gain: 0.05, lowpass: 2200, delay: 0.02 },
    { frequency: 784, seconds: 0.4, wave: "square", gain: 0.05, lowpass: 2200, delay: 0.14, decay: 4 },
  ],
  levelUp: () => [
    ...[0, 2, 4, 5, 7, 9, 11, 12, 16, 19, 24].map((step, i) => ({
      frequency: semi(523, step),
      seconds: 0.12,
      wave: "triangle" as Wave,
      gain: 0.07,
      delay: i * 0.055,
    })),
    { frequency: semi(523, 24), seconds: 0.8, gain: 0.05, delay: 0.6, decay: 3 },
  ],
  badge: () => [
    { frequency: 1568, seconds: 0.9, gain: 0.06, decay: 3.5 },
    { frequency: 2093, seconds: 0.9, gain: 0.05, delay: 0.09, decay: 3.5 },
    { frequency: 3136, seconds: 0.7, gain: 0.03, delay: 0.18, decay: 4 },
  ],
  xp: () => [{ frequency: 1760, seconds: 0.04, wave: "triangle", gain: 0.03, decay: 6 }],
};

/** The climb's blip rises an octave each time the multiplier doubles, up to this many steps. */
export const TOP_TICK = 30;
export const TOP_MILESTONE = 6;

for (let i = 0; i < 3; i++) {
  // Picking from a row of choices: higher for the ones further along.
  effects[`select${i}`] = () => [
    { frequency: semi(660, i * 4), seconds: 0.07, wave: "triangle", gain: 0.07, decay: 5 },
    { frequency: semi(1320, i * 4), seconds: 0.05, gain: 0.02, decay: 8, delay: 0.01 },
  ];
  // 3, 2, 1: each beep a step higher.
  effects[`count${i + 1}`] = () => [
    { frequency: [784, 659, 523][i], seconds: 0.14, wave: "square", gain: 0.04, decay: 6, lowpass: 2600 },
    { frequency: [1568, 1318, 1046][i], seconds: 0.1, gain: 0.015, decay: 8 },
  ];
}
for (let i = 0; i <= TOP_TICK; i++) {
  effects[`tick${i}`] = () => [
    { frequency: semi(392, i), seconds: 0.07, wave: "triangle", gain: 0.07, decay: 6 },
    { frequency: semi(784, i), seconds: 0.05, gain: 0.025, decay: 8 },
  ];
}
for (let i = 1; i <= TOP_MILESTONE; i++) {
  effects[`milestone${i}`] = () =>
    [0, 4, 7, 12].map((step, k) => ({
      frequency: semi(semi(523, i * 2), step),
      seconds: 0.18,
      wave: "square" as Wave,
      gain: 0.075,
      delay: k * 0.06,
      lowpass: 3000,
    }));
}

/** Am, F, C, G at 96 beats a minute: pads, a plucked bass, an echoing arpeggio, soft drums. */
function lobbyTrack() {
  const beat = 60 / 96;
  const bar = beat * 4;
  // Chord tones in semitones from A4, and each chord's root.
  const chords = [
    [0, 3, 7],
    [-4, 0, 3],
    [-9, -5, -2],
    [-2, 2, 5],
  ];
  const roots = [0, -4, 3, -2];
  const notes: Note[] = [];
  chords.forEach((chord, b) => {
    const t0 = b * bar;
    for (const c of chord) {
      for (const detune of [1, 1.006]) {
        notes.push({
          frequency: hz(c - 12) * detune,
          seconds: bar + 0.4,
          wave: "sawtooth",
          lowpass: 900,
          gain: 0.012,
          attack: 0.5,
          decay: 1.4,
          delay: t0,
        });
      }
    }
    for (let i = 0; i < 8; i++) {
      notes.push({
        frequency: hz(roots[b] - 24),
        seconds: beat * 0.45,
        wave: "sawtooth",
        lowpass: 380,
        gain: i % 2 ? 0.05 : 0.075,
        decay: 4,
        delay: t0 + (i * beat) / 2,
      });
    }
    const tones = [...chord, chord[0] + 12];
    const pattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2];
    pattern.forEach((p, i) => {
      const delay = t0 + (i * beat) / 4;
      const frequency = hz(tones[p]);
      notes.push({ frequency, seconds: 0.15, wave: "square", lowpass: 2200, gain: 0.014, decay: 7, delay });
      // An echo three sixteenths later.
      notes.push({ frequency, seconds: 0.15, wave: "square", lowpass: 1600, gain: 0.005, decay: 7, delay: delay + beat * 0.75 });
    });
    for (const k of [0, 2]) notes.push({ frequency: 120, slideTo: 42, seconds: 0.3, gain: 0.14, decay: 7, delay: t0 + k * beat });
    for (const s of [1, 3]) notes.push({ frequency: 3200, seconds: 0.2, wave: "noise", gain: 0.035, decay: 9, delay: t0 + s * beat });
    for (let i = 0; i < 4; i++) {
      notes.push({ frequency: 9000, seconds: 0.05, wave: "noise", gain: 0.012, decay: 10, delay: t0 + i * beat + beat / 2 });
    }
  });
  return song(notes, bar * 4);
}

/** A pulsing bass over four-on-the-floor drums at 128 beats a minute, two bars long. */
function flightTrack() {
  const beat = 60 / 128;
  const sixteenth = beat / 4;
  const notes: Note[] = [];
  // A for a bar, then F and G: it keeps pulling upward.
  const roots = [0, 0, 0, 0, 0, 0, 0, 0, -4, -4, -4, -4, -2, -2, -2, -2];
  for (let i = 0; i < 32; i++) {
    const root = roots[Math.floor(i / 2)];
    notes.push({
      frequency: hz(root - (i % 4 === 0 ? 36 : 24)),
      seconds: sixteenth * 0.9,
      wave: "sawtooth",
      lowpass: i % 4 === 0 ? 300 : 520,
      gain: i % 4 === 0 ? 0.09 : 0.06,
      decay: 3,
      delay: i * sixteenth,
    });
    notes.push({
      frequency: 9000,
      seconds: 0.04,
      wave: "noise",
      gain: i % 2 ? 0.016 : 0.006,
      decay: 10,
      delay: i * sixteenth,
    });
  }
  for (let b = 0; b < 8; b++) {
    notes.push({ frequency: 130, slideTo: 40, seconds: 0.28, gain: 0.16, decay: 7, delay: b * beat });
    if (b % 2) notes.push({ frequency: 2800, seconds: 0.18, wave: "noise", gain: 0.04, decay: 9, delay: b * beat });
  }
  const stabs: [number, number[]][] = [
    [0, [0, 3, 7]],
    [beat * 4, [-4, 0, 3]],
    [beat * 6, [-2, 2, 5]],
  ];
  for (const [delay, chord] of stabs) {
    for (const c of chord) {
      notes.push({ frequency: hz(c), seconds: 0.3, wave: "square", lowpass: 1700, gain: 0.012, decay: 6, delay });
    }
  }
  // A high, quiet line that climbs over the two bars.
  [7, 8, 10, 12, 10, 12, 14, 15].forEach((step, i) => {
    notes.push({ frequency: hz(step), seconds: 0.2, wave: "triangle", gain: 0.02, decay: 6, delay: i * beat + sixteenth * 2 });
  });
  return song(notes, beat * 8);
}

/** The rocket's engine: a low rumble that loops. */
const engineLoop = () =>
  loop(
    [
      { frequency: 55, seconds: 2.2, wave: "sawtooth", gain: 0.1, flat: true, lowpass: 320 },
      { frequency: 82.5, seconds: 2.2, wave: "sawtooth", gain: 0.06, flat: true, lowpass: 420 },
      { frequency: 700, seconds: 2.2, wave: "noise", gain: 0.12, flat: true },
    ],
    2,
  );

const loops: Record<string, () => ArrayBuffer> = {
  engine: engineLoop,
  lobby: lobbyTrack,
  flight: flightTrack,
};

/** Every sound by name, in the order they are likely to be needed. */
export const ALL_SOUNDS = [
  ...["tap", "hover", "select0", "select1", "select2", "whoosh"],
  ...Object.keys(loops),
  ...Object.keys(effects),
].filter((key, i, all) => all.indexOf(key) === i);

/** Writes one sound as a WAV file. */
export const write = (key: string) => (loops[key] ?? (() => once(effects[key]())))();

/** A moment of silence, to unlock a player during the first tap. */
export const silence = () => once([{ frequency: 440, seconds: 0.05, gain: 0 }]);
