/* The bar under the break page (bar.html): the break type, countdown, "N more min" and Skip. */
import { clockText, type BarState } from "./bar-state.ts";

interface BarHost {
  skip(): void;
  postpone(): void;
  onState(show: (state: BarState) => void): void;
}
const host = (window as unknown as { barHost: BarHost }).barHost;

const el = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`bar.html is missing #${id}`);
  return found;
};
const button = (id: string): HTMLButtonElement => {
  const found = el(id);
  if (!(found instanceof HTMLButtonElement))
    throw new Error(`#${id} is not a button`);
  return found;
};
const name = el("name");
const countdown = el("countdown");
const postpone = button("postpone");
const skip = button("skip");

postpone.addEventListener("click", () => {
  host.postpone();
});
skip.addEventListener("click", () => {
  host.skip();
});

host.onState((s) => {
  name.textContent = s.name;
  countdown.textContent = clockText(s.secondsLeft);
  // a type with no postpones or no skip shows no button for it, rather than one that never works
  postpone.hidden = s.maxPostpones <= 0;
  skip.hidden = s.skipInSeconds === null;
  postpone.textContent = `${String(s.postponeMinutes)} more min (${String(s.postponesLeft)} left)`;
  postpone.disabled = s.postponesLeft <= 0;
  const skipIn = s.skipInSeconds ?? 0;
  skip.disabled = skipIn > 0;
  skip.textContent = skipIn > 0 ? `Skip (${String(skipIn)})` : "Skip";
});
