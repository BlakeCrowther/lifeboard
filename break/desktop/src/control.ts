/* What the board's desktop app can ask of Lifeboard Break, and what Break tells it back (break-setup skill, "From the
   board"). Commands arrive as arguments to a second launch of Break, which hands them to the running app and quits
   (`--now`, `--pause=60`, `--resume`, `--login=on|off`). Break writes status.json in its data folder every
   STATUS_EVERY_MS and on every change; a file older than STATUS_STALE_MS means Break is not running. */
import type { Status } from "./timer.ts";

/** Break's data folder name (under the OS's app-data folder), its status file and its macOS LaunchAgent label. */
export const APP_NAME = "LifeboardBreak";
export const LABEL = "com.lifeboard.break";
export const STATUS_FILE = "status.json";
export const STATUS_EVERY_MS = 30_000;
export const STATUS_STALE_MS = 90_000;

export type Command =
  | { kind: "now" }
  | { kind: "pause"; minutes: number }
  | { kind: "resume" }
  | { kind: "login"; on: boolean }
  | { kind: "set"; key: SettingKey; value: string };

/** The settings the board can change (`--set=key=value`); Break checks the value before it saves it. */
export const SETTING_KEYS = [
  "workMinutes",
  "breakMinutes",
  "postponeMinutes",
  "maxPostpones",
  "skipDelaySeconds",
  "url",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** The first command in a launch's arguments, or null. Pause minutes are capped at a day. */
export function commandOf(argv: readonly string[]): Command | null {
  for (const arg of argv) {
    if (arg === "--now") return { kind: "now" };
    if (arg === "--resume") return { kind: "resume" };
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
  }
  return null;
}

/** status.json. A stopped Break is `paused` with a null `pausedUntil`. `launch` is the program and script that start Break, so the board can send it commands;
    `login` is whether Break starts at login (null: no login entry, run break-setup). */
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
  login: boolean | null;
  launch: [string, string];
  at: number;
}

export function statusDoc(
  status: Status | "off",
  pausedUntil: number | null,
  lengths: Pick<StatusDoc, SettingKey>,
  login: boolean | null,
  launch: [string, string],
  at: number,
): StatusDoc {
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
    ...lengths,
    login,
    launch,
    at,
  };
}
