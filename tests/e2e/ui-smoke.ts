/* UI smoke check: serves the repo, opens index.html in headless Chromium with dist/fake-db.js + a synthetic
   fixture standing in for the artifact db, clicks every tab, runs one db-writing action per tab, and fails on any page error,
   console error or failed local request. Then checks owner data stays in the board: the greeting
   uses checks/profile.name, an existing board gets no starter tasks, and an empty board gets them. Then the resident card.
   Then board time and frozen days on a device in another zone; last, the hard mode switch on a page left idle, and prefs
   changed from a stale copy.
   Run after `pnpm build`: node tests/e2e/ui-smoke.ts. Exit 0 pass, 1 fail. */
import path from "node:path";
import type { Browser, BrowserContext, Page } from "playwright";
import type { FakeDb } from "../../src/packages/db/fake.ts";
import { ROOT, failAfter, launchChromium, startServer } from "./browser.ts";
import { board } from "./fixture.ts";

type Doc = Record<string, unknown>;

/* fail loudly instead of hanging verify: a run takes ~35s here and near 120s on a slow CI runner */
failAfter("ui-smoke", 240);

/* CI runs the scenarios as parallel shards: UI_SMOKE_SHARD is a comma list of a1-a4, b, c, d (see .github/workflows/verify.yml);
   unset runs all of them */
const shards = (process.env["UI_SMOKE_SHARD"] ?? "").split(",").filter(Boolean);
const runs = (name: string): boolean =>
  !shards.length ||
  shards.includes(name) ||
  (name === "a" && shards.some((s) => /^a\d$/.test(s)));

const message = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

