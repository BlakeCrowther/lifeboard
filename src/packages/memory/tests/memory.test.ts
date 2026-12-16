import { describe, expect, it } from "vitest";
import {
  buildGraph,
  layoutMap,
  linksInBody,
  neighbourRing,
  type MemoryNote,
} from "../index.ts";

const note = (
  id: string,
  store: string,
  path: string,
  body: string | null,
  links: string[] | null = null,
  title = path.split("/").pop()?.replace(".md", "") ?? id,
): MemoryNote => ({
  id,
  store,
  path,
  title,
  body,
  kind: "memory",
  links,
  updated: null,
  syncedAt: null,
});

describe("linksInBody", () => {
  it("reads wiki links with aliases and headings, and Markdown links to .md files, but not links in code", () => {
    expect(
      linksInBody(
        "See [[work|my job]] and [[areas/home#Pets]]. Also [prefs](../preferences.md) and [site](https://x.dev). `[[not-this]]`",
      ),
    ).toEqual(["work", "areas/home", "../preferences.md"]);
  });
});

describe("buildGraph", () => {
  const notes = [
    note(
      "a",
      "account",
      "/areas/work.md",
      "Links [[home]] and [[Career plan]]",
    ),
    note("b", "account", "/areas/home.md", "Back to [[/areas/work.md]]"),
    note("c", "account", "/topics/career.md", "nothing", null, "Career plan"),
    note(
      "d",
      "project:Board",
      "/home.md",
      "[[home]] here means this store's home",
    ),
    note("e", "account", "/areas/money.md", null, ["/areas/work.md", "ghost"]),
  ];
  const g = buildGraph(notes);

  it("resolves a target in the note's own store first, by path, file name or title", () => {
    expect(g.linksTo.get("a")).toEqual(["b", "c"]);
    expect(g.linksTo.get("b")).toEqual(["a"]);
    expect(g.linksTo.get("d")).toEqual([]);
  });
  it("uses the sync's link list for a title-only note, and keeps targets nothing matches as broken", () => {
    expect(g.linksTo.get("e")).toEqual(["a"]);
    expect(g.broken.get("e")).toEqual(["ghost"]);
  });
  it("derives backlinks and lists each linked pair once", () => {
    expect(g.linkedFrom.get("a")).toEqual(["b", "e"]);
    expect(g.edges.map((e) => e.join("-")).sort()).toEqual([
      "a-b",
      "a-c",
      "a-e",
    ]);
  });
});

describe("layoutMap", () => {
  const notes: MemoryNote[] = [];
  for (const store of ["account", "project:One", "claude-code:repo"])
    for (let i = 0; i < 8; i++)
      notes.push(
        note(
          `${store}-${String(i)}`,
          store,
          `/n${String(i)}.md`,
          `[[n${String((i + 1) % 8)}]]`,
        ),
      );
  const g = buildGraph(notes),
    a = layoutMap(g, 600, 400),
    b = layoutMap(g, 600, 400);

  it("is the same every time and keeps every note inside the frame", () => {
    expect([...a.pos]).toEqual([...b.pos]);
    for (const p of a.pos.values()) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(600);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(400);
    }
  });
  it("keeps each store's notes in their own cluster", () => {
    for (const c of a.clusters) {
      const nearest = (id: string) => {
        const p = a.pos.get(id);
        if (!p) throw new Error(id);
        return [...a.clusters].sort(
          (x, y) =>
            Math.hypot(p.x - x.cx, p.y - x.cy) -
            Math.hypot(p.x - y.cx, p.y - y.cy),
        )[0]?.store;
      };
      for (const n of notes.filter((n) => n.store === c.store))
        expect(nearest(n.id)).toBe(c.store);
    }
  });
  it("puts a note's neighbours on a ring around it", () => {
    const ring = neighbourRing(g, "account-0", 300, 300);
    expect([...ring.pos.keys()].sort()).toEqual([
      "account-0",
      "account-1",
      "account-7",
    ]);
    expect(ring.pos.get("account-0")).toEqual({ x: 150, y: 150 });
  });
});
