/* Lifeboard Break for Linux, Windows and macOS (Electron): a tray timer that covers every screen with the
   lifeboard during breaks. The timer's rules live in timer.ts; this file only wires them to windows, the tray,
   power events and the page bridge. Build and run: pnpm break (see break-setup). */
import fs from "node:fs";
import path from "node:path";
import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  powerMonitor,
  screen,
  session,
  Tray,
  WebContentsView,
  type Input,
  type MenuItemConstructorOptions,
  type WebContents,
} from "electron";
import type { BarState } from "./bar-state.ts";
import {
  APP_NAME,
  commandOf,
  STATUS_EVERY_MS,
  STATUS_FILE,
  statusDoc,
  type Command,
  type SettingKey,
} from "./control.ts";
import { loginOn, setLogin } from "./login.ts";
import {
  escapeAccelerator,
  isEscape,
  plainChromeUserAgent,
  shouldGoHome,
} from "./rules.ts";
import {
  parseSettings,
  settingsFromText,
  type BreakSettings,
} from "./settings.ts";
import { BreakTimer, type Effect, type EndReason } from "./timer.ts";

const BAR_HEIGHT = 64;
const BACKGROUND = "#121110";
const PARTITION = "persist:lifeboard-break";
/** keep the break page alive this long after a break ends, so it can save the end event to the db */
const PAGE_GRACE_MS = 5_000;
/** how often an overlay window is checked for cover, and how many fullscreen re-asks it gets (see holdCover) */
const COVER_RETRY_MS = 250;
const COVER_RETRIES = 40;

// Wayland lets no app place windows on a given screen or keep them on top; XWayland does.
if (process.platform === "linux")
  app.commandLine.appendSwitch("ozone-platform", "x11");
app.setName(APP_NAME);
const home =
  process.env["LIFEBOARD_BREAK_HOME"] ??
  path.join(app.getPath("appData"), APP_NAME);
fs.mkdirSync(home, { recursive: true });
app.setPath("userData", home);
const settingsFile = path.join(home, "settings.json");
const logFile = path.join(home, "log.tsv");
const statusFile = path.join(home, STATUS_FILE);
/** what starts Break: the board's desktop app reads it from status.json to send commands */
const launch: [string, string] = [
  process.execPath,
  path.join(__dirname, "main.cjs"),
];

function readSettingsFile(): BreakSettings {
  try {
    return settingsFromText(fs.readFileSync(settingsFile, "utf8"));
  } catch {
    return settingsFromText(null);
  }
}
let settings = readSettingsFile();

function writeSetting(key: SettingKey, value: number | string): void {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(fs.readFileSync(settingsFile, "utf8")) as Record<
      string,
      unknown
    >;
  } catch {
    /* new file */
  }
  fs.writeFileSync(
    settingsFile,
    `${JSON.stringify({ ...raw, [key]: value }, null, 2)}\n`,
  );
  settings = readSettingsFile();
}

function log(line: string): void {
  try {
    fs.appendFileSync(logFile, `${new Date().toISOString()}\t${line}\n`);
  } catch {
    /* logging never stops a break */
  }
}

const timer = new BreakTimer(() => settings, Date.now());
let tray: Tray | null = null;
let trayLabel = "";

interface Overlay {
  windows: BrowserWindow[];
  bar: BrowserWindow;
  board: WebContentsView;
  homeRedirects: number;
}
let overlay: Overlay | null = null;
let quitting = false;

// MARK: effects

function apply(effects: Effect[]): void {
  for (const e of effects) {
    if (e.kind === "start") openOverlay();
    else if (e.kind === "end") closeOverlay(e.reason);
    else showTick(e.secondsLeft, e.skipInSeconds);
  }
  refreshTray();
}

const now = (): number => Date.now();

/** Electron reports lock events only on macOS and Windows, so the idle state is polled too, on every platform. */
let lockedByPoll = false;

