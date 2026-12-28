/* Lifeboard Break settings: a plain JSON file (settings.json in the app's data folder, see break-setup).
   It holds a list of break types, each with its own countdown, plus the page shown during a break. A file from before
   break types (flat workMinutes, breakMinutes, ...) reads as one type built from those keys. A missing file, a missing
   key or a bad value falls back to the default for that key, never to a crash. */
import { z } from "zod";
import type { Command, TypeKey } from "./control.ts";
import {
  DEFAULT_TYPE,
  SHORT_TYPE,
  TYPE_ID,
  type BreakType,
} from "./break-type.ts";

export { DEFAULT_TYPE, SHORT_TYPE, type BreakType };

const minutes = (fallback: number) => z.number().positive().catch(fallback);
const pageUrl = z
  .union([z.literal(""), z.url({ protocol: /^https?$/ })])
  .catch("");

const typeSchema: z.ZodType<BreakType> = z.object({
  id: z.string().regex(TYPE_ID),
  name: z.string().trim().min(1).max(40).catch(DEFAULT_TYPE.name),
  workMinutes: minutes(DEFAULT_TYPE.workMinutes),
  breakMinutes: minutes(DEFAULT_TYPE.breakMinutes),
  postponeMinutes: minutes(DEFAULT_TYPE.postponeMinutes),
  maxPostpones: z.number().int().min(0).catch(DEFAULT_TYPE.maxPostpones),
  skip: z
    .union([z.literal("never"), z.number().min(0)])
    .catch(DEFAULT_TYPE.skip),
  url: pageUrl,
});

export interface BreakSettings {
  /** never empty; the first is the default (the tray's and the board's Break now) */
  types: BreakType[];
  /** page shown during a break whose type has no url of its own; empty = the bundled placeholder */
  url: string;
}

/** The flat keys of a settings file from before break types; they still say what its one type is. */
export const FLAT_KEYS = [
  "workMinutes",
  "breakMinutes",
  "postponeMinutes",
  "maxPostpones",
  "skipDelaySeconds",
  "url",
] as const;

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  raw !== null && typeof raw === "object" && !Array.isArray(raw);

/** One type from a file without `types`: its flat keys, each falling back to the default. */
function flatType(raw: Record<string, unknown>): BreakType {
  return parseType({
    ...DEFAULT_TYPE,
    ...raw,
    id: DEFAULT_TYPE.id,
    name: DEFAULT_TYPE.name,
    skip: raw["skipDelaySeconds"] ?? DEFAULT_TYPE.skip,
    url: "",
  });
}

/** A type; throws when it has no usable id (every other key falls back to its default). */
export function parseType(raw: unknown): BreakType {
  return typeSchema.parse({ ...DEFAULT_TYPE, ...(isRecord(raw) ? raw : {}) });
}

export function parseSettings(raw: unknown): BreakSettings {
  const input = isRecord(raw) ? raw : {};
  const types: BreakType[] = [];
  if (Array.isArray(input["types"]))
    for (const t of input["types"]) {
      const parsed = typeSchema.safeParse({
        ...DEFAULT_TYPE,
        ...(isRecord(t) ? t : {}),
      });
      if (parsed.success && !types.some((x) => x.id === parsed.data.id))
        types.push(parsed.data);
    }
  return {
    types: types.length ? types : [flatType(input)],
    url: pageUrl.parse(input["url"] ?? ""),
  };
}

/** What a settings file says once written back over `before` (its text, or null): the url and the types, with no
    flat keys. Any other key stays, and so does a type entry that didn't parse, so a hand edit with a typo is never
    lost. */
export function settingsJson(
  s: BreakSettings,
  before: string | null = null,
): string {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = before === null ? {} : JSON.parse(before);
    if (isRecord(parsed)) raw = parsed;
  } catch {
    /* unreadable: written fresh */
  }
  const unparsed = Array.isArray(raw["types"])
    ? (raw["types"] as unknown[]).filter(
        (t) =>
          !typeSchema.safeParse({ ...DEFAULT_TYPE, ...(isRecord(t) ? t : {}) })
            .success,
      )
    : [];
  const rest = Object.fromEntries(
    Object.entries(raw).filter(
      ([k]) => k !== "types" && !(FLAT_KEYS as readonly string[]).includes(k),
    ),
  );
  return `${JSON.stringify({ ...rest, url: s.url, types: [...s.types, ...unparsed] }, null, 2)}\n`;
}

/** A new type id, unused in `types`, from its name. */
export function newTypeId(name: string, types: readonly BreakType[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "break";
  let id = base;
  for (let n = 2; types.some((t) => t.id === id); n++)
    id = `${base}-${String(n)}`;
  return id;
}

/** The known flat keys of an older settings store (the macOS Swift app's `defaults` domain, as JSON), keeping only
    values that parse; used once, when switching to settings.json. */
export function knownSettings(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) return {};
  const t = flatType(raw);
  const parsed: Record<string, unknown> = {
    ...t,
    skipDelaySeconds: t.skip,
    url: pageUrl.parse(raw["url"] ?? ""),
  };
  const out: Record<string, unknown> = {};
  for (const key of FLAT_KEYS)
    if (key in raw && raw[key] === parsed[key]) out[key] = parsed[key];
  return out;
}

/** File text → settings; unreadable JSON is the same as no file. */
export function settingsFromText(text: string | null): BreakSettings {
  if (text === null) return parseSettings({});
  try {
    return parseSettings(JSON.parse(text));
  } catch {
    return parseSettings({});
  }
}

/** The settings after a `set`, `type`, `add-type` or `remove-type` command, or null when Break refuses it: a bad
    value, an unknown type, or removing the last type. */
export function settingsAfter(
  settings: BreakSettings,
  command: Command,
): BreakSettings | null {
  const { types } = settings;
  if (command.kind === "add-type")
    return {
      ...settings,
      types: [
        ...types,
        { ...SHORT_TYPE, id: newTypeId(SHORT_TYPE.name, types) },
      ],
    };
  if (command.kind === "remove-type") {
    const rest = types.filter((t) => t.id !== command.id);
    return rest.length && rest.length < types.length
      ? { ...settings, types: rest }
      : null;
  }
  if (command.kind === "set") {
    if (command.key === "url") {
      const url = command.value.trim();
      return parseSettings({ url }).url === url ? { ...settings, url } : null;
    }
    const first = types[0];
    if (!first) return null;
    const key = command.key === "skipDelaySeconds" ? "skip" : command.key;
    return withType(settings, first.id, key, command.value);
  }
  if (command.kind === "type")
    return withType(settings, command.id, command.key, command.value);
  return null;
}

/** One key of one type changed, kept only when it parses to the value asked for. */
function withType(
  settings: BreakSettings,
  id: string,
  key: TypeKey,
  text: string,
): BreakSettings | null {
  const type = settings.types.find((t) => t.id === id);
  if (!type) return null;
  const value =
    key === "name" || key === "url"
      ? text.trim()
      : key === "skip" && text === "never"
        ? "never"
        : text.trim() === ""
          ? NaN
          : Number(text);
  const changed = parseType({ ...type, [key]: value });
  if (changed[key] !== value) return null;
  return {
    ...settings,
    types: settings.types.map((t) => (t.id === id ? changed : t)),
  };
}
