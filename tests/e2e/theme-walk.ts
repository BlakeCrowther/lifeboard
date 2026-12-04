/* Theme walk: opens the board on the synthetic fixture once per installed theme and mode at phone width and fails when
   a theme does not show as its file says (paper color), overflows sideways, leaves text unreadable on its card, has no
   progress mark for today, throws, or skips its ring-close celebration (a stamp alone under reduced motion).
   Also drives the theme picker in Settings. Walks run in a small pool of concurrent browser contexts; results merge in
   a fixed order, so output and the contact sheet are the same every run.
   The Ecosystem and Garden are switched off: they are 3D scenes no theme touches, and slow to draw headless.
   Screenshots and a one-page contact sheet land in .artifacts/theme-walk/.
   Run after `pnpm build`: node tests/e2e/theme-walk.ts. Exit 0 pass, 1 fail. */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright";
import {
  INSTALLED_THEMES,
  type InstalledTheme,
} from "../../src/packages/themes/index.ts";
import { contrastRatio } from "../../src/packages/themes/schema.ts";
import { ROOT, failAfter, launchChromium, startServer } from "./browser.ts";
import { board } from "./fixture.ts";

const OUT = path.join(ROOT, ".artifacts", "theme-walk");
const MODES = ["light", "dark"] as const;
type Mode = (typeof MODES)[number];
const POOL = 4;
failAfter("theme-walk", 240);

const hex = (rgb: string): string | null => {
  const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(rgb);
  if (!m || m[4] === "0") return null;
  return (
    "#" +
    [m[1], m[2], m[3]]
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("")
  );
};

async function open(
  browser: Browser,
  base: string,
  theme: InstalledTheme,
  mode: Mode,
  reducedMotion: boolean,
  errors: string[],
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 400, height: 860 },
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
    colorScheme: mode,
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/fonts\.g|net::ERR/.test(m.text()))
      errors.push(`console: ${m.text()}`);
  });
  await page.addInitScript({
    content: `window.MOCK = ${JSON.stringify(board)}; try { localStorage.setItem('lb-theme-id', ${JSON.stringify(theme.id)}); localStorage.setItem('lb-theme', ${JSON.stringify(mode)}); localStorage.setItem('lb-ui', '{"eco":false,"garden":false}'); } catch (e) {}`,
  });
  await page.addInitScript({ path: path.join(ROOT, "dist/fake-db.js") });
  await page.goto(`${base}/index.html`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".wr.now", { timeout: 10000 });
  return page;
}

/** What the page shows, read in the browser: paper color, sideways overflow, text against its nearest painted background. */
const inspect = (
  page: Page,
): Promise<{
  themeId: string;
  paper: string;
  overflow: number;
  texts: { what: string; color: string; ground: string }[];
  hasMark: boolean;
}> =>
  page.evaluate(() => {
    const root = document.documentElement;
    const ground = (el: Element | null): string => {
      for (let e = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        if (c && !/, 0\)$|transparent/.test(c)) return c;
      }
      return getComputedStyle(root).getPropertyValue("--bg");
    };
    const texts = [
      ".task .ttl",
      ".wmsg",
      ".wr.now .wn",
      ".sec-t .lb",
      ".rt-tile b",
    ].flatMap((what) => {
      const el = document.querySelector(what);
      return el
        ? [{ what, color: getComputedStyle(el).color, ground: ground(el) }]
        : [];
    });
    const probe = document.createElement("i");
    probe.style.color = "var(--bg)";
    root.append(probe);
    const paper = getComputedStyle(probe).color;
    probe.remove();
    return {
      themeId: root.dataset["themeId"] ?? "",
      paper,
      overflow: root.scrollWidth - innerWidth,
      texts,
      hasMark: !!document.querySelector(".wr.now .wc svg"),
    };
  });

const URGENT_OPEN = '.rt-body [data-bucket="urgent"] .task:not(.done) .tick';

