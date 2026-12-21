// Writes every sound away from the page, so the game never waits for it.
import { ALL_SOUNDS, write } from "./synth";

for (const key of ALL_SOUNDS) {
  const data = write(key);
  postMessage({ key, data }, { transfer: [data] });
}
close();
