/** What the bar under the break page shows; sent by the main process every tick. */
export interface BarState {
  /** the break type's name */
  name: string;
  secondsLeft: number;
  /** null: this type is never skipped, so the bar has no Skip */
  skipInSeconds: number | null;
  postponeMinutes: number;
  postponesLeft: number;
  /** 0: this type can't be put off, so the bar has no postpone button */
  maxPostpones: number;
}

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, "0")}`;
}
