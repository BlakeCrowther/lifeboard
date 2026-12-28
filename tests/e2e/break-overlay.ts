/* Break overlay end-to-end: launches the Electron app (break/desktop) with --now against a local test board whose
   bridge-using page sits in a cross-origin iframe (like the lifeboard on claude.ai), and checks:
   every display is covered by an always-on-top window, the bridge reaches the iframe, ticks arrive, Skip unlocks after
   skipDelaySeconds, done() from the page ends the break, the escape shortcut ends it, a second `--now` launch starts a
   break in the running app, postpone brings the break back and uses up the last postpone, and the bar's Skip ends it.
   Linux only (X11): needs xvfb-run, a window manager (openbox: fullscreen is the window manager's job) and xdotool;
   verify runs it through tests/e2e/break-overlay.sh. Run: pnpm test:break. Exit 0 pass, 1 fail. */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { _electron, type ElectronApplication, type Page } from "playwright";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const MAIN = path.join(ROOT, "break/out/desktop/main.cjs");
const electronBinary = createRequire(import.meta.url)("electron") as string;
const home = fs.mkdtempSync(path.join(os.tmpdir(), "lifeboard-break-"));

setTimeout(() => {
  console.error("break-overlay: FAIL, timed out after 150s");
  process.exit(1);
}, 150_000).unref();

/* the iframe page records what the bridge delivers into window.got */
const FRAME = `<!doctype html><body>frame<script>
  window.got = { bridge: !!window.lifeboardBreak, ticks: [], ends: [], types: [] };
  addEventListener('lifeboardbreaktick', (e) => got.ticks.push(e.detail));
  addEventListener('lifeboardbreakend', (e) => got.ends.push(e.detail));
  addEventListener('lifeboardbreaktype', (e) => got.types.push(e.detail.name));
</script>`;
const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html" });
  res.end(
    req.url === "/frame.html"
      ? FRAME
      : `<!doctype html><body style="margin:0"><iframe id="f" src="http://localhost:${String(port())}/frame.html" style="border:0;width:100%;height:100vh"></iframe>`,
  );
});
const port = (): number => (server.address() as AddressInfo).port;

const failures: string[] = [];
function check(ok: boolean, name: string, detail = ""): void {
  console.log(
    `${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `: ${detail}`}`,
  );
  if (!ok) failures.push(name);
}
async function waitFor<T>(
  name: string,
  read: () => Promise<T>,
  ok: (v: T) => boolean,
  ms = 8000,
): Promise<T> {
  const end = Date.now() + ms;
  const attempt = async (): Promise<T | undefined> => {
    try {
      return await read();
    } catch {
      return undefined;
    }
  };
  let v = await attempt();
  while ((v === undefined || !ok(v)) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 150));
    v = await attempt();
  }
  if (v === undefined) {
    check(false, name, "read kept failing");
    throw new Error(`${name}: read kept failing`);
  }
  check(ok(v), name, JSON.stringify(v));
  return v;
}

const env = (): Record<string, string> => {
  const e: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env))
    if (v !== undefined && k !== "NODE_OPTIONS") e[k] = v;
  return { ...e, LIFEBOARD_BREAK_HOME: home };
};
const ARGS = process.getuid?.() === 0 ? ["--no-sandbox"] : [];

/** Runs `electron main.cjs --now` again, as a user would with a second `pnpm break --now`. It should hand the
    break to the running app and exit 0; its stderr is kept so a crash says why instead of passing as "quit". */
function launchAgain(now = "--now"): {
  exited: Promise<{ code: number | null; stderr: string }>;
  kill(): void;
} {
  const child = spawn(electronBinary, [...ARGS, MAIN, now], {
    env: env(),
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d: Buffer) => {
    stderr += d.toString();
  });
  const exited = new Promise<{ code: number | null; stderr: string }>((r) =>
    child.on("exit", (code) => {
      r({ code, stderr });
    }),
  );
  return {
    exited,
    kill: () => {
      child.kill();
    },
  };
}
async function handedOver(
  name: string,
  launch: ReturnType<typeof launchAgain>,
): Promise<void> {
  const result = await Promise.race([
    launch.exited,
    new Promise<null>((r) =>
      setTimeout(() => {
        r(null);
      }, 5000),
    ),
  ]);
  const tail = (result?.stderr ?? "").trim().split("\n").slice(-12).join("\n");
  check(
    result !== null && result.code === 0,
    name,
    result === null
      ? "still running after 5 s"
      : `exit ${String(result.code)}\n${tail}`,
  );
}

interface WinInfo {
  bounds: { x: number; y: number; width: number; height: number };
  visible: boolean;
  top: boolean;
}
const overlayWindows = (app: ElectronApplication): Promise<WinInfo[]> =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .filter((w) => w.isVisible())
      .map((w) => ({
        bounds: w.getBounds(),
        visible: w.isVisible(),
        top: w.isAlwaysOnTop(),
      })),
  );

