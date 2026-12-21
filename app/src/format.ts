/** A wallet address, shortened: "9fjG…5KYG". */
export const short = (key: string) => `${key.slice(0, 4)}…${key.slice(-4)}`;

/** Copies text. Browsers only offer the clipboard on https pages, so plain http, such as a
 *  phone on your own Wi-Fi, copies the old way. */
export async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const box = document.createElement("textarea");
  box.value = text;
  // Inside an open window if there is one: nothing outside it can be selected.
  (document.querySelector("dialog[open]") ?? document.body).append(box);
  box.select();
  const done = document.execCommand("copy");
  box.remove();
  if (!done) throw new Error("Copying was blocked");
}
