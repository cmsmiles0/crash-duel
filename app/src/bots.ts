// Practice rivals. Each picks a cash-out target in its own range; the bolder ones
// raise it to beat you if you cash out first.
import { grow } from "./rules";

export type BotId = "cal" | "nova" | "rex";

export interface Bot {
  id: BotId;
  name: string;
  style: string;
  /** Lowest and highest target, in hundredths (150 = 1.50x). */
  range: [number, number];
  /** Rides on to beat you, up to this multiplier. 0 = never chases. */
  chaseUpTo: number;
  quips: { cash: string[]; win: string[]; lose: string[]; crash: string[] };
}

export const BOTS: Bot[] = [
  {
    id: "cal",
    name: "Careful Cal",
    style: "Cashes out early",
    range: [115, 165],
    chaseUpTo: 0,
    quips: {
      cash: ["Safe and sound.", "A bird in the hand…", "Locking it in!"],
      win: ["Slow and steady wins.", "Patience, rookie.", "Told you, safety first."],
      lose: ["Too rich for my blood.", "Well flown, pilot.", "I'll stick to the slow lane."],
      crash: ["See? Dangerous up there.", "Phew."],
    },
  },
  {
    id: "nova",
    name: "Steady Nova",
    style: "Plays it smart",
    range: [140, 320],
    chaseUpTo: 380,
    quips: {
      cash: ["That'll do.", "Calculated.", "Right on target."],
      win: ["Read you like a chart.", "GG. Try again?", "The numbers never lie."],
      lose: ["Nicely timed.", "You out-flew me.", "Respect."],
      crash: ["Unlucky roll.", "The VRF giveth…"],
    },
  },
  {
    id: "rex",
    name: "Reckless Rex",
    style: "Goes for the moon",
    range: [220, 900],
    chaseUpTo: 2_000,
    quips: {
      cash: ["MOON SECURED!", "Rex is rich!", "Who's scared now?"],
      win: ["Fortune favours the bold!", "Should've held, chicken.", "TO THE MOON!"],
      lose: ["Worth it.", "Rex regrets nothing.", "Next time, the moon."],
      crash: ["KABOOM! Again!", "Worth it.", "I regret nothing!"],
    },
  },
];

export const botById = (id: string | null | undefined) => BOTS.find((b) => b.id === id) ?? BOTS[1];

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
export const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];

/** A fresh target, spread evenly on a log scale, so low values come more often. */
export function botTarget(bot: Bot) {
  const [low, high] = bot.range;
  return Math.round(Math.exp(Math.log(low) + random() * Math.log(high / low)));
}

/** If you already cashed out above its target, a bold bot rides on to beat you. */
export function chase(bot: Bot, target: number, yours: number) {
  if (!yours || target > yours || yours >= bot.chaseUpTo) return target;
  return grow(yours);
}

export { random };