function onTick(): void {
  const locked = powerMonitor.getSystemIdleState(1) === "locked";
  if (locked && !lockedByPoll) {
    lockedByPoll = true;
    timer.leave(now());
  } else if (!locked && lockedByPoll) {
    lockedByPoll = false;
    apply(timer.returned(now()));
  }
  apply(timer.tick(now(), powerMonitor.getSystemIdleTime()));
}

function watchPower(): void {
  const away = (): void => {
    timer.leave(now());
    refreshTray();
  };
  const back = (): void => {
    apply(timer.returned(now()));
  };
  powerMonitor.on("suspend", away);
  powerMonitor.on("resume", back);
  powerMonitor.on("lock-screen", away);
  powerMonitor.on("unlock-screen", back);
  if (process.platform === "darwin") {
    powerMonitor.on("user-did-resign-active", away);
    powerMonitor.on("user-did-become-active", back);
  }
}

// MARK: tray

function trayIcon(): Electron.NativeImage {
  const file = process.platform === "darwin" ? "trayTemplate.png" : "tray.png";
  const image = nativeImage.createFromPath(path.join(__dirname, file));
  if (process.platform === "darwin") image.setTemplateImage(true);
  return image;
}

function statusText(): string {
  const s = timer.status(now());
  if (s.kind === "break") return "On a break";
  if (s.kind === "paused") return timer.stopped ? "Stopped" : "Paused";
  if (s.kind === "away") return "Away";
  return `Next break in ${String(s.minutesLeft)} min`;
}

function choices(
  title: string,
  key: "workMinutes" | "breakMinutes",
  options: number[],
): MenuItemConstructorOptions {
  const current = settings[key];
  return {
    label: `${title}: ${String(current)} min`,
    submenu: options.map((o) => ({
      label: `${String(o)} min`,
      type: "radio",
      checked: o === current,
      click: () => {
        writeSetting(key, o);
        if (key === "workMinutes") timer.resetWork(now());
        trayLabel = "";
        refreshTray();
      },
    })),
  };
}

let login: boolean | null = null;
let statusWritten = { text: "", at: 0 };

/** Writes status.json when what it says changes, and at least every STATUS_EVERY_MS so a stale file means Break is off. */
function writeStatus(off = false): void {
  const at = now();
  const doc = statusDoc(
    off ? "off" : timer.status(at),
    timer.pausedUntil,
    settings,
    login,
    launch,
    at,
  );
  const text = `${doc.state} ${String(doc.minutesLeft)} ${String(doc.pausedUntil)} ${String(doc.login)} ${JSON.stringify(settings)}`;
  if (
    !off &&
    text === statusWritten.text &&
    at - statusWritten.at < STATUS_EVERY_MS
  )
    return;
  statusWritten = { text, at };
  try {
    fs.writeFileSync(statusFile, `${JSON.stringify(doc)}\n`);
  } catch {
    /* the status file never stops Break */
  }
}

/** A setting sent by the board: kept only when it passes the same checks as the file, else ignored. */
function changeSetting(key: SettingKey, text: string): void {
  const value = key === "url" ? text.trim() : Number(text);
  if (parseSettings({ [key]: value })[key] !== value) {
    log(`setting-refused\t${key}`);
    return;
  }
  writeSetting(key, value);
  if (key === "workMinutes") timer.resetWork(now());
}

/** A command from the board's desktop app (or the command line), handed over by a second launch. */
function run(command: Command): void {
  log(`command\t${JSON.stringify(command)}`);
  if (command.kind === "now") apply(timer.startBreak(now()));
  else if (command.kind === "pause")
    timer.pause(now(), command.minutes * 60_000);
  else if (command.kind === "resume") timer.reset(now());
  else if (command.kind === "set") changeSetting(command.key, command.value);
  else {
    try {
      setLogin(command.on, launch);
    } catch (e) {
      log(`login-failed\t${String(e)}`);
    }
    login = loginOn();
  }
  trayLabel = "";
  refreshTray();
}

