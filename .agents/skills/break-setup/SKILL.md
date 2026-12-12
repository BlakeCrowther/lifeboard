---
name: break-setup
description: Install, configure, or uninstall Lifeboard Break, the tray/menu-bar app that covers every screen with your board during timed breaks, on Linux, Windows or macOS. Use to set it up on a computer, change work/break lengths, postpone/skip rules or the board's URL, or remove it. Safe to run again any time to change settings.
---

# Lifeboard Break setup

App source: `break/desktop/` (Electron, TypeScript; timer rules in `src/timer.ts`). Runs on Linux (X11/XWayland), Windows and macOS.

It runs from this clone (node_modules' Electron), so it needs `pnpm bootstrap` first and the clone must stay where it is.

## 1. Ask what to change

Show current values, then ask only about what the user wants to change. The settings file:

| OS      | settings.json and log.tsv live in               |
| ------- | ----------------------------------------------- |
| Linux   | `~/.config/LifeboardBreak/`                     |
| macOS   | `~/Library/Application Support/LifeboardBreak/` |
| Windows | `%APPDATA%\LifeboardBreak\`                     |

```bash
cat ~/.config/LifeboardBreak/settings.json 2>/dev/null || echo "(all defaults)"
```

| key              | type    | default | meaning                                                                                                 |
| ---------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------- |
| workMinutes      | number  | 50      | work time between breaks                                                                                |
| breakMinutes     | number  | 5       | break length; this long idle also resets the work timer                                                 |
| postponeMinutes  | number  | 5       | "N more min" button                                                                                     |
| maxPostpones     | integer | 2       | postpones per break cycle                                                                               |
| skipDelaySeconds | number  | 15      | Skip stays disabled this long                                                                           |
| url              | string  | ""      | page shown; empty = bundled placeholder. Lifeboard = the user's own live lifeboard artifact (see below) |

A missing key or a bad value falls back to its default (`src/settings.ts`). The running app re-reads the file within 2 s, so there is no restart. Every key can also be changed from the board (Settings → Break, with the board's desktop app) and the lengths from the tray menu; both write this same file, and there is no "open settings file" item in the tray.

Finding the url: never hardcode one in this repo. Run Artifact `list` and pick the user's live lifeboard (usually the pinned one titled "lifeboard"); confirm with the user. Before choosing, check it is not a mock/test build: read its `index.html` and reject it if it loads `dist/fake-db.js`/`mockdata.js` (those have no live db, so skips would not be saved).

### Skip penalty (lives in the lifeboard db, not on this computer)

The page logs every break end to `logs` (`kind: 'break'`, `label: skip|done|postpone`). Each skip costs Growth in the Ecosystem (never below the current phase) and the fish sulk for the rest of that day. Ask what a skip should cost; suggest these:

- 0: free, the fish still sulk
- 5 (default): about half a good day's growth
- 10: about a full day's growth

Write it with ArtifactData `set` on the user's live lifeboard: collection `checks`, doc `break_rules`, data `{ "value": { "skipCost": <n> }, "updated_at": <ms now> }`. Deleting the doc falls back to `RULES.breaks.skipCost` in `src/packages/game/lib/rules.ts`. The fish only show with the Ecosystem on (display menu, or `#eco` on the link).

## 2. Apply

Write the keys being changed into settings.json, keeping the others (create the folder if missing):

```json
{ "workMinutes": 45, "url": "https://claude.ai/artifact/<id>" }
```

## 3. Install / update / uninstall

```bash
pnpm bootstrap            # once per clone: installs Electron
pnpm break:install        # build, start now, and start at login
pnpm break:install --uninstall   # stop it and remove the login entry (settings kept)
```

Re-run `pnpm break:install` after pulling changes to `break/desktop/`. On a Mac that had the retired Swift app, the first install stops it, deletes `~/Applications/LifeboardBreak.app`, takes over its LaunchAgent (`com.lifeboard.break`) and copies its `defaults` (board url, lengths) into settings.json when no settings.json exists yet. Check the printed "imported" line, or the file, after. Start at login is a `~/.config/autostart/lifeboard-break.desktop` file on Linux, a LaunchAgent on macOS and an `HKCU\...\Run` value on Windows.

Try it without installing: `pnpm break --now` (starts a break at once). With the app already running, a second `pnpm break --now` starts a break in the running app.

The tray has no Quit, so the icon stays up. Stop holds all breaks (⏹ beside the icon on macOS) until Start, the next login or a restart of Break; `pnpm break:install --uninstall` removes it. On macOS the LaunchAgent restarts Break after a crash (`KeepAlive` with `SuccessfulExit` false), never after a clean exit.

### From the board

The board's Settings → Break shows what Break is doing and has Start, Break now, Pause 1 hour, Resume and a Start at login switch. Only the board's desktop app (README "Install as a desktop app") can reach Break: it asks once for full access, reads `status.json` in the settings folder (Break rewrites it every 30 s and on every change; older than 90 s means Break is off) and sends commands as a second launch of Break (`--now`, `--pause=60`, `--resume`, `--login=on|off`; `break/desktop/src/control.ts`). Start goes through the LaunchAgent on macOS (`launchctl kickstart`) and a detached launch elsewhere, so Break outlives the board's window. The board's artifact needs the `desktop` capability declared for this (lifeboard-setup, publishing). In a browser or on a phone the section shows the last break the board logged.

The Start at login switch keeps the login entry and turns it off in place: `RunAtLoad` and `KeepAlive` on macOS, `Hidden=true` on Linux, the Run value removed on Windows. `break:install` turns it back on.

### Linux notes

- Needs a tray host to show the 🐟 menu (KDE, XFCE, Cinnamon have one; GNOME needs the AppIndicator extension). Without one the app still runs breaks; change settings in the file.
- The app runs under X11/XWayland on purpose (Wayland lets no app cover every screen or stay on top).
- Ubuntu 23.10+ blocks Electron's sandbox; `break:install` prints the one-time `chown`/`chmod` of `chrome-sandbox` that fixes it.

## 4. First run with the lifeboard URL

Start a break from the tray menu → Break now (or `pnpm break --now`). claude.ai asks for sign-in once inside the overlay (Google popup works); cookies persist after that. Escape hatch during any break: ⌃⌥⌘B on macOS, Ctrl+Alt+Shift+B on Linux and Windows.

## Troubleshooting

- Log: `log.tsv` in the settings folder (start, break ends, `nav`/`redirect-home` lines).
- Grey screen after sign-in: the app redirects back to `url` at most twice per break; check the log for where it landed.
- Checks: `pnpm test` runs the timer's unit tests anywhere; `pnpm test:break` runs the whole app on Linux in Xvfb (needs `xvfb openbox xdotool`).
