/* What the board's desktop app can ask of Lifeboard Break, and what Break tells it back (break-setup skill, "From the
   board"). Commands arrive as arguments to a second launch of Break, which hands them to the running app and quits
   (`--now[=<type>]`, `--pause=60`, `--resume`, `--login=on|off`, `--set=url=<page>`, `--type=<id>.<key>=<value>`,
   `--add-type`, `--remove-type=<id>`). Break writes status.json in its data folder every
   STATUS_EVERY_MS and on every change; a file older than STATUS_STALE_MS means Break is not running. */
import {
  DEFAULT_TYPE,
  TYPE_ID,
  TYPE_ID_PART,
  type BreakType,
} from "./break-type.ts";
import type { BreakSettings } from "./settings.ts";
import type { Status } from "./timer.ts";

/** Break's data folder name (under the OS's app-data folder), its status file and its macOS LaunchAgent label. */
export const APP_NAME = "LifeboardBreak";
export const LABEL = "com.lifeboard.break";
export const STATUS_FILE = "status.json";
export const STATUS_EVERY_MS = 30_000;
export const STATUS_STALE_MS = 90_000;

export type Command =
  /** `type`: the break type to start; none = the first */
  | { kind: "now"; type?: string }
  | { kind: "pause"; minutes: number }
  | { kind: "resume" }
  | { kind: "login"; on: boolean }
  | { kind: "set"; key: SettingKey; value: string }
  | { kind: "type"; id: string; key: TypeKey; value: string }
  | { kind: "add-type" }
  | { kind: "remove-type"; id: string };

/** The flat settings the board can change (`--set=key=value`): `url` is the page shown during a break, and the rest,
    from boards made before break types, change the first type. Break checks the value before it saves it. */
export const SETTING_KEYS = [
  "workMinutes",
  "breakMinutes",
  "postponeMinutes",
  "maxPostpones",
  "skipDelaySeconds",
  "url",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** What `--type=<id>.<key>=<value>` can change on one break type. `skip` takes seconds or `never`. */
export const TYPE_KEYS = [
  "name",
  "workMinutes",
  "breakMinutes",
  "postponeMinutes",
  "maxPostpones",
  "skip",
  "url",
] as const satisfies readonly (keyof BreakType)[];
export type TypeKey = (typeof TYPE_KEYS)[number];

/** The first command in a launch's arguments, or null. Pause minutes are capped at a day. */
export function commandOf(argv: readonly string[]): Command | null {
  for (const arg of argv) {
    if (arg === "--now") return { kind: "now" };
    const now = new RegExp(`^--now=(${TYPE_ID_PART})$`).exec(arg);
    if (now?.[1]) return { kind: "now", type: now[1] };
    if (arg === "--resume") return { kind: "resume" };
    if (arg === "--add-type") return { kind: "add-type" };
    const remove = /^--remove-type=(.+)$/.exec(arg);
    if (remove?.[1] && TYPE_ID.test(remove[1]))
      return { kind: "remove-type", id: remove[1] };
    const pause = /^--pause=(\d{1,4})$/.exec(arg);
    if (pause) {
      const minutes = Number(pause[1]);
      if (minutes > 0)
        return { kind: "pause", minutes: Math.min(minutes, 1440) };
    }
    const login = /^--login=(on|off)$/.exec(arg);
    if (login) return { kind: "login", on: login[1] === "on" };
    const set = /^--set=([A-Za-z]+)=(.*)$/s.exec(arg);
    const key = SETTING_KEYS.find((k) => k === set?.[1]);
    if (set && key) return { kind: "set", key, value: set[2] ?? "" };
    const type = new RegExp(
      `^--type=(${TYPE_ID_PART})\\.([A-Za-z]+)=(.*)$`,
      "s",
    ).exec(arg);
    const typeKey = TYPE_KEYS.find((k) => k === type?.[2]);
    if (type?.[1] && typeKey)
      return { kind: "type", id: type[1], key: typeKey, value: type[3] ?? "" };
  }
  return null;
}

/** status.json. A stopped Break is `paused` with a null `pausedUntil`. `launch` is the program and script that start
    Break, so the board can send it commands; `login` is whether Break starts at login (null: no login entry, run
    break-setup). `types` are the break types; the flat lengths repeat the first type's, for boards made before them.
    `type` is the type on a break now, or while working the one due next. */
export interface StatusDoc {
  v: 1;
  state: Status["kind"] | "off";
  minutesLeft: number | null;
  pausedUntil: number | null;
  workMinutes: number;
  breakMinutes: number;
  postponeMinutes: number;
  maxPostpones: number;
  skipDelaySeconds: number;
  /** the page shown during a break; empty = the bundled placeholder */
  url: string;
  types: BreakType[];
  type: string | null;
  login: boolean | null;
  launch: [string, string];
  at: number;
}

export function statusDoc(
  status: Status | "off",
  pausedUntil: number | null,
  settings: BreakSettings,
  login: boolean | null,
  launch: [string, string],
  at: number,
): StatusDoc {
  const first = settings.types[0] ?? DEFAULT_TYPE;
  return {
    v: 1,
    state: status === "off" ? "off" : status.kind,
    minutesLeft:
      status !== "off" && status.kind === "work" ? status.minutesLeft : null,
    pausedUntil:
      status !== "off" &&
      status.kind === "paused" &&
      Number.isFinite(pausedUntil)
        ? pausedUntil
        : null,
    workMinutes: first.workMinutes,
    breakMinutes: first.breakMinutes,
    postponeMinutes: first.postponeMinutes,
    maxPostpones: first.maxPostpones,
    // a break that is never skipped reads to an older board as Skip that never unlocks within the break
    skipDelaySeconds:
      first.skip === "never" ? first.breakMinutes * 60 : first.skip,
    url: settings.url,
    types: settings.types,
    type:
      status === "off"
        ? null
        : status.kind === "work"
          ? status.next.id
          : status.kind === "break"
            ? status.type.id
            : null,
    login,
    launch,
    at,
  };
}