function refreshTray(): void {
  writeStatus();
  if (!tray) return;
  const label = statusText();
  const s = timer.status(now());
  if (process.platform === "darwin")
    tray.setTitle(
      s.kind === "work"
        ? ` ${String(s.minutesLeft)}m`
        : s.kind === "break"
          ? " break"
          : timer.stopped
            ? " ⏹"
            : " ⏸",
    );
  if (label === trayLabel) return;
  trayLabel = label;
  tray.setToolTip(`Lifeboard Break: ${label}`);
  // Linux tray menus only change when the whole menu is set again.
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label, enabled: false },
      { type: "separator" },
      {
        label: "Break now",
        click: () => {
          apply(timer.startBreak(now()));
        },
      },
      {
        label: "Reset timer",
        visible: !timer.stopped,
        click: () => {
          timer.reset(now());
          trayLabel = "";
          refreshTray();
        },
      },
      {
        label: "Pause 1 hour",
        visible: !timer.stopped,
        click: () => {
          timer.pause(now(), 3_600_000);
          trayLabel = "";
          refreshTray();
        },
      },
      { type: "separator" },
      choices("Work", "workMinutes", [25, 30, 45, 50, 60, 90]),
      choices("Break", "breakMinutes", [2, 3, 5, 10, 15]),
      { type: "separator" },
      // No Quit: the icon stays up so a stopped Break is visible. `break:install --uninstall` removes it.
      {
        label: timer.stopped ? "Start" : "Stop",
        click: () => {
          if (timer.stopped) timer.reset(now());
          else timer.stop();
          trayLabel = "";
          refreshTray();
        },
      },
    ]),
  );
}

// MARK: overlay

function onKey(event: Electron.Event, input: Input): void {
  if (isEscape(input, process.platform)) {
    event.preventDefault();
    apply(timer.end("escape", now()));
  }
}

function coverDisplay(
  bounds: Electron.Rectangle,
  preload?: string,
): BrowserWindow {
  const win = new BrowserWindow({
    // resizable stays on: X11 window managers refuse fullscreen to a fixed-size window (it then stops 1px short)
    ...bounds,
    show: false,
    frame: false,
    minimizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    enableLargerThanScreen: true,
    backgroundColor: BACKGROUND,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      ...(preload ? { preload } : {}),
    },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.on("before-input-event", onKey);
  // Alt+F4 and the like must not end a break; only the timer, the buttons, the page or the escape shortcut do.
  win.on("close", (e) => {
    if (!quitting && overlay?.windows.includes(win)) e.preventDefault();
  });
  holdCover(win);
  return win;
}

/** On X11 the window manager may start late and ignore or undo the window's fullscreen and always-on-top: re-ask while
    the window is in the overlay. Always-on-top is re-asked whenever lost; a fullscreen re-ask flashes, so each window
    gets COVER_RETRIES of them, against the display it is on now. Bounds must match exactly (1px short shows the desktop). */
function holdCover(win: BrowserWindow): void {
  let fullScreenAsks = 0;
  const timer = setInterval(() => {
    if (win.isDestroyed() || !overlay?.windows.includes(win)) {
      clearInterval(timer);
      return;
    }
    if (!win.isAlwaysOnTop()) win.setAlwaysOnTop(true, "screen-saver");
    if (process.platform === "darwin") return;
    const b = win.getBounds();
    const display = screen.getDisplayMatching(b).bounds;
    if (
      fullScreenAsks > COVER_RETRIES ||
      (b.x === display.x &&
        b.y === display.y &&
        b.width === display.width &&
        b.height === display.height)
    )
      return;
    fullScreenAsks += 1;
    if (fullScreenAsks > COVER_RETRIES) {
      log(`cover-lost\t${JSON.stringify(b)}\t${JSON.stringify(display)}`);
      return;
    }
    win.setFullScreen(false);
    win.setFullScreen(true);
  }, COVER_RETRY_MS);
}

function boardView(win: BrowserWindow): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, "bridge-preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegrationInSubFrames: true,
      partition: PARTITION,
      backgroundThrottling: false,
    },
  });
  const contents = view.webContents;
  view.setBackgroundColor(BACKGROUND);
  contents.on("before-input-event", onKey);
  // Sign-in popups (window.open) open as real child windows above the overlay, so window.opener works.
  contents.setWindowOpenHandler(() => {
    const b = win.getBounds();
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        parent: win,
        alwaysOnTop: true,
        width: Math.round(b.width * 0.5),
        height: Math.round(b.height * 0.8),
        x: b.x + Math.round(b.width * 0.25),
        y: b.y + Math.round(b.height * 0.1),
        backgroundColor: "#ffffff",
      },
    };
  });
  contents.on("did-create-window", (popup) => {
    popup.setAlwaysOnTop(true, "screen-saver");
    popup.webContents.on("before-input-event", onKey);
    popup.webContents.on("did-finish-load", () => {
      log(`nav\tpopup\t${popup.webContents.getURL()}`);
    });
    popup.on("closed", goHomeIfLost);
  });
  contents.on("did-finish-load", () => {
    log(`nav\tmain\t${contents.getURL()}`);
    goHomeIfLost();
  });
  if (settings.url) void contents.loadURL(settings.url);
  else void contents.loadFile(path.join(__dirname, "placeholder.html"));
  return view;
}