async function pageWith(
  app: ElectronApplication,
  suffix: string,
  not?: Page,
): Promise<Page> {
  const end = Date.now() + 8000;
  for (;;) {
    // the newest one: an ended break's pages stay open a few seconds so the board can save
    const page = app
      .context()
      .pages()
      .filter((p) => p.url().endsWith(suffix) && !p.isClosed())
      .at(-1);
    if (page && page !== not) return page;
    if (Date.now() > end)
      throw new Error(
        `no page ending in ${suffix}: ${app
          .context()
          .pages()
          .map((p) => p.url())
          .join(", ")}`,
      );
    await new Promise((r) => setTimeout(r, 150));
  }
}

interface Got {
  bridge: boolean;
  ticks: number[];
  ends: string[];
  types: string[];
}
const got = async (board: Page): Promise<Got> => {
  const frame = board.frames().find((f) => f.url().endsWith("/frame.html"));
  return frame
    ? frame.evaluate(() => (window as unknown as { got: Got }).got)
    : { bridge: false, ticks: [], ends: [], types: [] };
};
const logLines = (): string[] => {
  try {
    return fs
      .readFileSync(path.join(home, "log.tsv"), "utf8")
      .trim()
      .split("\n")
      .map((l) => l.split("\t").slice(1).join("\t"));
  } catch {
    return [];
  }
};
/** a log line for a break end: the reason, then the break type's id */
const ended = (reason: string) => (lines: string[]) =>
  lines.some((l) => l.split("\t")[0] === reason);

