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
} from "./control.ts";
import { loginOn, setLogin } from "./login.ts";
import {
  escapeAccelerator,
  isEscape,
  isSignInPage,
  plainChromeUserAgent,
  shouldGoHome,
} from "./rules.ts";
import {
  settingsAfter,
  settingsFromText,
  settingsJson,
  type BreakSettings,
  type BreakType,
} from "./settings.ts";
import { lengthText } from "./break-type.ts";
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

/** Saves new settings, as types (a file of flat keys from before break types becomes one type here). */
function writeSettings(next: BreakSettings): void {
  let before: string | null = null;
  try {
    before = fs.readFileSync(settingsFile, "utf8");
  } catch {
    /* new file */
  }
  fs.writeFileSync(settingsFile, settingsJson(next, before));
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
  /** one per display, keyed by display id: a display plugged in during a break gets one too */
  covers: Map<number, BrowserWindow>;
  bar: BrowserWindow;
  board: WebContentsView;
  /** the page this break shows: its type's, else the settings' */
  url: string;
  type: BreakType;
  homeRedirects: number;
}
let overlay: Overlay | null = null;
let quitting = false;

// MARK: effects

function apply(effects: Effect[]): void {
  for (const e of effects) {
    if (e.kind === "start") openOverlay(e.type);
    else if (e.kind === "end") closeOverlay(e.reason, e.type);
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
  if (s.kind === "break") return `On a break: ${s.type.name}`;
  if (s.kind === "paused") return timer.stopped ? "Stopped" : "Paused";
  if (s.kind === "away") return "Away";
  const what = settings.types.length > 1 ? s.next.name : "break";
  return `Next ${what} in ${String(s.minutesLeft)} min`;
}

function choices(
  type: BreakType,
  title: string,
  key: "workMinutes" | "breakMinutes",
  options: number[],
): MenuItemConstructorOptions {
  const current = type[key];
  return {
    label: `${title}: ${lengthText(current)}`,
    submenu: [...new Set([...options, current])]
      .sort((a, b) => a - b)
      .map((o) => ({
        label: lengthText(o),
        type: "radio",
        checked: o === current,
        click: () => {
          const next = settingsAfter(settings, {
            kind: "type",
            id: type.id,
            key,
            value: String(o),
          });
          if (next) writeSettings(next);
          trayLabel = "";
          refreshTray();
        },
      })),
  };
}

/** The tray's lengths for every break type: inline for one type, a submenu each for several. */
function typeMenus(): MenuItemConstructorOptions[] {
  const lengths = (t: BreakType): MenuItemConstructorOptions[] => [
    choices(t, "Work", "workMinutes", [20, 25, 30, 45, 50, 60, 90]),
    choices(t, "Break", "breakMinutes", [0.5, 1, 2, 3, 5, 10, 15]),
  ];
  const [only, ...more] = settings.types;
  if (only && more.length === 0) return lengths(only);
  return settings.types.map((t) => ({ label: t.name, submenu: lengths(t) }));
}

function breakNowItem(): MenuItemConstructorOptions {
  const start = (id?: string) => () => {
    apply(timer.startBreak(now(), id));
  };
  return settings.types.length > 1
    ? {
        label: "Break now",
        submenu: settings.types.map((t) => ({
          label: t.name,
          click: start(t.id),
        })),
      }
    : { label: "Break now", click: start() };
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
  const text = JSON.stringify({ ...doc, at: 0 });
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

/** A settings change sent by the board: kept only when it passes the same checks as the file, else ignored. */
function changeSettings(command: Command): void {
  const next = settingsAfter(settings, command);
  if (next) writeSettings(next);
  else log(`setting-refused\t${command.kind}`);
}

/** A command from the board's desktop app (or the command line), handed over by a second launch. */
function run(command: Command): void {
  log(`command\t${JSON.stringify(command)}`);
  if (command.kind === "now") apply(timer.startBreak(now(), command.type));
  else if (command.kind === "pause")
    timer.pause(now(), command.minutes * 60_000);
  else if (command.kind === "resume") timer.reset(now());
  else if (command.kind !== "login") changeSettings(command);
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
      breakNowItem(),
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
      ...typeMenus(),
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

/** Puts `win` over all of `display`, in place: simple fullscreen on macOS (native fullscreen opens a Space of its own,
    with an animation), fullscreen elsewhere. */
function fillDisplay(win: BrowserWindow, display: Electron.Display): void {
  if (process.platform === "darwin") {
    win.setSimpleFullScreen(false);
    win.setBounds(display.bounds);
    win.setSimpleFullScreen(true);
  } else {
    win.setBounds(display.bounds);
    win.setFullScreen(false);
    win.setFullScreen(true);
  }
}

function coverDisplay(
  display: Electron.Display,
  preload?: string,
): BrowserWindow {
  const win = new BrowserWindow({
    // resizable stays on: X11 window managers refuse fullscreen to a fixed-size window (it then stops 1px short)
    ...display.bounds,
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
  keepOnTop(win);
  win.webContents.on("before-input-event", onKey);
  // Alt+F4 and the like must not end a break; only the timer, the buttons, the page or the escape shortcut do.
  win.on("close", (e) => {
    if (!quitting && isCover(win)) e.preventDefault();
  });
  // Hiding or minimizing a cover (Mission Control, a window manager's shortcut) brings it straight back.
  win.on("hide", () => {
    restoreCover(win);
  });
  win.on("minimize", () => {
    restoreCover(win);
  });
  holdCover(win);
  return win;
}

const isCover = (win: BrowserWindow): boolean =>
  [...(overlay?.covers.values() ?? [])].includes(win);

/** Shown, not minimized and on top again, when it is still one of the break's covers. */
function restoreCover(win: BrowserWindow): void {
  if (win.isDestroyed() || !isCover(win)) return;
  if (win.isMinimized()) win.restore();
  if (!win.isVisible()) win.showInactive();
  if (!win.isAlwaysOnTop()) keepOnTop(win);
}

/** Shows a new cover over its display. After show: on X11 a fullscreen set before the window is mapped can be
    ignored. */
function enterCover(win: BrowserWindow): void {
  win.showInactive();
  if (process.platform === "darwin") win.setSimpleFullScreen(true);
  else win.setFullScreen(true);
}

/** True when `win` covers exactly all of `display` (1px short shows the desktop). */
function fills(win: BrowserWindow, display: Electron.Display): boolean {
  const b = win.getBounds(),
    d = display.bounds;
  return (
    b.x === d.x && b.y === d.y && b.width === d.width && b.height === d.height
  );
}

/** Above every window, on every Space and desktop, full-screen apps' too. */
function keepOnTop(win: BrowserWindow): void {
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}

/** The window manager (a late X11 one, macOS's Spaces and Mission Control) may ignore or undo a cover's fullscreen,
    always-on-top or place: re-ask while the window is in the overlay. Always-on-top and showing are re-asked whenever
    lost; a re-fill flashes, so each window gets COVER_RETRIES of them, against the display it covers now. Bounds must
    match exactly (1px short shows the desktop). */
function holdCover(win: BrowserWindow): void {
  let refills = 0;
  const timer = setInterval(() => {
    if (win.isDestroyed() || !overlay || !isCover(win)) {
      clearInterval(timer);
      return;
    }
    restoreCover(win);
    const displayId = [...overlay.covers].find(([, w]) => w === win)?.[0];
    const display = screen.getAllDisplays().find((d) => d.id === displayId);
    if (!display) return;
    // the budget is for a window manager that keeps undoing the cover; one put back in place earns it all back
    if (fills(win, display)) {
      refills = 0;
      return;
    }
    refills += 1;
    if (refills > COVER_RETRIES) {
      if (refills === COVER_RETRIES + 1)
        log(
          `cover-lost\t${JSON.stringify(win.getBounds())}\t${JSON.stringify(display.bounds)}`,
        );
      return;
    }
    fillDisplay(win, display);
  }, COVER_RETRY_MS);
}

/** A display plugged in, unplugged or changed during a break: every display has its cover, each over all of it. The
    cover holding the board and the bar moves to the main display when its own display goes away. */
function coverEveryDisplay(): void {
  const o = overlay;
  if (!o) return;
  const displays = screen.getAllDisplays();
  const drop = (id: number): void => {
    const win = o.covers.get(id);
    o.covers.delete(id);
    if (win && !win.isDestroyed()) win.destroy();
  };
  for (const [id, win] of o.covers) {
    if (displays.some((d) => d.id === id)) continue;
    if (win !== o.bar) {
      drop(id);
      continue;
    }
    const primary = screen.getPrimaryDisplay();
    o.covers.delete(id);
    drop(primary.id);
    o.covers.set(primary.id, o.bar);
  }
  for (const display of displays) {
    const win = o.covers.get(display.id);
    // a cover already there is kept in place by holdCover, which limits how often it re-fills (each one flashes)
    if (win && !win.isDestroyed()) continue;
    const cover = coverDisplay(display);
    void cover.loadURL("about:blank");
    o.covers.set(display.id, cover);
    enterCover(cover);
  }
}

/** Sign-in may hand focus to the system's own dialogs (a passkey, Windows Hello): while a sign-in popup is open or
    the board view is on a sign-in page, focus is left where it went. */
function signingIn(o: Overlay): boolean {
  const contents = o.board.webContents;
  return (
    BrowserWindow.getAllWindows().some(
      (w) => w.getParentWindow() === o.bar && !w.isDestroyed(),
    ) ||
    (!contents.isDestroyed() && isSignInPage(contents.getURL(), o.url))
  );
}

/** Focus left the break (Mission Control, a click on another display, ⌘Tab): take it back, so typing still goes to
    the break page and no other app's window can be used. Sign-in popups are ours, so they keep it. */
function holdFocus(): void {
  setTimeout(() => {
    if (!overlay || BrowserWindow.getFocusedWindow() || signingIn(overlay))
      return;
    for (const win of overlay.covers.values()) {
      restoreCover(win);
      if (!win.isDestroyed()) win.moveTop();
    }
    if (process.platform === "darwin") app.focus({ steal: true });
    if (!overlay.bar.isDestroyed()) overlay.bar.focus();
    if (!overlay.board.webContents.isDestroyed())
      overlay.board.webContents.focus();
  }, 50);
}

function boardView(win: BrowserWindow, url: string): WebContentsView {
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
  if (url) void contents.loadURL(url);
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
  if (!shouldGoHome(contents.getURL(), overlay.url, overlay.homeRedirects))
    return;
  overlay.homeRedirects += 1;
  log(`redirect-home\t${contents.getURL()}`);
  void contents.loadURL(overlay.url);
}

function openOverlay(type: BreakType): void {
  if (overlay) return;
  const primary = screen.getPrimaryDisplay();
  const host = coverDisplay(primary, path.join(__dirname, "bar-preload.cjs"));
  const url = type.url || settings.url;
  const board = boardView(host, url);
  host.contentView.addChildView(board);
  layoutBoard(host, board);
  host.on("resize", () => {
    layoutBoard(host, board);
  });
  // the first tick goes out before bar.html has loaded
  host.webContents.on("did-finish-load", () => {
    if (barState) host.webContents.send("bar-state", barState);
  });
  void host.loadFile(path.join(__dirname, "bar.html"));
  overlay = {
    covers: new Map([[primary.id, host]]),
    bar: host,
    board,
    url,
    type,
    homeRedirects: 0,
  };
  enterCover(host);
  // every other display: the same path that covers a display plugged in during the break
  coverEveryDisplay();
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

function showTick(secondsLeft: number, skipInSeconds: number | null): void {
  if (!overlay) return;
  const { type } = overlay;
  barState = {
    name: type.name,
    secondsLeft,
    skipInSeconds,
    postponeMinutes: type.postponeMinutes,
    postponesLeft: timer.stopped ? 0 : timer.postponesLeft(type, now()),
    maxPostpones: type.maxPostpones,
  };
  if (!overlay.bar.isDestroyed())
    overlay.bar.webContents.send("bar-state", barState);
  toFrames(
    overlay.board.webContents,
    `window.dispatchEvent(new CustomEvent('lifeboardbreaktick', { detail: ${String(secondsLeft)} }))`,
  );
}

function closeOverlay(reason: EndReason, type: BreakType): void {
  if (!overlay) return;
  const windows = [...overlay.covers.values()];
  const { board } = overlay;
  overlay = null;
  barState = null;
  globalShortcut.unregister(escapeAccelerator(process.platform));
  // lifeboardbreaktype goes first, so a board that logs the end knows which type it was; older boards ignore it
  const typeDetail = JSON.stringify({ id: type.id, name: type.name });
  toFrames(
    board.webContents,
    `window.dispatchEvent(new CustomEvent('lifeboardbreaktype', { detail: ${typeDetail} })); window.dispatchEvent(new CustomEvent('lifeboardbreakend', { detail: ${JSON.stringify(reason)} }))`,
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
  log(`${reason}\t${type.id}`);
}

// MARK: messages from the page and the bar

function fromOverlay(sender: WebContents, part: "board" | "bar"): boolean {
  if (!overlay) return false;
  return part === "board"
    ? sender === overlay.board.webContents
    : sender === overlay.bar.webContents;
}

// Skip and done end a break only once Skip has unlocked, and never for a type that can't be skipped.
ipcMain.on("lifeboard-break", (event, message: unknown) => {
  if (!fromOverlay(event.sender, "board")) return;
  if (message === "skip") apply(timer.skip("skip-page", now()));
  else if (message === "done") apply(timer.skip("done-page", now()));
  else if (message === "postpone") apply(timer.postpone(now()));
});

ipcMain.on("lifeboard-bar", (event, message: unknown) => {
  if (!fromOverlay(event.sender, "bar")) return;
  if (message === "skip") apply(timer.skip("skip", now()));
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
    screen.on("display-added", coverEveryDisplay);
    screen.on("display-removed", coverEveryDisplay);
    screen.on("display-metrics-changed", coverEveryDisplay);
    app.on("browser-window-blur", holdFocus);
    if (process.platform === "darwin") app.on("did-resign-active", holdFocus);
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
