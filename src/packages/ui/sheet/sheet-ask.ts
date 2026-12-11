/* One in-page Claude ask for an open sheet (Break into steps, Fill in): busy while it runs, a plain error when it fails,
   a redraw at each end. */
import {
  errorCode,
  sampleOrNull,
  type SampleCapability,
} from "../shared/artifact-runtime.ts";
import { viewState, type Sheet } from "../shared/state.ts";

/** Runs `ask` with Claude; false when the page has no Claude or this view may not use it (nothing is redrawn then). `failed` is the error for a refused or
    unusable reply. The sheet is redrawn only while it is still the open one. */
export async function askForSheet(
  c: Sheet,
  redraw: () => void,
  ask: (sample: SampleCapability) => Promise<void>,
  failed: string,
): Promise<boolean> {
  const sample = await sampleOrNull();
  if (!sample) return false;
  c.busy = true;
  c.error = "";
  redraw();
  let granted = true;
  try {
    await ask(sample);
  } catch (e) {
    const code = errorCode(e);
    granted = code !== "not_granted";
    c.error =
      code === "rate_limited"
        ? "Claude is busy right now. Try again in a minute."
        : granted
          ? failed
          : "";
  }
  c.busy = false;
  if (granted && viewState.sheet === c) redraw();
  return granted;
}