async function main(): Promise<void> {
  if (!fs.existsSync(MAIN))
    throw new Error("break/out/desktop/main.cjs missing: run pnpm break:build");
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  fs.writeFileSync(
    path.join(home, "settings.json"),
    JSON.stringify({
      url: `http://127.0.0.1:${String(port())}/board.html`,
      workMinutes: 60,
      breakMinutes: 60,
      postponeMinutes: 0.05,
      maxPostpones: 1,
      skipDelaySeconds: 10,
    }),
  );
  const app = await _electron.launch({
    executablePath: electronBinary,
    args: [...ARGS, MAIN, "--now"],
    env: env(),
  });
  try {
    const displays = await app.evaluate(({ screen }) =>
      screen.getAllDisplays().map((d) => d.bounds),
    );
    // A window is visible before the window manager has made it fullscreen: it maps at its own bounds, then the
    // fullscreen change lands a moment later (1px short and not yet on top in between). Wait for the settled state.
    const covered = (w: WinInfo[]): boolean =>
      w.length === displays.length &&
      displays.every((d) =>
        w.some((x) => JSON.stringify(x.bounds) === JSON.stringify(d)),
      ) &&
      w.every((x) => x.top);
    await waitFor(
      "each display fully covered; overlay windows on top",
      () => overlayWindows(app),
      covered,
    );
    // and it holds: a window manager that starts late can undo the cover once; the app must win it back
    await new Promise((r) => setTimeout(r, 750));
    await waitFor(
      "overlay still covers every display and on top",
      () => overlayWindows(app),
      covered,
      4000,
    );

    const bar = await pageWith(app, "/bar.html");
    await bar.waitForLoadState();
    check(await bar.locator("#skip").isDisabled(), "Skip starts locked");
    const board = await pageWith(app, "/board.html");
    await waitFor(
      "bridge reaches the cross-origin iframe",
      () => got(board),
      (g) => g.bridge,
    );
    await waitFor(
      "ticks reach the iframe",
      () => got(board),
      (g) => g.ticks.length >= 2,
    );
    await waitFor(
      "Skip unlocks after skipDelaySeconds",
      () => bar.locator("#skip").isEnabled(),
      Boolean,
      12000,
    );
    check(
      /^\d+:\d\d$/.test(await bar.locator("#countdown").innerText()),
      "bar shows the countdown",
    );

    // 1. the page ends the break
    await board
      .frames()
      .find((f) => f.url().endsWith("/frame.html"))
      ?.evaluate(() => {
        (
          window as unknown as { lifeboardBreak: { done(): void } }
        ).lifeboardBreak.done();
      });
    await waitFor(
      "done() from the page ends the break",
      () => overlayWindows(app),
      (w) => w.length === 0,
    );
    await waitFor(
      "page hears lifeboardbreakend done-page",
      () => got(board),
      (g) => g.ends.includes("done-page"),
    );
    await waitFor(
      "log records done-page",
      () => Promise.resolve(logLines()),
      ended("done-page"),
    );

    // 2. a second launch with --now starts a break in the running app; the escape shortcut ends it
    const second = launchAgain();
    await handedOver("second instance hands over and exits 0", second);
    await waitFor(
      "second --now launch starts a break in the running app",
      () => overlayWindows(app),
      (w) => w.length === displays.length,
    );
    const bar2 = await pageWith(app, "/bar.html", bar);
    await bar2.waitForLoadState();
    // a real X key event: Playwright's synthetic keys never reach Electron's input handlers or global shortcuts
    execFileSync("xdotool", ["key", "ctrl+alt+shift+b"]);
    await waitFor(
      "escape shortcut ends the break",
      () => overlayWindows(app),
      (w) => w.length === 0,
    );
    await waitFor(
      "log records escape",
      () => Promise.resolve(logLines()),
      ended("escape"),
    );

    // 3. postpone: the break comes back after postponeMinutes (3 s) with no postpones left; Skip ends it
    const third = launchAgain();
    await handedOver("third instance hands over and exits 0", third);
    await waitFor(
      "break starts again",
      () => overlayWindows(app),
      (w) => w.length === displays.length,
    );
    const bar3 = await pageWith(app, "/bar.html", bar2);
    await bar3.locator("#postpone").click();
    await waitFor(
      "postpone hides the overlay",
      () => overlayWindows(app),
      (w) => w.length === 0,
    );
    await waitFor(
      "postponed break comes back by itself",
      () => overlayWindows(app),
      (w) => w.length === displays.length,
      15000,
    );
    const bar4 = await pageWith(app, "/bar.html", bar3);
    await waitFor(
      "no postpones left",
      () => bar4.locator("#postpone").isDisabled(),
      Boolean,
      3000,
    );
    await waitFor(
      "Skip unlocks",
      () => bar4.locator("#skip").isEnabled(),
      Boolean,
      12000,
    );
    await bar4.locator("#skip").click();
    await waitFor(
      "bar Skip ends the break",
      () => overlayWindows(app),
      (w) => w.length === 0,
    );
    await waitFor(
      "log records postpone then skip",
      () => Promise.resolve(logLines()),
      (l) => ended("postpone")(l) && ended("skip")(l),
    );
    third.kill();

    // 4. break types: a short type that can't be skipped, started by its id. The file from before break types
    // (flat keys) still read as one type above; this one has a list.
    fs.writeFileSync(
      path.join(home, "settings.json"),
      JSON.stringify({
        url: `http://127.0.0.1:${String(port())}/board.html`,
        types: [
          { id: "break", name: "Break", workMinutes: 60, breakMinutes: 60 },
          {
            id: "eyes",
            name: "Look away",
            workMinutes: 60,
            breakMinutes: 60,
            skip: "never",
            maxPostpones: 0,
          },
        ],
      }),
    );
    await waitFor(
      "Break reads the new types",
      () =>
        Promise.resolve(
          fs.readFileSync(path.join(home, "status.json"), "utf8"),
        ),
      (t) => t.includes('"eyes"'),
      8000,
    );
    const fourth = launchAgain("--now=eyes");
    await handedOver("--now=eyes hands over and exits 0", fourth);
    await waitFor(
      "--now=eyes starts that type's break",
      () => overlayWindows(app),
      (w) => w.length === displays.length,
    );
    const bar5 = await pageWith(app, "/bar.html", bar4);
    await waitFor(
      "the bar names the type",
      () => bar5.locator("#name").innerText(),
      (t) => t === "Look away",
    );
    check(
      await bar5.locator("#skip").isHidden(),
      "no Skip on a type that is never skipped",
    );
    check(
      await bar5.locator("#postpone").isHidden(),
      "no postpone on a type with none",
    );
    const board5 = await pageWith(app, "/board.html", board);
    await board5
      .frames()
      .find((f) => f.url().endsWith("/frame.html"))
      ?.evaluate(() => {
        (
          window as unknown as { lifeboardBreak: { skip(): void } }
        ).lifeboardBreak.skip();
      });
    await new Promise((r) => setTimeout(r, 1500));
    check(
      (await overlayWindows(app)).length === displays.length,
      "skip() from the page can't end a break that is never skipped",
    );
    // a cover that gets hidden (Mission Control, a window manager) comes straight back
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        ?.hide();
    });
    await waitFor(
      "a hidden cover comes back",
      () => overlayWindows(app),
      covered,
      4000,
    );
    execFileSync("xdotool", ["key", "ctrl+alt+shift+b"]);
    await waitFor(
      "escape still ends it",
      () => overlayWindows(app),
      (w) => w.length === 0,
    );
    await waitFor(
      "log records the type",
      () => Promise.resolve(logLines()),
      (l) => l.includes("escape\teyes"),
    );
    await waitFor(
      "page hears the type before the end",
      () => got(board5),
      (g) => g.types.at(-1) === "Look away",
    );
  } finally {
    await app.close().catch(() => undefined);
    server.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
}

main().then(
  () => {
    if (failures.length) {
      console.error(
        `break-overlay: FAIL (${String(failures.length)}): ${failures.join("; ")}`,
      );
      process.exit(1);
    }
    console.log("break-overlay: PASS");
    process.exit(0);
  },
  (e: unknown) => {
    console.error("break-overlay: FAIL", e instanceof Error ? e.stack : e);
    process.exit(1);
  },
);
