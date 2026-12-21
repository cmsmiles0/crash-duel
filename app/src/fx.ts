// Bursts of coins or confetti, made of plain elements the browser animates on its
// own. Nothing runs per frame in JavaScript, so it stays smooth on phones.
import { prefersStill } from "./timing";

let layer: HTMLDivElement | null = null;

const CONFETTI = ["#14f195", "#b67cff", "#6ee7ff", "#14f195", "#9a91c0"];

export function burst(
  x: number,
  y: number,
  { count = 24, kind = "confetti", spread = 1 }: { count?: number; kind?: "confetti" | "coin"; spread?: number } = {},
) {
  if (prefersStill()) return;
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "fx";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
  }
  for (let i = 0; i < count; i++) {
    const bit = document.createElement("i");
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3 * spread;
    const power = (90 + Math.random() * 170) * spread;
    bit.className = kind;
    bit.style.cssText = [
      `left:${x}px`,
      `top:${y}px`,
      `--dx:${(Math.cos(angle) * power).toFixed(0)}px`,
      `--dy:${(Math.sin(angle) * power).toFixed(0)}px`,
      `--fall:${(140 + Math.random() * 160).toFixed(0)}px`,
      `--r:${(Math.random() * 720 - 360).toFixed(0)}deg`,
      `--t:${(0.9 + Math.random() * 0.6).toFixed(2)}s`,
      `--c:${CONFETTI[i % CONFETTI.length]}`,
    ].join(";");
    bit.addEventListener("animationend", () => bit.remove());
    layer.append(bit);
  }
}

/** A burst from the middle of an element. */
export function burstFrom(el: Element | null, options?: Parameters<typeof burst>[2]) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, options);
}