/** Finishes today's tasks until the ring closes, then reports which celebration pieces are on the ring card. */
async function closeRing(
  page: Page,
): Promise<{ closed: boolean; stamp: boolean; burst: boolean }> {
  if (await page.$('[data-act="ring-tasks"][aria-expanded="false"]'))
    await page.click('[data-act="ring-tasks"]');
  for (let i = 0; i < 10 && !(await page.$(".wr.now.full")); i++) {
    const tick = await page.$(URGENT_OPEN);
    if (!tick) break;
    const open = await page.locator(URGENT_OPEN).count();
    await tick.click();
    await page
      .waitForFunction(
        ([sel, n]) =>
          !!document.querySelector(".wr.now.full") ||
          document.querySelectorAll(sel).length < n,
        [URGENT_OPEN, open] as const,
        { timeout: 5000 },
      )
      .catch(() => undefined);
  }
  /* the ring card redraws a beat after the last task leaves the list */
  const closed = !!(await page
    .waitForSelector(".wr.now.full", { timeout: 2000 })
    .catch(() => null));
  /* the celebration is placed in the render after the close: two painted frames lets a burst that would wrongly play show */
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
  return {
    closed,
    stamp: !!(await page.$(".card.rings .fx-stamp")),
    burst: !!(await page.$(".card.rings .fx-burst")),
  };
}

interface Result {
  failures: string[];
  shot?: { theme: InstalledTheme; mode: Mode; png: Buffer };
}

/** One theme in one mode, in its own context: what the page shows, plus the ring-close celebration in light mode. */
async function walk(
  browser: Browser,
  base: string,
  theme: InstalledTheme,
  mode: Mode,
): Promise<Result> {
  const failures: string[] = [],
    errors: string[] = [],
    at = `${theme.id} ${mode}`,
    page = await open(browser, base, theme, mode, false, errors);
  try {
    const seen = await inspect(page),
      paper = theme.swatch[mode][0] ?? "";
    if (seen.themeId !== theme.id)
      failures.push(`${at}: the page shows theme "${seen.themeId}"`);
    if (hex(seen.paper) !== paper.toLowerCase())
      failures.push(
        `${at}: paper is ${seen.paper}, the theme file says ${paper}`,
      );
    if (seen.overflow > 0)
      failures.push(
        `${at}: the page scrolls sideways by ${String(seen.overflow)}px at 400px wide`,
      );
    for (const t of seen.texts) {
      const fg = hex(t.color),
        bg = hex(t.ground);
      const ratio = fg && bg ? contrastRatio(fg, bg) : null;
      if (ratio != null && ratio < 3)
        failures.push(
          `${at}: ${t.what} is ${ratio.toFixed(2)}:1 on its background (${String(fg)} on ${String(bg)}), needs 3:1`,
        );
    }
    if (!seen.hasMark) failures.push(`${at}: today has no progress mark`);
    const shot = { theme, mode, png: await page.screenshot() };
    if (mode === "light") {
      const party = await closeRing(page);
      if (!party.closed) failures.push(`${at}: could not close today's ring`);
      else if (
        theme.slots.celebration === "stamp" ? !party.stamp : !party.burst
      )
        failures.push(
          `${at}: closing the ring played no ${theme.slots.celebration} celebration`,
        );
    }
    failures.push(...errors.map((e) => `${at}: ${e}`));
    return { failures, shot };
  } finally {
    await page.context().close();
  }
}

/** Reduced motion: closing the ring shows the stamp alone. */
async function walkCalm(
  browser: Browser,
  base: string,
  theme: InstalledTheme,
): Promise<Result> {
  const errors: string[] = [],
    calm = await open(browser, base, theme, "light", true, errors);
  try {
    const party = await closeRing(calm),
      failures: string[] = [];
    if (!party.stamp || party.burst)
      failures.push(
        `${theme.id}: under reduced motion the ring close must show the stamp alone (stamp ${String(party.stamp)}, burst ${String(party.burst)})`,
      );
    return { failures };
  } finally {
    await calm.context().close();
  }
}