function layoutBoard(win: BrowserWindow, view: WebContentsView): void {
  const [width = 0, height = 0] = win.getContentSize();
  view.setBounds({
    x: 0,
    y: 0,
    width,
    height: Math.max(0, height - BAR_HEIGHT),
  });
}

function goHomeIfLost(): void {
  if (!overlay) return;
  const contents = overlay.board.webContents;
  if (!shouldGoHome(contents.getURL(), settings.url, overlay.homeRedirects))
    return;
  overlay.homeRedirects += 1;
  log(`redirect-home\t${contents.getURL()}`);
  void contents.loadURL(settings.url);
}

function openOverlay(): void {
  if (overlay) return;
  const primary = screen.getPrimaryDisplay();
  const windows: BrowserWindow[] = [];
  let bar: BrowserWindow | null = null;
  for (const display of screen.getAllDisplays()) {
    const isPrimary = display.id === primary.id;
    const win = coverDisplay(
      display.bounds,
      isPrimary ? path.join(__dirname, "bar-preload.cjs") : undefined,
    );
    windows.push(win);
    if (isPrimary) bar = win;
    else void win.loadURL("about:blank");
  }
  if (!bar) throw new Error("no primary display");
  const board = boardView(bar);
  bar.contentView.addChildView(board);
  const host = bar;
  layoutBoard(host, board);
  host.on("resize", () => {
    layoutBoard(host, board);
  });
  // the first tick goes out before bar.html has loaded
  host.webContents.on("did-finish-load", () => {
    if (barState) host.webContents.send("bar-state", barState);
  });
  void host.loadFile(path.join(__dirname, "bar.html"));
  overlay = { windows, bar: host, board, homeRedirects: 0 };
  for (const win of windows) {
    win.showInactive();
    // After show: on X11 a fullscreen set before the window is mapped can be ignored.
    // macOS fullscreen opens a new Space with an animation; simple fullscreen covers the menu bar in place.
    if (process.platform === "darwin") win.setSimpleFullScreen(true);
    else win.setFullScreen(true);
  }
  host.show();
  host.focus();
  board.webContents.focus();
  if (process.platform === "darwin") app.focus({ steal: true });
  // Also when focus is somewhere else (a popup, or a window manager that would not hand it over).
  globalShortcut.register(escapeAccelerator(process.platform), () => {
    apply(timer.end("escape", now()));
  });
}