async function main(): Promise<void> {
  const { base, close } = await startServer();
  const browser = await launchChromium();
  const errors: string[] = [];
  /* Reduced motion: the garden draws once instead of every frame. CI has no GPU, so each frame of the 3D garden takes about
     a second of software rendering, back to back while the garden is in view, and a check that waits on the page can time
     out behind them ("break into steps by hand" did). These checks are about the board's UI, not the garden's motion;
     garden-flicker.ts and theme-walk.ts keep motion on. */
  const calm = (page: Page): Promise<void> =>
    page.emulateMedia({ reducedMotion: "reduce" });
  /** a new page on the board with `mock` as its db (window.MOCK + the fake db); its page errors are reported under
      `label`, unless `label` is null (a check that throws on purpose) */
  const openBoard = async (
    target: Browser | BrowserContext,
    label: string | null,
    mock: unknown,
  ): Promise<Page> => {
    const opened = await target.newPage();
    await calm(opened);
    if (label !== null)
      opened.on("pageerror", (e) =>
        errors.push(`${label} pageerror: ${e.message}`),
      );
    await opened.addInitScript({
      content: `window.MOCK = ${JSON.stringify(mock)};`,
    });
    await opened.addInitScript({ path: path.join(ROOT, "dist/fake-db.js") });
    await opened.goto(`${base}/index.html`, { waitUntil: "domcontentloaded" });
    return opened;
  };
  try {
    if (runs("a")) {
      const page = await browser.newPage();
      await calm(page);
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(`console: ${m.text()}`);
      });
      page.on("response", (r) => {
        if (r.url().startsWith(base) && r.status() >= 400)
          errors.push(`${String(r.status())} ${r.url().slice(base.length)}`);
      });
      await page.addInitScript({
        content: `window.MOCK = ${JSON.stringify(board)};`,
      });
      await page.addInitScript({ path: path.join(ROOT, "dist/fake-db.js") });

      await page.goto(`${base}/index.html`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#tabs button, #tabs [data-act]", {
        timeout: 10000,
      });
      if (!(await page.locator("#main > *").count()))
        errors.push("#main rendered nothing");
      await page
        .waitForFunction(
          () => /Sam/.test(document.querySelector(".greet")?.textContent ?? ""),
          null,
          { timeout: 5000 },
        )
        .catch(() => undefined);
      const greet = await page
        .locator(".greet")
        .first()
        .innerText()
        .catch(() => "");
      if (!/, Sam\.$/.test(greet.trim()))
        errors.push(`greeting should use checks/profile.name, got "${greet}"`);

      const tabs = page.locator("#tabs button, #tabs [data-act]");
      const n = await tabs.count();
      for (let i = 0; i < n; i++) {
        const label =
          (await tabs.nth(i).innerText()).trim() || `tab ${String(i)}`;
        await tabs.nth(i).click();
        await page.waitForTimeout(150);
        if (!(await page.locator("#main > *").count()))
          errors.push(`tab "${label}" rendered nothing`);
      }
      console.log(`ui-smoke: ${String(n)} tabs clicked`);

      /* one action per tab, each checked in the fake db: proves the view's click handlers still reach the store.
       Dispatched, not pointer clicks: the sticky header shifts on scroll, so Playwright's actionability wait can spin. */
      const click = async (sel: string): Promise<void> => {
        await page
          .locator(sel)
          .first()
          .dispatchEvent("click", undefined, { timeout: 5000 })
          .catch((e: unknown) => {
            throw new Error(`${sel}: ${message(e).split("\n")[0] ?? ""}`);
          });
        await page.waitForTimeout(600);
      };
      /* docs of one collection in the page's fake db */
      const docs = (collection: string): Promise<Doc[]> =>
        page.evaluate(
          (c) => Object.values(window.MOCK?.[c] ?? {}) as Doc[],
          collection,
        );
      if (runs("a1")) {
        const tabActions: [
          string,
          () => Promise<void>,
          () => Promise<boolean>,
        ][] = [
          [
            "today: complete a task",
            async () => {
              await click('[data-act="tab"][data-val="today"]');
              await click('[data-act="toggle"][aria-pressed="false"]');
            },
            async () =>
              (await docs("tasks")).filter((t) => t["status"] === "done")
                .length > 1,
          ],
          [
            "plan: quick-add a task",
            async () => {
              await click('[data-act="tab"][data-val="plan"]');
              await click("#fab");
              await page.fill("#sheet [name=quick]", "buy stamps tomorrow");
              await click("#sheetSubmit");
            },
            async () =>
              (await docs("tasks")).some(
                (t) => t["title"] === "Buy stamps" && !!t["due_date"],
              ),
          ],
          [
            "lists: add a grocery",
            async () => {
              await click('[data-act="tab"][data-val="lists"]');
              await page.fill("#qaG", "limes");
              await page.press("#qaG", "Enter");
              await page.waitForTimeout(250);
            },
            async () =>
              (await docs("groceries")).some(
                (g) => g["name"] === "Limes" || g["name"] === "limes",
              ),
          ],
          [
            "life: tick a checklist step",
            async () => {
              await click('[data-act="tab"][data-val="life"]');
              await click('[data-act="check"]');
            },
            async () => (await docs("checks")).length > 1,
          ],
          [
            "grow: finish a goal",
            async () => {
              await click('[data-act="tab"][data-val="grow"]');
              await click('[data-act="grow"][data-val="goals"]');
              await click('[data-act="goal-done"]');
            },
            async () =>
              (await docs("goals")).some((g) => g["status"] === "completed"),
          ],
          [
            "grow: keep a memory cleanup idea",
            async () => {
              await click('[data-act="tab"][data-val="grow"]');
              await click('[data-act="grow"][data-val="memory"]');
              await click('[data-act="mem-view"][data-val="review"]');
              await click('[data-act="mem-keep"]');
            },
            async () =>
              (await docs("memory_suggestions")).some(
                (s) => s["status"] === "kept",
              ),
          ],
          [
            "settings: set the commit lock",
            async () => {
              await click("#displayBtn");
              await click('#sheet [data-act="set-page"][data-val="game"]');
              await click(
                '#sheet [data-act="set-commit-lock"][data-val="180"]',
              );
              await click('#sheet [data-act="sheet-close"]');
            },
            async () =>
              (await docs("checks")).some(
                (c) =>
                  (c["value"] as { commitLock?: unknown } | undefined)
                    ?.commitLock === 180,
              ),
          ],
        ];
        for (const [name, act, landed] of tabActions) {
          try {
            await act();
            /* writes land after the row's exit animation; poll instead of guessing a delay */
            let ok = false;
            for (let t = 0; t < 25 && !ok; t++) {
              ok = await landed();
              if (!ok) await page.waitForTimeout(200);
            }
            if (!ok) errors.push(`${name}: no db write`);
          } catch (e) {
            errors.push(`${name}: ${message(e)}`);
          }
        }
        console.log(`ui-smoke: ${String(tabActions.length)} tab actions run`);
      }
      if (runs("a2")) {
        /* Break into steps with no Claude in the page: empty steps to write by hand; a step left blank isn't added */
        try {
          await click('[data-act="tab"][data-val="today"]');
          const parentId = await page
            .locator("#main li.task:not(.done)")
            .last()
            .getAttribute("data-id");
          await click(
            `#main li.task[data-id="${parentId ?? ""}"] [data-act="expand"]`,
          );
          await click(`#main [data-act="split"][data-id="${parentId ?? ""}"]`);
          await page.waitForSelector('#sheet [name="step-title-2"]', {
            timeout: 5000,
          });
          await page.fill('#sheet [name="step-title-0"]', "Find the form");
          await page.fill('#sheet [name="step-title-1"]', "Post it");
          await click("#sheetSubmit");
          let steps: Doc[] = [];
          for (let t = 0; t < 25 && steps.length < 2; t++) {
            steps = (await docs("tasks")).filter(
              (d) => d["parent_id"] === parentId,
            );
            if (steps.length < 2) await page.waitForTimeout(200);
          }
          if (steps.length !== 2)
            errors.push(
              `break into steps by hand: expected 2 steps under ${String(parentId)}, got ${String(steps.length)}`,
            );
          else console.log("ui-smoke: a task broken into 2 steps by hand");
        } catch (e) {
          errors.push(`break into steps by hand: ${message(e)}`);
        }

        /* Break into steps with Claude in the page: the steps become tasks under the task, which loses its do date */
        try {
          await page.evaluate(() => {
            const claude = window.claude as unknown as {
              use: (c: string) => Promise<unknown>;
            };
            const use = claude.use.bind(claude);
            claude.use = (c: string) =>
              c === "sample"
                ? Promise.resolve({
                    json: () =>
                      Promise.resolve({
                        steps: [
                          { title: "Open the file", minutes: 10 },
                          { title: "Draft the middle", minutes: 25 },
                          { title: "Send it", minutes: 10 },
                        ],
                      }),
                  })
                : use(c);
          });
          await click('[data-act="tab"][data-val="today"]');
          const parentId = await page
            .locator("#main li.task:not(.done)")
            .first()
            .getAttribute("data-id");
          await click(
            `#main li.task[data-id="${parentId ?? ""}"] [data-act="expand"]`,
          );
          await click(`#main [data-act="split"][data-id="${parentId ?? ""}"]`);
          await page.waitForSelector('#sheet [name="step-title-2"]', {
            timeout: 5000,
          });
          await page.fill(
            '#sheet [name="step-title-1"]',
            "Draft the middle part",
          );
          await click("#sheetSubmit");
          let steps: Doc[] = [];
          for (let t = 0; t < 25 && steps.length < 3; t++) {
            steps = (await docs("tasks")).filter(
              (d) => d["parent_id"] === parentId,
            );
            if (steps.length < 3) await page.waitForTimeout(200);
          }
          const parent =
            (await page.evaluate(
              (id) => window.MOCK?.["tasks"]?.[id ?? ""] as Doc | undefined,
              parentId,
            )) ?? {};
          if (
            steps.length !== 3 ||
            !steps.some((d) => d["title"] === "Draft the middle part") ||
            parent["due_date"]
          )
            errors.push(
              `break into steps: expected 3 steps (one edited) under ${String(parentId)} and no do date on it, got ${String(steps.length)} steps, due ${String(parent["due_date"])}`,
            );
          else console.log("ui-smoke: a task broken into 3 steps, one edited");
        } catch (e) {
          errors.push(`break into steps: ${message(e)}`);
        }
      }
      if (runs("a3")) {
        /* Settings keeps one height on every page, on a phone and on a desktop, so its menu never moves */
        try {
          const before = errors.length;
          const restore = page.viewportSize();
          for (const [size, pick] of [
            [{ width: 400, height: 844 }, true],
            [{ width: 1280, height: 800 }, false],
          ] as const) {
            await page.setViewportSize(size);
            await click("#displayBtn");
            const heights: number[] = [];
            for (const id of ["display", "you", "elsewhere"]) {
              if (pick) await page.selectOption("#setPick", id);
              else
                await click(`#sheet [data-act="set-page"][data-val="${id}"]`);
              await page.waitForTimeout(250);
              heights.push(
                await page.evaluate(
                  () => document.getElementById("sheet")?.offsetHeight ?? 0,
                ),
              );
            }
            await click('#sheet [data-act="sheet-close"]');
            if (new Set(heights).size !== 1)
              errors.push(
                `settings: the sheet changes height between pages at ${String(size.width)}px (${heights.join(", ")})`,
              );
          }
          if (restore) await page.setViewportSize(restore);
          if (errors.length === before)
            console.log("ui-smoke: settings keeps one height on every page");
        } catch (e) {
          errors.push(`settings height: ${message(e)}`);
        }

        /* desktop Today scrolls as one page: the ring card is not pinned and its sections don't scroll inside it, so the
           wheel over the tasks moves the page as it does over the right side */
        try {
          const restore = page.viewportSize();
          await page.setViewportSize({ width: 1280, height: 800 });
          await click('[data-act="tab"][data-val="today"]');
          const inner = await page.evaluate(() => {
            scrollTo(0, 0);
            const card = document.querySelector<HTMLElement>("#main .tcard"),
              board = card?.querySelector<HTMLElement>(".tboard");
            if (!card || !board) return "no ring card";
            const c = getComputedStyle(card),
              b = getComputedStyle(board);
            return c.position === "sticky" ||
              b.overflowY === "auto" ||
              b.overflowY === "scroll"
              ? `card ${c.position}, board overflow-y ${b.overflowY}`
              : "";
          });
          const box = await page.locator("#main .tcard").boundingBox();
          if (box) await page.mouse.move(box.x + box.width / 2, 500);
          await page.mouse.wheel(0, 400);
          /* the wheel scrolls smoothly: wait for it to land, up to 2s */
          await page
            .waitForFunction(() => scrollY >= 100, null, { timeout: 2000 })
            .catch(() => undefined);
          const moved = await page.evaluate(() => {
            const y = scrollY;
            scrollTo(0, 0);
            return y;
          });
          if (restore) await page.setViewportSize(restore);
          if (inner || moved < 100)
            errors.push(
              `desktop Today: expected one page scroll, got ${inner || `the page moved ${String(moved)}px for a 400px wheel over the tasks (page ${String(await page.evaluate(() => document.documentElement.scrollHeight))}px tall)`}`,
            );
          else console.log("ui-smoke: desktop Today scrolls as one page");
        } catch (e) {
          errors.push(`desktop Today scroll: ${message(e)}`);
        }

        /* New task: a chip's × gives its words back to the title; Fill in proposes fields and steps, edited before Add */
        try {
          await click('[data-act="tab"][data-val="plan"]');
          await click("#fab");
          await page.fill("#sheet [name=quick]", "friday drinks with sam");
          await click('#sheet [data-act="q-keep"]');
          await click("#sheetSubmit");
          await page.waitForTimeout(300);
          if (
            !(await docs("tasks")).some(
              (t) => t["title"] === "Friday drinks with sam",
            )
          )
            errors.push("quick add: a kept word did not stay in the title");
          else console.log("ui-smoke: a chip's × kept its word in the title");

          await page.evaluate(() => {
            const claude = window.claude as unknown as {
              use: (c: string) => Promise<unknown>;
            };
            const use = claude.use.bind(claude);
            claude.use = (c: string) =>
              c === "sample"
                ? Promise.resolve({
                    json: () =>
                      Promise.resolve({
                        title: "Plan the lake trip",
                        group: "Social",
                        due: "",
                        deadline: "",
                        notes: "Ask who can drive",
                        steps: [
                          { title: "Pick two weekends", minutes: 10 },
                          { title: "Book the cabin", minutes: 20 },
                          { title: "Send the plan", minutes: 10 },
                        ],
                      }),
                  })
                : use(c);
          });
          await click("#fab");
          await page.fill("#sheet [name=quick]", "plan a trip to the lake");
          await click('#sheet [data-act="q-fill"]');
          await page.waitForSelector('#sheet [name="step-title-2"]', {
            timeout: 5000,
          });
          await page.fill("#sheet [name=title]", "Plan the lake trip in June");
          await click('#sheet [data-act="split-drop"][data-val="2"]');
          await click("#sheetSubmit");
          let parent: Doc | undefined;
          let steps: Doc[] = [];
          for (let t = 0; t < 25 && steps.length < 2; t++) {
            const all: Doc[] = await page.evaluate(() =>
              Object.entries(window.MOCK?.["tasks"] ?? {}).map(([id, d]) => ({
                ...(d as Doc),
                id,
              })),
            );
            parent = all.find(
              (d) => d["title"] === "Plan the lake trip in June",
            );
            steps = all.filter(
              (d) => parent && d["parent_id"] === parent["id"],
            );
            if (steps.length < 2) await page.waitForTimeout(200);
          }
          if (
            !parent ||
            parent["due_date"] ||
            parent["category"] !== "Social" ||
            steps.length !== 2
          )
            errors.push(
              `fill in: expected "Plan the lake trip in June" (Social, no do date) with 2 steps, got ${parent ? `${String(parent["category"])}, due ${String(parent["due_date"])}, ${String(steps.length)} steps` : "no task"}`,
            );
          else
            console.log("ui-smoke: Fill in added a task with 2 steps, edited");
        } catch (e) {
          errors.push(`new task sheet: ${message(e)}`);
        }

        /* the board sits in the ring card: a section's title opens or folds it, and a task dropped on a title lands in that
       section, open or folded */
        try {
          const restore = page.viewportSize();
          await page.setViewportSize({ width: 400, height: 844 });
          await click('[data-act="tab"][data-val="today"]');
          /* on a phone the Ecosystem sits right under the card, in view during the drag: software WebGL here draws it at a
         few frames a second, which slows every pointer move by seconds. Out of the page, the scene pauses. */
          await page.evaluate(() => {
            const style = document.createElement("style");
            style.id = "no-scene";
            style.textContent = ".today .les-wrap{display:none!important}";
            document.head.append(style);
          });
          await page.waitForTimeout(600);
          const id = await page.$eval(
            "#bc-now .task:has([data-drag])",
            (t) => (t as HTMLElement).dataset["id"] ?? "",
          );
          const inColumn = (key: string): Promise<boolean> =>
            page.$eval(
              `#bc-${key}`,
              (c, task) => !!c.querySelector(`.task[data-id="${task}"]`),
              id,
            );
          const shown = (key: string): Promise<boolean> =>
            page.$eval(`#bc-${key}-b`, (c) => !(c as HTMLElement).hidden);
          const laterShown = await shown("later");
          await click('.bhead[data-val="later"]');
          await page.waitForTimeout(300);
          if ((await shown("later")) === laterShown)
            errors.push(
              "board: the Later title should open or fold its section",
            );
          if (!(await shown("later"))) {
            await click('.bhead[data-val="later"]');
            await page.waitForTimeout(300);
          }
          await click('.bhead[data-val="later"]');
          await page.waitForTimeout(300);
          const pick = async (): Promise<void> => {
            const grip = page
              .locator(`.task[data-id="${id}"] [data-drag]`)
              .first();
            await grip.evaluate((el) => {
              el.scrollIntoView({ block: "center" });
            });
            await page.waitForTimeout(300);
            const r = await grip.boundingBox();
            if (!r) throw new Error("no grip on a Now task");
            await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
            await page.mouse.down();
            await page.mouse.move(r.x, r.y + 12, { steps: 3 });
          };
          for (const to of ["tomorrow", "later"]) {
            await pick();
            const chip = await page
              .locator(`.bhead[data-val="${to}"]`)
              .boundingBox();
            if (!chip) throw new Error(`no ${to} title`);
            await page.mouse.move(
              chip.x + chip.width / 2,
              chip.y + chip.height / 2,
              { steps: 8 },
            );
            await page.mouse.up();
            await page.waitForTimeout(500);
            if (!(await inColumn(to)))
              errors.push(
                `drag: dropped on the ${to} title${to === "later" ? " (section folded)" : ""}, the task should land in that section`,
              );
          }
          await page.evaluate(() => {
            document.getElementById("no-scene")?.remove();
          });
          if (restore) await page.setViewportSize(restore);
        } catch (e) {
          errors.push(`drag across the board: ${message(e)}`);
        }
      }
      if (runs("a4")) {
        /* tab lists follow the ARIA tabs pattern: the arrow along the list selects the next tab and keeps focus on it */
        await click('[data-act="tab"][data-val="life"]');
        await page.focus('[aria-label="Life areas"] [aria-selected="true"]');
        await page.keyboard.press("Home");
        const column = await page.$eval(
          '[aria-label="Life areas"]',
          (list) => getComputedStyle(list).flexDirection === "column",
        );
        await page.keyboard.press(column ? "ArrowDown" : "ArrowRight");
        const arrowed = await page.evaluate(() => [
          document.activeElement?.getAttribute("aria-selected"),
          location.hash,
        ]);
        if (arrowed[0] !== "true" || arrowed[1] !== "#life/money")
          errors.push(
            `tabs: the next-tab arrow from Health should select and focus Money, got ${arrowed.join(" ")}`,
          );

        /* a redraw held back while typing must not swallow the click that submits the form (lessons needed two submits):
       type, let another device write, then press the form's button with a real pointer */
        await click('[data-act="tab"][data-val="lists"]');
        await page.fill("#qaG", "figs");
        await page.evaluate(async () => {
          const db = (await window.claude?.use("db")) as {
            collection: (c: string) => {
              doc: (id: string) => { set: (v: unknown) => Promise<void> };
            };
          } | null;
          await db
            ?.collection("checks")
            .doc("other_device")
            .set({ value: 1, updated_at: Date.now() });
        });
        await page.waitForTimeout(100);
        const box = await page
          .locator('[data-form="groc"] button[type=submit]')
          .boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
          await page.waitForTimeout(80);
          await page.mouse.up();
        }
        let added = false;
        for (let t = 0; t < 15 && !added; t++) {
          added = (await docs("groceries")).some((g) =>
            /^figs$/i.test(String(g["name"])),
          );
          if (!added) await page.waitForTimeout(200);
        }
        if (!added)
          errors.push(
            "clicking a form button while a redraw was waiting lost the submit",
          );
        console.log("ui-smoke: a waiting redraw keeps the submit click");

        /* tips: on by default (a board with no tips pref), and the note opens on click */
        await click('[data-act="tab"][data-val="today"]');
        const tipButton = page.locator('[data-act="tip"]').first();
        if (!(await tipButton.count()))
          errors.push("tips are on by default but no info button rendered");
        else {
          const controls =
            (await tipButton.getAttribute("aria-controls")) ?? "";
          await click('[data-act="tip"]');
          if (
            (await tipButton.getAttribute("aria-expanded")) !== "true" ||
            !(await page.locator(`#${controls}`).isVisible())
          )
            errors.push("clicking an info button should open its note");
        }
        const tipsOff = await openBoard(browser, "tips-off", {
          ...board,
          checks: {
            ...board.checks,
            ui_prefs: { value: { tips: false }, updated_at: Date.now() },
          },
        });
        await tipsOff.waitForSelector(".card.rings", { timeout: 10000 });
        if (await tipsOff.locator('[data-act="tip"]').count())
          errors.push("ui_prefs.tips === false but an info button rendered");
        await tipsOff.close();
        console.log(
          "ui-smoke: tips on by default, off with ui_prefs.tips = false",
        );

        const backdated = await page.evaluate(() => {
          const t3 = window.MOCK?.["tasks"]?.["t3"] as Doc | undefined;
          const days = t3?.["committed_days"];
          return Array.isArray(days) ? (days[0] as unknown) : undefined;
        });
        if (backdated === "2020-01-01")
          errors.push(
            "a task given a past due date was committed before it existed (fakes age for old-task arrivals)",
          );
        if (await page.evaluate(() => !!window.MOCK?.["checks"]?.["starter"]))
          errors.push("starter tasks seeded on a board that already has data");
      }
    }

    if (runs("b")) {
      const empty = await openBoard(browser, "empty board", {});
      await empty
        .waitForFunction(
          () => Object.keys(window.MOCK?.["tasks"] ?? {}).length > 0,
          null,
          { timeout: 10000 },
        )
        .catch(() => undefined);
      await empty
        .waitForSelector(".greet", { timeout: 5000 })
        .catch(() => undefined);
      const seeded = await empty.evaluate(
        () =>
          Object.keys(window.MOCK?.["tasks"] ?? {}).filter((k) =>
            k.startsWith("starter-"),
          ).length,
      );
      if (!seeded) errors.push("empty board got no starter tasks");
      const egreet = await empty
        .locator(".greet")
        .first()
        .innerText()
        .catch(() => "");
      if (egreet.includes(","))
        errors.push(
          `greeting without a profile name should be plain, got "${egreet}"`,
        );
      console.log(
        `ui-smoke: empty board seeded ${String(seeded)} starter tasks`,
      );

      /* a task row says which dates are deadlines: the plain day is only ever a do date (GLOSSARY "Do on / Due by").
         Far dates keep the wording the same whatever day this runs */
      const dated = await openBoard(browser, "task dates", {
        tasks: Object.fromEntries(
          [
            ["same", "2098-03-04", "2098-03-04"],
            ["only", null, "2098-03-04"],
            ["apart", "2098-03-04", "2098-03-06"],
            ["plan", "2098-03-04", null],
          ].map(([id, due_date, deadline_date], i): [string, Doc] => [
            String(id),
            {
              title: `Task ${String(id)}`,
              status: "open",
              category: "home",
              due_date,
              deadline_date,
              sort_order: i,
              created_at: 1,
            },
          ]),
        ),
        checks: board["checks"],
      });
      for (const [id, want] of [
        ["same", "Due by Mar 4, 2098"],
        ["only", "Due by Mar 4, 2098"],
        ["apart", "Mar 4, 2098 | Due by Mar 6, 2098"],
        ["plan", "Mar 4, 2098"],
      ]) {
        const row = dated.locator(`.task[data-id="${String(id)}"] .tmeta`);
        await row
          .first()
          .waitFor({ state: "attached", timeout: 10000 })
          .catch(() => undefined);
        const got = (await row.first().locator(".m").allTextContents()).join(
          " | ",
        );
        if (got !== want)
          errors.push(
            `task dates: "${String(id)}" should read "${String(want)}", got "${got}"`,
          );
      }
      await dated.close();
      console.log("ui-smoke: task rows name their deadlines");

      /* demo board: checks/profile.demo shows the Demo badge and retitles the page; a real board shows neither */
      const demoBadge = (
        b: typeof board,
      ): Promise<{ shown: boolean; barShown: boolean; title: string }> =>
        (async () => {
          const demo = await openBoard(browser, "demo board", b);
          /* .greet is hidden by CSS: wait for it to exist, and let a page that never boots fail here */
          await demo.waitForSelector(".greet", {
            state: "attached",
            timeout: 10000,
          });
          const shown = await demo.locator("#demoBadge").isVisible();
          /* the collapsed bar is off-screen until scrolled, so check the element's own state */
          const barShown = await demo.evaluate(
            () => document.getElementById("barDemo")?.hidden === false,
          );
          const title = await demo.title();
          await demo.close();
          return { shown, barShown, title };
        })();
      const withDemo = await demoBadge({
        ...board,
        checks: { profile: { value: { name: "Sam", demo: true } } },
      });
      if (
        !withDemo.shown ||
        !withDemo.barShown ||
        withDemo.title !== "Lifeboard Demo"
      )
        errors.push(
          `demo profile should show the Demo badge and title, got shown=${String(withDemo.shown)} bar=${String(withDemo.barShown)} title="${withDemo.title}"`,
        );
      const withoutDemo = await demoBadge(board);
      if (
        withoutDemo.shown ||
        withoutDemo.barShown ||
        withoutDemo.title === "Lifeboard Demo"
      )
        errors.push(
          "a board without profile.demo must not show the Demo badge or title",
        );
      console.log("ui-smoke: demo badge checked");

      /* daily routine: a riddle stored for the next phase shows behind the scene's marker (a tap opens it, never full screen)
       and as a line in the board log, and checks/game_status carries the queue and the nudge block */
      const riddle = "Where the grass thins, something old keeps watch.";
      const routine = await openBoard(browser, "routine", {
        ...board,
        checks: {
          ...board.checks,
          riddles: {
            value: [
              { biome: 0, phase: 1, text: riddle, written_at: Date.now() },
            ],
            updated_at: Date.now(),
          },
        },
      });
      const marker = routine.locator(".hab-riddle");
      await marker
        .waitFor({ state: "visible", timeout: 10000 })
        .catch(() => undefined);
      if (
        !(await marker.isVisible()) ||
        (await marker.getAttribute("aria-label")) !==
          "Riddle for phase 2: a hint at what comes next"
      )
        errors.push(
          `a stored riddle should show the marker, got label "${String(await marker.getAttribute("aria-label").catch(() => null))}"`,
        );
      else {
        await marker.dispatchEvent("click");
        const shownText = await routine
          .locator(".hab-riddle-t")
          .innerText()
          .catch(() => "");
        if (
          (await marker.getAttribute("aria-expanded")) !== "true" ||
          !shownText.includes(riddle)
        )
          errors.push(
            `tapping the marker should show the riddle, got "${shownText}"`,
          );
        if (await routine.locator(".hab.open").count())
          errors.push("tapping the riddle marker opened the scene full screen");
      }
      /* zoom: the buttons zoom the scene where it sits (never full screen), and closing full screen puts the view back */
      const zoomed = (): Promise<string> =>
        routine
          .locator(".hab")
          .evaluate(
            (stage) =>
              `${stage.classList.contains("zoomed") ? "zoomed" : "whole"}${stage.classList.contains("open") ? " open" : ""}`,
          );
      await routine
        .locator('.hab [aria-label="Zoom in"]')
        .dispatchEvent("click");
      if ((await zoomed()) !== "zoomed")
        errors.push(
          `Zoom in should zoom the scene in its card, got "${await zoomed()}"`,
        );
      await routine
        .locator('.hab [aria-label="Reset zoom"]')
        .dispatchEvent("click");
      if ((await zoomed()) !== "whole")
        errors.push(
          `Reset zoom should show the whole view, got "${await zoomed()}"`,
        );
      await routine.locator(".hab-fs").dispatchEvent("click");
      await routine
        .locator('.hab [aria-label="Zoom in"]')
        .dispatchEvent("click");
      if ((await zoomed()) !== "zoomed open")
        errors.push(
          `Zoom in should zoom the full-screen scene, got "${await zoomed()}"`,
        );
      await routine.keyboard.press("Escape");
      if ((await zoomed()) !== "whole")
        errors.push(
          `closing full screen should reset the zoom, got "${await zoomed()}"`,
        );
      const riddleLine = await routine
        .locator('.blog li[data-what="riddle"]')
        .first()
        .innerText()
        .catch(() => "");
      if (!riddleLine.includes(`Riddle for phase 2: “${riddle}”`))
        errors.push(
          `the board log should show the riddle, got "${riddleLine}"`,
        );
      const status = await routine
        .waitForFunction(
          () => {
            const value = (
              window.MOCK?.["checks"]?.["game_status"] as
                { value?: { queue?: unknown; nudge?: unknown } } | undefined
            )?.value;
            return value?.queue && value.nudge ? JSON.stringify(value) : null;
          },
          null,
          { timeout: 10000 },
        )
        .then((handle) => handle.jsonValue())
        .catch(() => null);
      const written = status
        ? (JSON.parse(status) as {
            queue: {
              riddle: unknown;
              empty: boolean;
              pool: { need: { rare: number } } | null;
            };
            nudge: {
              tasks: { left: number };
              updated_at: number;
              dusk: { warnAt: number };
            };
          })
        : null;
      if (!written)
        errors.push(
          "checks/game_status should carry queue and nudge once the models load",
        );
      else if (
        written.queue.riddle !== null ||
        written.queue.empty ||
        !written.queue.pool ||
        written.queue.pool.need.rare < 1 ||
        typeof written.nudge.tasks.left !== "number" ||
        !written.nudge.updated_at ||
        !written.nudge.dusk.warnAt
      ) {
        errors.push(`game_status queue/nudge unexpected: ${status ?? ""}`);
      }
      /* a saved copy from before the riddle was written must not queue it again: the routine acts on the queue unattended */
      await routine.evaluate(async () => {
        const db = (await window.claude?.use("db")) as FakeDb;
        const { riddles: _riddles, ...older } = window.MOCK?.["checks"] ?? {};
        db.holdDeliveries(true);
        db.deliverCached("checks", older);
      });
      await routine.waitForTimeout(1500);
      const afterCopy = await routine.evaluate(
        () =>
          (
            window.MOCK?.["checks"]?.["game_status"] as
              { value?: { queue?: { riddle?: unknown } } } | undefined
          )?.value?.queue?.riddle,
      );
      if (afterCopy !== null)
        errors.push(
          `a saved copy without the riddle rewrote game_status.queue.riddle: ${JSON.stringify(afterCopy)}`,
        );
      await routine.close();
      console.log(
        "ui-smoke: riddle marker, riddle log line, queue and nudge checked",
      );

      /* a typed recall answer is reviewed, not graded: the page only hints, nothing is saved until Got it or Again, and
       Ask Claude (quick speed) only moves the highlight */
      {
        const lessonPage = await openBoard(browser, "lessons", {
          ...board,
          sources: {
            s1: {
              title: "Beach words",
              type: "podcast",
              ladder: ["recall"],
              intervals: [1, 3],
            },
          },
          lessons: {
            l1: {
              source_id: "s1",
              level: 0,
              due: "2020-01-01",
              state: "active",
              rungs: [
                {
                  format: "recall",
                  prompt: "wave (noun)",
                  answer: "ola|la ola",
                },
              ],
            },
            l2: {
              source_id: "s1",
              level: 0,
              due: "2020-01-01",
              state: "active",
              rungs: [
                {
                  format: "recall",
                  prompt: "wetsuit",
                  answer: "traje de neopreno",
                },
              ],
            },
          },
        });
        try {
          const answers = (): Promise<Doc[]> =>
            lessonPage.evaluate(
              () =>
                Object.values(window.MOCK?.["lesson_answers"] ?? {}) as Doc[],
            );
          const prompt = async (): Promise<string> =>
            (
              await lessonPage.locator(".les-body .les-p").first().innerText()
            ).trim();
          const press = async (sel: string): Promise<void> => {
            await lessonPage.locator(sel).first().dispatchEvent("click");
            await lessonPage.waitForTimeout(300);
          };
          const submit = async (typed: string): Promise<void> => {
            await lessonPage.fill("#lesIn", typed);
            await lessonPage
              .locator('[data-form="les-recall"] button[type=submit]')
              .dispatchEvent("click");
            await lessonPage.waitForTimeout(300);
          };
          await lessonPage.waitForSelector('[data-act="les-open"]', {
            timeout: 10000,
          });
          await press('[data-act="les-open"]');
          const first = await prompt();
          const typedFirst = first === "wave (noun)" ? "OLA!" : "a wetsuit";
          await submit(typedFirst);
          const reviewText = await lessonPage.locator(".les-body").innerText();
          const gotItPrimary = await lessonPage
            .locator('[data-act="les-decide"][data-val="advance"]')
            .getAttribute("class");
          if (/Right\.|Not quite/.test(reviewText))
            errors.push(
              `lessons: a typed answer should be reviewed, not graded, got "${reviewText}"`,
            );
          if (
            !reviewText.includes("You wrote") ||
            !reviewText.includes("Stored answer")
          )
            errors.push(
              `lessons: review should show what was typed and the stored answer, got "${reviewText}"`,
            );
          if (await lessonPage.locator('[data-act="les-ask"]').count())
            errors.push("lessons: Ask Claude shown on a page with no Claude");
          if ((await answers()).length)
            errors.push(
              "lessons: a typed answer was saved before Got it or Again",
            );
          if (first === "wave (noun)" && !/primary/.test(gotItPrimary ?? ""))
            errors.push("lessons: a matching answer should highlight Got it");
          if (first !== "wave (noun)" && /primary/.test(gotItPrimary ?? ""))
            errors.push("lessons: a differing answer should highlight Again");
          /* the owner's call is what is saved, even against the page's hint */
          await press('[data-act="les-decide"][data-val="advance"]');
          const saved = await answers();
          if (
            saved.length !== 1 ||
            saved[0]?.["action"] !== "advance" ||
            saved[0]["text"] !== typedFirst
          )
            errors.push(
              `lessons: Got it should save one advance with the typed text, got ${JSON.stringify(saved)}`,
            );
          if ((await prompt()) === first)
            errors.push("lessons: Got it should move on to the next card");

          /* the second card, with Claude in the page: the ask carries the card and the typed text at quick speed */
          await lessonPage.evaluate(() => {
            const claude = window.claude as unknown as {
              use: (c: string) => Promise<unknown>;
            };
            const use = claude.use.bind(claude);
            (window as unknown as { asked: unknown[] }).asked = [];
            claude.use = (c: string) =>
              c === "sample"
                ? Promise.resolve({
                    json: (p: string, o: unknown) => {
                      (window as unknown as { asked: unknown[] }).asked.push([
                        p,
                        o,
                      ]);
                      return Promise.resolve({
                        feedback:
                          "Close: it is traje de neopreno, with the de.",
                        suggest: "got_it",
                      });
                    },
                  })
                : use(c);
          });
          await lessonPage.evaluate(() =>
            document.getElementById("lesIn")?.focus(),
          );
          const second = await prompt();
          await submit(second === "wetsuit" ? "traje neopreno" : "ola ola");
          await press('[data-act="les-ask"]');
          const asked = (
            await lessonPage.evaluate(
              () =>
                (
                  window as unknown as {
                    asked: [string, { modelTier?: string }][];
                  }
                ).asked,
            )
          )[0];
          if (
            !asked ||
            !/traje neopreno|ola ola/.test(asked[0]) ||
            asked[1].modelTier !== "quick"
          )
            errors.push(
              `lessons: Ask Claude should send the typed text at quick speed, got ${JSON.stringify(asked)}`,
            );
          const afterAsk = await lessonPage.locator(".les-body").innerText();
          const askedPrimary = await lessonPage
            .locator('[data-act="les-decide"][data-val="advance"]')
            .getAttribute("class");
          if (
            !afterAsk.includes("Close: it is traje de neopreno") ||
            !/primary/.test(askedPrimary ?? "")
          )
            errors.push(
              `lessons: Claude's feedback should show and its suggestion highlight Got it, got "${afterAsk}"`,
            );
          if ((await answers()).length !== 1)
            errors.push("lessons: asking Claude must not save anything");
          await press('[data-act="les-decide"][data-val="again"]');
          const all = await answers();
          if (
            all.length !== 2 ||
            all[1]?.["action"] !== "again" ||
            !all[1]["text"]
          )
            errors.push(
              `lessons: Again should save the owner's choice with the typed text, got ${JSON.stringify(all)}`,
            );
          console.log(
            "ui-smoke: a typed lesson answer is reviewed, saved only by Got it or Again, Ask Claude moves the highlight",
          );
        } catch (e) {
          errors.push(`lessons review: ${message(e)}`);
        }
        await lessonPage.close();
      }
    }

    if (runs("c"))
    /* the lesson pool: with nothing due, Today keeps a quiet Lessons row (Running low) that opens the pool summary and
       links to Grow › Lessons, which charts the next 14 days; its lesson bank groups a source's cards by chapter and
       removes a chapter as dropped lessons */
    {
      const day = (offset: number): string =>
        new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
      const rung = { format: "tap", prompt: "An idea" };
      const pool = await openBoard(browser, "lesson pool", {
        ...board,
        sources: {
          book: {
            title: "A <i>Book</i>",
            type: "book",
            ladder: ["tap"],
            status: "active",
            created_at: 1,
          },
        },
        lessons: {
          ...Object.fromEntries(
            [2, 4, 9].map((offset, k) => [
              `book-0${String(k)}`,
              {
                source_id: "book",
                level: 3,
                due: day(offset),
                state: "active",
                rungs: [rung],
                chapter: k < 2 ? "Chapter 1" : "Chapter 2",
                created_at: 1,
              },
            ]),
          ),
          "book-grad": {
            source_id: "book",
            level: 3,
            due: day(-30),
            state: "graduated",
            rungs: [{ format: "tap", prompt: "A graduated idea" }],
            chapter: "Chapter 1",
            created_at: 1,
          },
        },
      });
      try {
        await pool.waitForSelector('[data-act="les-pool"]', {
          timeout: 10000,
        });
        if (!(await pool.locator(".les-quiet .les-low").count()))
          errors.push("a thin lesson pool should be tagged Running low");
        await pool.locator('[data-act="les-pool"]').first().click();
        if ((await pool.locator(".les-days .les-day").count()) !== 7)
          errors.push("the open pool row should show the next 7 days");
        await pool.locator('[data-act="go"][data-to="grow/lessons"]').click();
        await pool.waitForSelector(".les-bars", { timeout: 5000 });
        if ((await pool.locator(".les-bars .les-bar").count()) !== 14)
          errors.push("Grow › Lessons should chart 14 days");
        await pool.waitForSelector(".lb-tile", { timeout: 5000 });
        if (
          !(await pool.locator(".lb-tile").getByText("A <i>Book</i>").count())
        )
          errors.push(
            "the lesson bank's shelf should show the source, as text",
          );
        /* the bank: pick the source, see its chapters, remove one (dropped, so Removed lists it), search */
        await pool.locator('.lb-tile[data-id="book"]').click();
        if ((await pool.locator(".lb-gh").count()) !== 2)
          errors.push("a picked source should group its lessons by chapter");
        await pool
          .locator('[data-act="lb-drop-all"][data-val="Chapter 2"]')
          .click();
        await pool.waitForFunction(
          () => document.querySelectorAll(".lb-row").length === 3,
          null,
          { timeout: 5000 },
        );
        await pool
          .locator('[data-act="lb-filter"][data-val="removed"]')
          .click();
        if ((await pool.locator(".lb-row").count()) !== 1)
          errors.push("a removed chapter's lesson should be under Removed");
        /* a graduated lesson removed and restored comes back graduated, not into the deck */
        await pool.locator('[data-act="lb-filter"][data-val="all"]').click();
        await pool
          .locator('.lb-row:has-text("A graduated idea") [data-act="lb-open"]')
          .click();
        await pool
          .locator('form[data-form="lb-edit"] [data-act="lb-drop"]')
          .click();
        await pool
          .locator('[data-act="lb-filter"][data-val="removed"]')
          .click();
        await pool
          .locator('.lb-row:has-text("A graduated idea") [data-act="lb-open"]')
          .click();
        await pool
          .locator('form[data-form="lb-edit"] [data-act="lb-restore"]')
          .click();
        await pool
          .locator('[data-act="lb-filter"][data-val="graduated"]')
          .click();
        await pool.waitForFunction(
          () =>
            [...document.querySelectorAll(".lb-row")].some((r) =>
              r.textContent.includes("A graduated idea"),
            ),
          null,
          { timeout: 5000 },
        );
        await pool.locator('[data-act="lb-filter"][data-val="all"]').click();
        await pool.locator('[data-act="lb-open"]').first().click();
        if (!(await pool.locator('form[data-form="lb-edit"]').count()))
          errors.push("tapping a card should open its editor");
        await pool.locator("#lbQ").fill("nothing like this");
        if ((await pool.locator(".lb-row").count()) !== 0)
          errors.push("a search with no match should list no cards");
      } catch (e) {
        errors.push(`lesson pool: ${message(e)}`);
      }
      await pool.close();
      console.log("ui-smoke: lesson pool row and Grow › Lessons checked");
    }

    if (runs("c")) {
      /* the resident card, from Grow → Collection: a name is shown as text, a copy of the same hatch stored by another page
       gives its note to the record that counts, saving appends a name (an empty one keeps it), Escape closes only the card */
      const isoDay = (offset: number): string =>
        new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
      const counted = "01HZZRESIDENTAAAAAAAAAAAAA",
        copy = "01HZZRESIDENTBBBBBBBBBBBBB";
      const residents = {
        [counted]: {
          species: "reef-goby",
          biome: 0,
          arrived: isoDay(-2),
          source: "arrival:demo",
          rarity: "common",
          names: [{ name: "<b>Pip</b>", at: Date.now() - 86400000 }],
          created_at: 1,
        },
        [copy]: {
          species: "reef-goby",
          biome: 0,
          arrived: isoDay(-2),
          source: "arrival:demo",
          rarity: "common",
          note: "Hides at dusk",
          created_at: 2,
        },
      };
      const cards = await openBoard(browser, "resident card", {
        ...board,
        residents,
        game_state: { game: { started: isoDay(-4) } },
      });
      await cards.waitForSelector("#tabs button", { timeout: 10000 });
      const cardClick = async (sel: string): Promise<void> => {
        await cards
          .locator(sel)
          .first()
          .dispatchEvent("click", undefined, { timeout: 5000 });
        await cards.waitForTimeout(300);
      };
      const namesOf = (): Promise<string[]> =>
        cards.evaluate(
          (id) =>
            (
              (
                window.MOCK?.["residents"]?.[id] as
                  { names?: { name: string }[] } | undefined
              )?.names ?? []
            ).map((entry) => entry.name),
          counted,
        );
      try {
        await cardClick('[data-act="tab"][data-val="grow"]');
        await cardClick('[data-act="grow"][data-val="collection"]');
        await cards.waitForSelector('[data-act="inspect"][data-id="now"]', {
          timeout: 10000,
        });
        await cardClick('[data-act="inspect"][data-id="now"]');
        const entries = cards.locator('.rc-list [data-act="resident"]');
        if ((await entries.count()) !== 1)
          errors.push(
            `two copies of one hatch should list once, got ${String(await entries.count())}`,
          );
        if (await cards.locator(".rc-list b").count())
          errors.push("a resident name was rendered as HTML in the Collection");
        await cardClick('.rc-list [data-act="resident"]');
        if (!(await cards.locator(".rcard").count()))
          throw new Error(
            "tapping a resident in the Collection should open its card",
          );
        if ((await cards.inputValue(".rcard [name=note]")) !== "Hides at dusk")
          errors.push(
            "the counted record should show the note given to the other copy",
          );
        await cards.fill(".rcard [name=name]", "Jeff");
        await cards.press(".rcard [name=name]", "Enter");
        await cards.waitForTimeout(400);
        if (
          (await namesOf()).join("|") !== "<b>Pip</b>|Jeff" ||
          (await cards.locator(".rcard").count())
        )
          errors.push(
            `saving the card should close it and append the name, got ${(await namesOf()).join("|")}`,
          );
        if (
          !(
            await cards.locator("#rc-h, .rc-list").first().innerText()
          ).includes("Jeff (was <b>Pip</b>)")
        )
          errors.push(
            'the Collection should show "Jeff (was <b>Pip</b>)" as text',
          );
        await cardClick('.rc-list [data-act="resident"]');
        await cards.fill(".rcard [name=name]", "");
        await cards.press(".rcard [name=name]", "Enter");
        await cards.waitForTimeout(400);
        if ((await namesOf()).length !== 2)
          errors.push(
            `an empty name should keep the current one, got ${(await namesOf()).join("|")}`,
          );
        await cardClick('.rc-list [data-act="resident"]');
        await cards.keyboard.press("Escape");
        await cards.waitForTimeout(300);
        if (
          (await cards.locator(".rcard").count()) ||
          !(await cards.locator(".kmodal").count())
        )
          errors.push(
            "Escape should close the resident card and leave the diorama open",
          );
      } catch (e) {
        errors.push(`resident card: ${message(e)}`);
      }
      await cards.close();
      console.log("ui-smoke: resident card named, kept and closed");

      /* board time and frozen days: a device in Los Angeles opens a board kept on Honolulu time. The board moves to the
       device's zone and says so, "Switch back" removes that entry for good on this device, and every closed day from the
       game start is frozen once that is answered, while today is not. */
      const traveller = await browser.newContext({
        timezoneId: "America/Los_Angeles",
      });
      const away = await openBoard(traveller, "board time", {
        ...board,
        checks: { profile: { value: { name: "Sam", tz: "Pacific/Honolulu" } } },
        game_state: { game: { started: isoDay(-4) } },
      });
      const note = await away
        .waitForSelector(".tznote", { timeout: 10000 })
        .then((el) => el.innerText())
        .catch(() => "");
      if (!note.includes("Board time is now Los Angeles"))
        errors.push(
          `a device in another zone should move the board and say so, got "${note}"`,
        );
      /* the profile's zones as JSON ('' when it has none) */
      const zonesNow = (): Promise<string> =>
        away.evaluate(() =>
          JSON.stringify(
            (
              window.MOCK?.["checks"]?.["profile"] as
                { value?: { zones?: unknown } } | undefined
            )?.value?.zones ?? "",
          ),
        );
      const moved = await zonesNow();
      if (!/Pacific\/Honolulu.*America\/Los_Angeles/.test(moved))
        errors.push(
          `profile.zones should append the device zone, got ${moved}`,
        );
      const frozenDays = (): Promise<string[]> =>
        away.evaluate(() =>
          Object.keys(window.MOCK?.["day_results"] ?? {}).sort(),
        );
      const undecided = await frozenDays();
      if (undecided.length)
        errors.push(
          `no day should be frozen while "Switch back" is unanswered, got [${undecided.join(", ")}]`,
        );
      if (await away.locator('[data-act="zone-back"]').count())
        await away.locator('[data-act="zone-back"]').dispatchEvent("click");
      await away.waitForTimeout(300);
      const deviceToday = await away.evaluate(() =>
        new Intl.DateTimeFormat("en-CA", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date()),
      );
      const frozen = await frozenDays();
      if (frozen.length < 3 || (frozen.at(-1) ?? "") >= deviceToday)
        errors.push(
          `closed days since the game start should be frozen and today (${deviceToday}) not, got [${frozen.join(", ")}]`,
        );
      const back = await zonesNow();
      if (
        back.includes("Los_Angeles") ||
        !back.includes("Honolulu") ||
        (await away.locator(".tznote").count())
      )
        errors.push(
          `"Switch back" should drop the new zone and the notice, got ${back}`,
        );
      await away.reload({ waitUntil: "domcontentloaded" });
      await away.waitForSelector(".greet", {
        state: "attached",
        timeout: 10000,
      });
      await away.waitForTimeout(300);
      if (
        (await away.locator(".tznote").count()) ||
        (await zonesNow()).includes("Los_Angeles")
      )
        errors.push(
          "a declined zone should not be appended again on this device",
        );
      await traveller.close();
      console.log(
        `ui-smoke: board time followed and switched back, ${String(frozen.length)} days frozen`,
      );

      /* a device a day ahead of the board (Kiritimati, UTC+14, on a Pago Pago board, UTC-11) must not freeze the board's
       today before "Switch back" is answered: once switched back, that day is open again and must stay unfrozen */
      const ahead = await browser.newContext({
        timezoneId: "Pacific/Kiritimati",
      });
      const early = await openBoard(ahead, "board time ahead", {
        ...board,
        checks: {
          profile: { value: { name: "Sam", tz: "Pacific/Pago_Pago" } },
        },
        game_state: { game: { started: isoDay(-4) } },
      });
      await early
        .waitForSelector('[data-act="zone-back"]', { timeout: 10000 })
        .catch(() => undefined);
      await early
        .locator('[data-act="zone-back"]')
        .dispatchEvent("click")
        .catch(() => {
          errors.push('a device ahead of the board should offer "Switch back"');
        });
      await early.waitForTimeout(300);
      const boardToday = await early.evaluate(() =>
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Pacific/Pago_Pago",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date()),
      );
      const frozenAhead = await early.evaluate(() =>
        Object.keys(window.MOCK?.["day_results"] ?? {}).sort(),
      );
      if (!frozenAhead.length || frozenAhead.some((day) => day >= boardToday))
        errors.push(
          `after "Switch back" the board's today (${boardToday}) should be open and the days before it frozen, got [${frozenAhead.join(", ")}]`,
        );
      await ahead.close();
    }

    if (runs("d")) {
      /* a page asleep through midnight: its listeners stay quiet while another device ticks the day's only task at 23:55.
       When the page's clock passes midnight it must re-read the db before freezing that day, so the tick counts. */
      const sleeper = await browser.newContext({ timezoneId: "UTC" });
      await sleeper.clock.install({ time: new Date("2026-11-20T23:50:00Z") });
      const lateTask = {
        title: "Late tick",
        status: "open",
        due_date: "2026-11-20",
        committed_days: ["2026-11-20"],
        sort_order: 1,
        created_at: Date.parse("2026-11-19T12:00:00Z"),
      };
      const asleep = await openBoard(sleeper, "asleep", {
        ...board,
        tasks: { late: lateTask },
        checks: { profile: { value: { name: "Sam", tz: "UTC" } } },
        game_state: { game: { started: "2026-11-18" } },
      });
      await asleep.waitForSelector(".greet", {
        state: "attached",
        timeout: 10000,
      });
      const frozenOn = (day: string): Promise<Doc | null> =>
        asleep.evaluate(
          (d) => (window.MOCK?.["day_results"]?.[d] as Doc | undefined) ?? null,
          day,
        );
      const waitFrozen = async (day: string): Promise<Doc | null> => {
        for (let tries = 0; tries < 50; tries++) {
          const found = await frozenOn(day);
          if (found) return found;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        return null;
      };
      if (!(await waitFrozen("2026-11-19")))
        errors.push("the days before 2026-11-20 should be frozen on load");
      await asleep.evaluate(async (task) => {
        const db = (await window.claude?.use("db")) as FakeDb;
        db.holdDeliveries(true);
        db.remoteWrite("tasks", "late", {
          ...task,
          status: "done",
          completed_at: Date.parse("2026-11-20T23:55:00Z"),
        });
      }, lateTask);
      await asleep.clock.fastForward("20:00");
      const lateDay = await waitFrozen("2026-11-20");
      if (lateDay?.["done"] !== 1)
        errors.push(
          `a page waking after midnight should freeze the day from the db, not its stale copy: want 1 done, got ${JSON.stringify(lateDay)}`,
        );
      await sleeper.close();
      console.log(
        "ui-smoke: a page asleep through midnight froze the day from fresh data",
      );

      /* hard mode switched on a page left open on Grow for two days (nothing re-rendered it): the switch takes effect from the
       day after the real today, never from a day already closed, which would turn a past moving-on into a death */
      const idle = await browser.newContext({ timezoneId: "UTC" });
      await idle.clock.install({ time: new Date("2026-11-20T12:00:00Z") });
      const left = await openBoard(idle, "hard mode", {
        ...board,
        checks: { profile: { value: { name: "Sam", tz: "UTC" } } },
        game_state: { game: { started: "2026-11-18" } },
      });
      await left.waitForSelector(".greet", {
        state: "attached",
        timeout: 10000,
      });
      await left
        .locator('[data-act="tab"][data-val="grow"]')
        .dispatchEvent("click");
      await left.waitForTimeout(300);
      await idle.clock.fastForward("48:00:00");
      await left.locator("#displayBtn").dispatchEvent("click");
      await left.waitForTimeout(200);
      await left
        .locator('[data-act="set-page"][data-val="game"]')
        .dispatchEvent("click");
      await left
        .locator('[data-act="set-hard"][data-val="on"]')
        .dispatchEvent("click", undefined, { timeout: 5000 })
        .catch(() => {
          errors.push(
            "Settings should offer Hard mode while the Ecosystem is on",
          );
        });
      /* the board prefs value the fake db holds, once it equals `want` (polled, so a slow machine waits rather than fails), else as it stands */
      const prefsNow = (): Promise<string> =>
        left.evaluate(() =>
          JSON.stringify(
            (
              window.MOCK?.["checks"]?.["ui_prefs"] as
                { value?: unknown } | undefined
            )?.value ?? null,
          ),
        );
      const prefsOnce = async (want: object): Promise<string> => {
        await left
          .waitForFunction(
            (expected) =>
              JSON.stringify(
                (
                  window.MOCK?.["checks"]?.["ui_prefs"] as
                    { value?: unknown } | undefined
                )?.value ?? null,
              ) === expected,
            JSON.stringify(want),
            { timeout: 3000 },
          )
          .catch(() => undefined);
        return prefsNow();
      };
      const switchedOn = { hardMode: [{ on: true, from: "2026-11-23" }] };
      const hardMode = await prefsOnce(switchedOn);
      if (hardMode !== JSON.stringify(switchedOn))
        errors.push(
          `hard mode switched on 2026-11-22 should start 2026-11-23, got ${hardMode}`,
        );
      console.log(
        "ui-smoke: hard mode switched after a long idle starts tomorrow",
      );

      /* another device's prefs this page never received: changing Tips, then hard mode, from the stale copy keeps them */
      await left.evaluate(async () => {
        const db = (await window.claude?.use("db")) as FakeDb;
        db.holdDeliveries(true);
        db.remoteWrite("checks", "ui_prefs", {
          value: {
            names: true,
            hardMode: [
              { on: true, from: "2026-11-19" },
              { on: true, from: "2026-11-23" },
            ],
          },
          updated_at: Date.now(),
        });
      });
      await left
        .locator('[data-act="set-tips"][data-val="off"]')
        .dispatchEvent("click");
      const tipsOffKept = {
        names: true,
        hardMode: [
          { on: true, from: "2026-11-19" },
          { on: true, from: "2026-11-23" },
        ],
        tips: false,
      };
      const afterTips = await prefsOnce(tipsOffKept);
      if (afterTips !== JSON.stringify(tipsOffKept))
        errors.push(
          `Tips changed from a stale copy should keep another device's prefs, got ${afterTips}`,
        );
      await left
        .locator('[data-act="set-hard"][data-val="off"]')
        .dispatchEvent("click");
      const offKept = {
        names: true,
        hardMode: [
          { on: true, from: "2026-11-19" },
          { on: false, from: "2026-11-23" },
        ],
        tips: false,
      };
      const afterOff = await prefsOnce(offKept);
      if (afterOff !== JSON.stringify(offKept))
        errors.push(
          `hard mode switched off from a stale copy should keep the entry another device stored, got ${afterOff}`,
        );
      /* offline: the db can't confirm the read, so nothing is written, the switch goes back and a toast says so */
      await left.evaluate(async () => {
        ((await window.claude?.use("db")) as FakeDb).readFromCache(true);
      });
      await left
        .locator('[data-act="set-tips"][data-val="on"]')
        .dispatchEvent("click");
      await left
        .waitForFunction(
          () =>
            /didn't save/.test(
              document.getElementById("toast")?.textContent ?? "",
            ),
          undefined,
          { timeout: 3000 },
        )
        .catch(() => undefined);
      await left
        .waitForSelector(
          '[data-act="set-tips"][data-val="off"][aria-pressed="true"]',
          { state: "attached", timeout: 3000 },
        )
        .catch(() => undefined);
      const offlinePrefs = await prefsNow(),
        tipsShown = await left
          .locator('[data-act="set-tips"][aria-pressed="true"]')
          .getAttribute("data-val"),
        toastText = await left.locator("#toast").textContent();
      if (
        offlinePrefs !== afterOff ||
        tipsShown !== "off" ||
        !/didn't save/.test(toastText ?? "")
      )
        errors.push(
          `a pref changed offline should write nothing, show the saved value and say so: got ${offlinePrefs}, Tips ${String(tipsShown)}, toast ${String(toastText)}`,
        );
      await idle.close();
      console.log(
        "ui-smoke: a pref changed from a stale copy keeps what other devices stored; offline it is not saved and says so",
      );

      /* the debug log: a tagged warning that quotes a task title and an uncaught error both reach debug_log, with the
         last action's name and without the title. The uncaught error is the point, not a failure. */
      const logged = await openBoard(browser, null, board);
      await logged.waitForSelector(".greet", {
        state: "attached",
        timeout: 10000,
      });
      await logged
        .locator('[data-act="tab"][data-val="plan"]')
        .first()
        .dispatchEvent("click");
      await logged.evaluate(() => {
        console.warn(
          "[smoke] save failed",
          new Error("Call the dentist broke"),
        );
        setTimeout(() => {
          throw new TypeError("uncaught on purpose");
        });
      });
      const entries = await logged
        .waitForFunction(
          () => {
            const found = Object.values(window.MOCK?.["debug_log"] ?? {});
            return found.length >= 2 && found;
          },
          null,
          { timeout: 5000 },
        )
        .then((h) => h.jsonValue() as Promise<Doc[]>)
        .catch(() => [] as Doc[]);
      const warned = entries.find((e) => e["area"] === "smoke"),
        thrown = entries.find((e) => e["area"] === "page");
      const text = JSON.stringify(entries);
      if (
        !warned ||
        !thrown ||
        text.includes("dentist") ||
        !(warned["actions"] as string[] | undefined)?.includes("tab") ||
        warned["view"] !== "plan" ||
        !/uncaught on purpose/.test(String(thrown["message"]))
      )
        errors.push(
          `a tagged warning and an uncaught error should reach debug_log, scrubbed, with the last action: got ${text}`,
        );
      await logged.close();
      console.log(
        "ui-smoke: problems reach the debug log with the last action's name and without the owner's words",
      );
    }
  } finally {
    await browser.close();
    close();
  }
  if (errors.length) {
    console.error("ui-smoke: FAIL\n- " + errors.join("\n- "));
    process.exit(1);
  }
  console.log("ui-smoke: ok");
}

main().catch((e: unknown) => {
  console.error("ui-smoke: crashed:", message(e));
  process.exit(1);
});
