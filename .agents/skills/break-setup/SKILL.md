---
name: break-setup
description: Install, configure, or uninstall Lifeboard Break, the tray/menu-bar app that covers every screen with your board during timed breaks, on Linux, Windows or macOS. Use to set it up on a computer, choose which breaks to take (break types such as a 30-second break that can't be skipped), change their lengths, postpone/skip rules or the board's URL, or remove it. Safe to run again any time to change settings.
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

Break takes one or more **break types**, each with its own countdown. On a first setup, ask which breaks the person wants, for example:

- the default, one 5-minute break every 50 minutes (what they get if they choose nothing)
- a very short break that can't be skipped, such as 30 seconds every 20 minutes, to look away from the screen
- a long break, such as 15 minutes every 90 minutes

Every type covers every screen the same way and blocks the computer until it ends; a type with `"skip": "never"` has no Skip button. When two types come due together the longer one runs and counts for the shorter one too. Being idle for a type's break length resets that type's countdown.

Settings file:

| key   | type   | default | meaning                                                                                                 |
| ----- | ------ | ------- | ------------------------------------------------------------------------------------------------------- |
| url   | string | ""      | page shown; empty = bundled placeholder. Lifeboard = the user's own live lifeboard artifact (see below) |
| types | list   | one     | the break types below; the first is what Break now starts                                               |

Each type:

| key             | type            | default | meaning                                                                   |
| --------------- | --------------- | ------- | ------------------------------------------------------------------------- |
| id              | string          |         | lowercase letters, digits and `-`; unique; never change it after setup    |
| name            | string          | Break   | shown on the bar during the break and in the board's log                  |
| workMinutes     | number          | 50      | work time between these breaks                                            |
| breakMinutes    | number          | 5       | break length (0.5 = 30 seconds); this long idle also resets the countdown |
| postponeMinutes | number          | 5       | "N more min" button                                                       |
| maxPostpones    | integer         | 2       | postpones per break; 0 hides the button                                   |
| skip            | number or never | 15      | seconds before Skip unlocks (0 = at once); `"never"`: no Skip             |
| url             | string          | ""      | this type's page; empty = the top-level url                               |

A file with no `types` (one from before break types: flat `workMinutes`, `breakMinutes`, `postponeMinutes`, `maxPostpones`, `skipDelaySeconds`) reads as one type named Break built from those keys, and the first change from the tray or the board writes it back as `types`. A missing key or a bad value falls back to its default, and a type with no usable id is dropped (`src/settings.ts`). The running app re-reads the file within 2 s, so there is no restart. Every setting can also be changed from the board (Settings → Break, with the board's desktop app) and the lengths from the tray menu; both write this same file, and there is no "open settings file" item in the tray.

The escape shortcut (below) still ends any break, even one with `"skip": "never"`: it is the way out if the overlay ever gets stuck, and the board logs it as a skip.

Finding the url: never hardcode one in this repo. Run Artifact `list` and pick the user's live lifeboard (usually the pinned one titled "lifeboard"); confirm with the user. Before choosing, check it is not a mock/test build: read its `index.html` and reject it if it loads `dist/fake-db.js`/`mockdata.js` (those have no live db, so skips would not be saved).

### Skip penalty (lives in the lifeboard db, not on this computer)

The page logs every break end to `logs` (`kind: 'break'`, `label: skip|done|postpone`, `break_type`: the type's name). Each skip costs Growth in the Ecosystem (never below the current phase) and the fish sulk for the rest of that day. Ask what a skip should cost; suggest these:

- 0: free, the fish still sulk
- 5 (default): about half a good day's growth
- 10: about a full day's growth

Write it with ArtifactData `set` on the user's live lifeboard: collection `checks`, doc `break_rules`, data `{ "value": { "skipCost": <n> }, "updated_at": <ms now> }`. Deleting the doc falls back to `RULES.breaks.skipCost` in `src/packages/game/lib/rules.ts`. The fish only show with the Ecosystem on (display menu, or `#eco` on the link).

## 2. Apply

Write settings.json with the types the person chose, keeping anything else they set (create the folder if missing). An older flat file becomes `types` here:

```json
{
  "url": "https://claude.ai/artifact/<id>",
  "types": [
    {
      "id": "break",
      "name": "Break",
      "workMinutes": 50,
      "breakMinutes": 5,
      "skip": 15
    },
    {
      "id": "eyes",
      "name": "Look away",
      "workMinutes": 20,
      "breakMinutes": 0.5,
      "skip": "never",
      "maxPostpones": 0
    }
  ]
}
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

The board's Settings → Break shows what Break is doing and has Start, Break now, Pause 1 hour, Resume and a Start at login switch, and edits, adds (Add a short break) and removes break types. Only the board's desktop app (README "Install as a desktop app") can reach Break: it asks once for full access, reads `status.json` in the settings folder (Break rewrites it every 30 s and on every change; older than 90 s means Break is off) and sends commands as a second launch of Break (`--now[=<type id>]`, `--pause=60`, `--resume`, `--login=on|off`, `--set=url=<page>`, `--type=<id>.<key>=<value>`, `--add-type`, `--remove-type=<id>`; `break/desktop/src/control.ts`). A Break from before break types shows its one set of lengths and asks for a break-setup run to get the rest. Start goes through the LaunchAgent on macOS (`launchctl kickstart`) and a detached launch elsewhere, so Break outlives the board's window. The board's artifact needs the `desktop` capability declared for this (lifeboard-setup, publishing). In a browser or on a phone the section shows the last break the board logged.

The Start at login switch keeps the login entry and turns it off in place: `RunAtLoad` and `KeepAlive` on macOS, `Hidden=true` on Linux, the Run value removed on Windows. `break:install` turns it back on.

### Several displays

Every display gets a cover, also one plugged in during a break (a display unplugged takes its cover with it, and the board's cover moves to the main display). A cover that is hidden, minimized, moved or dropped from the top is put back within a quarter second, and when focus leaves the break (Mission Control, ⌘Tab, a click on another display) Break takes it straight back. macOS still lets Mission Control open: no app can turn it off short of Apple's kiosk mode, which needs native fullscreen (a Space and an animation per display). The covers sit above every window and on every Space, so what Mission Control shows stays covered.

### Linux notes

- Needs a tray host to show the 🐟 menu (KDE, XFCE, Cinnamon have one; GNOME needs the AppIndicator extension). Without one the app still runs breaks; change settings in the file.
- The app runs under X11/XWayland on purpose (Wayland lets no app cover every screen or stay on top).
- Ubuntu 23.10+ blocks Electron's sandbox; `break:install` prints the one-time `chown`/`chmod` of `chrome-sandbox` that fixes it.

## 4. First run with the lifeboard URL

Start a break from the tray menu → Break now (or `pnpm break --now`; `--now=<type id>` for one type). claude.ai asks for sign-in once inside the overlay (Google popup works); cookies persist after that. Escape hatch during any break: ⌃⌥⌘B on macOS, Ctrl+Alt+Shift+B on Linux and Windows.

## Troubleshooting

- Log: `log.tsv` in the settings folder (start, break ends, `nav`/`redirect-home` lines).
- Grey screen after sign-in: the app redirects back to `url` at most twice per break; check the log for where it landed.
- Checks: `pnpm test` runs the timer's unit tests anywhere; `pnpm test:break` runs the whole app on Linux in Xvfb (needs `xvfb openbox xdotool`).