/** Runs `js` in every frame of the break page that has the bridge (the board is an iframe on claude.ai). */
function toFrames(contents: WebContents, js: string): void {
  if (contents.isDestroyed()) return;
  for (const frame of contents.mainFrame.framesInSubtree) {
    frame
      .executeJavaScript(`if (window.lifeboardBreak) { ${js} }`)
      .catch(() => {
        /* frame went away */
      });
  }
}

let barState: BarState | null = null;

function showTick(secondsLeft: number, skipInSeconds: number): void {
  if (!overlay) return;
  barState = {
    secondsLeft,
    skipInSeconds,
    postponeMinutes: settings.postponeMinutes,
    postponesLeft: timer.stopped ? 0 : timer.postponesLeft,
  };
  if (!overlay.bar.isDestroyed())
    overlay.bar.webContents.send("bar-state", barState);
  toFrames(
    overlay.board.webContents,
    `window.dispatchEvent(new CustomEvent('lifeboardbreaktick', { detail: ${String(secondsLeft)} }))`,
  );
}

function closeOverlay(reason: EndReason): void {
  if (!overlay) return;
  const { windows, board } = overlay;
  overlay = null;
  globalShortcut.unregister(escapeAccelerator(process.platform));
  toFrames(
    board.webContents,
    `window.dispatchEvent(new CustomEvent('lifeboardbreakend', { detail: ${JSON.stringify(reason)} }))`,
  );
  for (const win of windows) {
    if (process.platform === "darwin") win.setSimpleFullScreen(false);
    else win.setFullScreen(false);
    win.hide();
  }
  setTimeout(() => {
    for (const win of windows) if (!win.isDestroyed()) win.destroy();
    if (!board.webContents.isDestroyed()) board.webContents.close();
  }, PAGE_GRACE_MS);
  log(reason);
}

// MARK: messages from the page and the bar

function fromOverlay(sender: WebContents, part: "board" | "bar"): boolean {
  if (!overlay) return false;
  return part === "board"
    ? sender === overlay.board.webContents
    : sender === overlay.bar.webContents;
}

ipcMain.on("lifeboard-break", (event, message: unknown) => {
  if (!fromOverlay(event.sender, "board")) return;
  if (message === "skip") apply(timer.end("skip-page", now()));
  else if (message === "done") apply(timer.end("done-page", now()));
  else if (message === "postpone") apply(timer.postpone(now()));
});

ipcMain.on("lifeboard-bar", (event, message: unknown) => {
  if (!fromOverlay(event.sender, "bar")) return;
  if (message === "skip") apply(timer.end("skip", now()));
  else if (message === "postpone") apply(timer.postpone(now()));
});

// MARK: start

if (!app.requestSingleInstanceLock()) {
  // Already running: hand over its command (`pnpm break --now`, or the board's Settings → Break) and quit.
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const command = commandOf(argv);
    if (command) run(command);
  });
  // A tray app: closing the overlay windows must not quit it.
  app.on("window-all-closed", () => {
    /* keep running */
  });
  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    writeStatus(true);
  });
  void app.whenReady().then(() => {
    if (process.platform === "darwin") app.dock?.hide();
    // Electron's default menu has a Quit shortcut; macOS still needs Close and Edit for the sign-in popups.
    Menu.setApplicationMenu(
      process.platform === "darwin"
        ? Menu.buildFromTemplate([{ role: "fileMenu" }, { role: "editMenu" }])
        : null,
    );
    session
      .fromPartition(PARTITION)
      .setUserAgent(plainChromeUserAgent(app.userAgentFallback));
    fs.watchFile(settingsFile, { interval: 2000 }, () => {
      settings = readSettingsFile();
      trayLabel = "";
      refreshTray();
    });
    login = loginOn();
    tray = new Tray(trayIcon());
    refreshTray();
    watchPower();
    setInterval(onTick, 1000);
    log("start");
    const command = commandOf(process.argv);
    if (command) run(command);
  });
}