/** Settings: every theme's picker fits, picking one applies and persists it, density sets. */
async function walkPicker(browser: Browser, base: string): Promise<Result> {
  const failures: string[] = [],
    errors: string[] = [],
    first = INSTALLED_THEMES[0],
    other = INSTALLED_THEMES[1];
  if (!first || !other) return { failures };
  const page = await open(browser, base, first, "light", false, errors);
  try {
    await page.click("#displayBtn");
    for (const theme of INSTALLED_THEMES) {
      await page.click(`[data-act="set-theme"][data-val="${theme.id}"]`);
      await page.waitForFunction(
        (id) => document.documentElement.dataset["themeId"] === id,
        theme.id,
        { timeout: 5000 },
      );
      const cut = await page.evaluate(() => {
        const menu =
          document.querySelector("#sheet form") ??
          document.querySelector("#sheet");
        const names = [
          ...document.querySelectorAll<HTMLElement>(".th-list button"),
        ]
          .filter((b) => b.scrollWidth > b.clientWidth)
          .map((b) => b.textContent.trim());
        return menu && menu.scrollWidth > menu.clientWidth
          ? [...names, "Settings scrolls sideways"]
          : names;
      });
      if (cut.length)
        failures.push(
          `theme picker in ${theme.id}: cut off: ${cut.join(", ")}`,
        );
    }
    await page.click(`[data-act="set-theme"][data-val="${other.id}"]`);
    await page
      .waitForFunction(
        (id) =>
          document.documentElement.dataset["themeId"] === id &&
          document
            .querySelector('[data-act="set-theme"][aria-pressed="true"]')
            ?.getAttribute("data-val") === id,
        other.id,
        { timeout: 5000 },
      )
      .catch(() => undefined);
    const picked = await page.evaluate(() => [
      document.documentElement.dataset["themeId"],
      localStorage.getItem("lb-theme-id"),
      document
        .querySelector('[data-act="set-theme"][aria-pressed="true"]')
        ?.getAttribute("data-val"),
    ]);
    if (picked.some((v) => v !== other.id))
      failures.push(
        `theme picker: picking ${other.id} left the page on ${picked.join(", ")}`,
      );
    await page.click('[data-act="set-density"][data-val="compact"]');
    await page
      .waitForFunction(
        () => document.documentElement.dataset["density"] === "compact",
        null,
        { timeout: 2000 },
      )
      .catch(() => undefined);
    if (
      (await page.evaluate(
        () => document.documentElement.dataset["density"],
      )) !== "compact"
    )
      failures.push("density: picking Compact did not set it");
    failures.push(...errors.map((e) => `theme picker: ${e}`));
    return { failures };
  } finally {
    await page.context().close();
  }
}

/** Runs the jobs on a pool of workers; results come back in job order whatever order they finish in. */
async function pool(jobs: (() => Promise<Result>)[]): Promise<Result[]> {
  const results: Result[] = new Array<Result>(jobs.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let i = next++; i < jobs.length; i = next++)
      results[i] = await (jobs[i] as () => Promise<Result>)();
  };
  await Promise.all(
    Array.from({ length: Math.min(POOL, jobs.length) }, worker),
  );
  return results;
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const { base, close } = await startServer();
  const browser = await launchChromium();
  let results: Result[];
  try {
    const jobs = [
      ...INSTALLED_THEMES.flatMap((theme) => [
        ...MODES.map((mode) => () => walk(browser, base, theme, mode)),
        () => walkCalm(browser, base, theme),
      ]),
      () => walkPicker(browser, base),
    ];
    results = await pool(jobs);
  } finally {
    await browser.close();
    close();
  }
  const failures = results.flatMap((r) => r.failures),
    shots = results.flatMap((r) => (r.shot ? [r.shot] : []));
  for (const s of shots)
    writeFileSync(path.join(OUT, `${s.theme.id}-${s.mode}.png`), s.png);
  const cells = shots
    .map(
      (s) =>
        `<figure><img alt="${s.theme.name}, ${s.mode}" src="data:image/png;base64,${s.png.toString("base64")}"><figcaption>${s.theme.name} · ${s.mode}</figcaption></figure>`,
    )
    .join("");
  writeFileSync(
    path.join(OUT, "index.html"),
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Theme walk</title><style>body{margin:0;padding:16px;font:14px system-ui;background:#1c1c1c;color:#eee}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}figure{margin:0}img{width:100%;display:block;border-radius:8px}figcaption{padding:6px 2px}</style><h1>Theme walk: every installed theme, light and dark, on the synthetic fixture</h1><main>${cells}</main>`,
  );
  if (failures.length) {
    console.error(`theme-walk: FAIL\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log(
    `theme-walk: PASS (${String(INSTALLED_THEMES.length)} themes x ${String(MODES.length)} modes; contact sheet .artifacts/theme-walk/index.html)`,
  );
}

main().catch((e: unknown) => {
  console.error("theme-walk: FAIL", e);
  process.exit(1);
});
