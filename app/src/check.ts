// Open the game with ?check to see, on the phone itself, what each tap does and any error.
// Shows only the browser, the taps and the errors. Nothing is sent anywhere.
export function startCheck() {
  const box = document.createElement("pre");
  box.className = "check";
  // A popover sits above everything, the wallet window included, and lets taps through.
  if ("popover" in box) box.popover = "manual";
  document.body.append(box);
  const lines: string[] = [];
  const say = (text: string) => {
    lines.push(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
    box.textContent = lines.slice(-14).join("\n");
    if (!box.popover) return;
    // Shown again each time, so it stays above a window that opened after it.
    if (box.matches(":popover-open")) box.hidePopover();
    box.showPopover();
  };
  const name = (e: Event) => {
    const el = e.target instanceof Element ? (e.target.closest("button, a") ?? e.target) : null;
    return el ? `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}"` : "?";
  };

  const chrome = /(?:Chrome|CriOS|Version)\/[\d.]+/.exec(navigator.userAgent)?.[0] ?? "unknown browser";
  const system = /Android [\d.]+|OS [\d_]+/.exec(navigator.userAgent)?.[0] ?? "";
  say(`${chrome} ${system} ${innerWidth}x${innerHeight}`);
  addEventListener("pointerdown", (e) => say(`touch ${name(e)}`), true);
  addEventListener("pointercancel", () => say("touch cancelled"), true);
  addEventListener(
    "click",
    (e) => {
      say(`tap ${name(e)}`);
      setTimeout(() => {
        const sheet = document.querySelector("dialog");
        const r = sheet?.getBoundingClientRect();
        const look = sheet && getComputedStyle(sheet);
        say(sheet?.open ? `window open, top ${r!.top | 0}, height ${r!.height | 0}, opacity ${look!.opacity}` : "window closed");
      }, 700);
    },
    true,
  );
  addEventListener("error", (e) => say(`ERROR ${e.message ?? "a file did not load"}`), true);
  addEventListener("unhandledrejection", (e) => say(`ERROR ${e.reason?.message ?? e.reason}`));
}
