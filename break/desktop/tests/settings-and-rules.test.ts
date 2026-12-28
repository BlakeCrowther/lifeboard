import { describe, expect, it } from "vitest";
import {
  DEFAULT_TYPE,
  knownSettings,
  newTypeId,
  parseSettings,
  settingsFromText,
  settingsJson,
  type BreakType,
} from "../src/settings.ts";
import {
  isEscape,
  isSignInPage,
  plainChromeUserAgent,
  shouldGoHome,
  type KeyInput,
} from "../src/rules.ts";

const one = (t: Partial<BreakType> = {}) => ({
  url: "",
  types: [{ ...DEFAULT_TYPE, ...t }],
});

describe("settings file", () => {
  it("no file or broken JSON gives one default type: 5 minutes every 50", () => {
    expect(settingsFromText(null)).toEqual(one());
    expect(settingsFromText("{nope")).toEqual(one());
    expect(settingsFromText("[1,2]")).toEqual(one());
    expect(DEFAULT_TYPE).toMatchObject({ workMinutes: 50, breakMinutes: 5 });
  });
  it("a file from before break types becomes one type, keeping good keys and replacing bad ones", () => {
    const s = settingsFromText(
      JSON.stringify({
        workMinutes: 45,
        breakMinutes: -1,
        maxPostpones: 1.5,
        skipDelaySeconds: 30,
        url: "javascript:alert(1)",
        extra: true,
      }),
    );
    expect(s).toEqual(one({ workMinutes: 45, skip: 30 }));
  });
  it("accepts an https board url", () => {
    expect(
      settingsFromText('{"url":"https://claude.ai/artifact/abc"}').url,
    ).toBe("https://claude.ai/artifact/abc");
  });
  it("reads a list of types, dropping ones with no usable id or a repeated id", () => {
    const s = parseSettings({
      types: [
        { id: "short", name: "Short", breakMinutes: 0.5, skip: "never" },
        { id: "short", name: "Again" },
        { id: "Bad Id" },
        { id: "long", workMinutes: 90, breakMinutes: 15, skip: "sometimes" },
      ],
    });
    expect(s.types.map((t) => [t.id, t.name, t.breakMinutes, t.skip])).toEqual([
      ["short", "Short", 0.5, "never"],
      ["long", "Break", 15, 15],
    ]);
  });
  it("an empty or broken list falls back to the flat keys' one type", () => {
    expect(parseSettings({ types: [], workMinutes: 30 })).toEqual(
      one({ workMinutes: 30 }),
    );
  });
  it("writes types back with no flat keys, and reads the same settings", () => {
    const s = parseSettings({ workMinutes: 40 });
    const text = settingsJson(s);
    expect(JSON.parse(text)).not.toHaveProperty("workMinutes");
    expect(settingsFromText(text)).toEqual(s);
  });
  it("writing back keeps other keys and type entries that didn't parse", () => {
    const before = JSON.stringify({
      workMinutes: 40,
      note: "mine",
      types: [{ id: "break" }, { id: "Look_Away", name: "typo" }],
    });
    const after = JSON.parse(
      settingsJson(settingsFromText(before), before),
    ) as { note?: string; workMinutes?: number; types: unknown[] };
    expect(after.note).toBe("mine");
    expect(after.workMinutes).toBeUndefined();
    expect(after.types).toHaveLength(2);
    expect(after.types[1]).toEqual({ id: "Look_Away", name: "typo" });
  });
  it("gives a new type an unused id from its name", () => {
    const types = [{ ...DEFAULT_TYPE, id: "short-break" }];
    expect(newTypeId("Short break", types)).toBe("short-break-2");
    expect(newTypeId("!!", [])).toBe("break");
  });
});

describe("importing the old macOS defaults", () => {
  it("keeps the known keys with good values and drops the rest", () => {
    expect(
      knownSettings({
        breakMinutes: 10,
        workMinutes: 50,
        url: "https://claude.ai/artifact/abc",
        skipDelaySeconds: -3,
        NSWindowFrame: "x",
      }),
    ).toEqual({
      breakMinutes: 10,
      workMinutes: 50,
      url: "https://claude.ai/artifact/abc",
    });
    expect(knownSettings(null)).toEqual({});
  });
});

describe("escape shortcut", () => {
  const key = (k: Partial<KeyInput>): KeyInput => ({
    type: "keyDown",
    key: "b",
    control: false,
    alt: false,
    meta: false,
    shift: false,
    ...k,
  });
  it("is ctrl+alt+cmd+B on macOS", () => {
    expect(
      isEscape(key({ control: true, alt: true, meta: true }), "darwin"),
    ).toBe(true);
    expect(
      isEscape(
        key({ control: true, alt: true, shift: true, key: "B" }),
        "darwin",
      ),
    ).toBe(false);
  });
  it("is ctrl+alt+shift+B on Linux and Windows", () => {
    for (const p of ["linux", "win32"] as const) {
      expect(
        isEscape(key({ control: true, alt: true, shift: true, key: "B" }), p),
      ).toBe(true);
      expect(isEscape(key({ control: true, alt: true }), p)).toBe(false);
      expect(
        isEscape(
          key({ control: true, alt: true, shift: true, type: "keyUp" }),
          p,
        ),
      ).toBe(false);
    }
  });
});

describe("after sign-in redirect", () => {
  const home = "https://claude.ai/artifact/abc";
  it("goes home from a stray claude.ai page, at most twice", () => {
    expect(shouldGoHome("https://claude.ai/new", home, 0)).toBe(true);
    expect(shouldGoHome("https://claude.ai/new", home, 2)).toBe(false);
  });
  it("leaves sign-in pages, the artifact and other hosts alone", () => {
    expect(shouldGoHome("https://claude.ai/login?x=1", home, 0)).toBe(false);
    expect(shouldGoHome("https://claude.ai/artifact/abc", home, 0)).toBe(false);
    expect(shouldGoHome("https://accounts.google.com/x", home, 0)).toBe(false);
    expect(shouldGoHome("https://claude.ai/new", "", 0)).toBe(false);
  });
  it("never reloads a board that is already home, wherever it is hosted", () => {
    expect(
      shouldGoHome(
        "http://127.0.0.1:8765/index.html#eco",
        "http://127.0.0.1:8765/index.html",
        0,
      ),
    ).toBe(false);
  });
});

it("user agent drops the Electron and app tokens", () => {
  const ua =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) LifeboardBreak/0.1.0 Chrome/140.0.0.0 Electron/45.5.0 Safari/537.36";
  expect(plainChromeUserAgent(ua)).toBe(
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  );
});

describe("sign-in page", () => {
  const board = "https://claude.ai/artifact/abc";
  it("is another host or a login path, never the board or the placeholder", () => {
    expect(isSignInPage("https://accounts.google.com/o/oauth2", board)).toBe(
      true,
    );
    expect(isSignInPage("https://claude.ai/login", board)).toBe(true);
    expect(isSignInPage(board, board)).toBe(false);
    expect(isSignInPage("file:///x/placeholder.html", "")).toBe(false);
  });
});
