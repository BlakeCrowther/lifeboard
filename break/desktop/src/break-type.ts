/* A break type (settings.ts reads them from settings.json) and the two the app makes itself. No zod here, so the
   board's page can import these without the settings schema. */

/** A break type's id: lowercase letters, digits and `-`, as `TYPE_ID_PART` inside a longer pattern. */
export const TYPE_ID_PART = "[a-z0-9-]{1,40}";
export const TYPE_ID = new RegExp(`^${TYPE_ID_PART}$`);

/** A length in minutes as the tray and Settings show it: under a minute in seconds. */
export const lengthText = (minutes: number): string =>
  minutes < 1
    ? `${String(Math.round(minutes * 60))} s`
    : `${String(minutes)} min`;

export interface BreakType {
  /** lowercase letters, digits and `-`; never changes */
  id: string;
  name: string;
  /** work time between this type's breaks */
  workMinutes: number;
  breakMinutes: number;
  postponeMinutes: number;
  maxPostpones: number;
  /** seconds before Skip unlocks (0 = at once), or "never": the break can't be skipped */
  skip: number | "never";
  /** page shown during this type's breaks; empty = the settings' url */
  url: string;
}

/** The one type a person gets when they choose none: today's 5-minute break every 50 minutes. */
export const DEFAULT_TYPE: BreakType = {
  id: "break",
  name: "Break",
  workMinutes: 50,
  breakMinutes: 5,
  postponeMinutes: 5,
  maxPostpones: 2,
  skip: 15,
  url: "",
};

/** The type `--add-type` and Settings → Break add: a very short break that can't be skipped or put off. */
export const SHORT_TYPE: Omit<BreakType, "id"> = {
  name: "Short break",
  workMinutes: 20,
  breakMinutes: 0.5,
  postponeMinutes: 5,
  maxPostpones: 0,
  skip: "never",
  url: "",
};
