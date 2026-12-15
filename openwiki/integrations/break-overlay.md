---
type: Integration
title: Break overlay app
description: The Electron tray app (macOS, Windows, Linux) that covers every screen with the board during timed breaks, its timer and settings, the page bridge and events, and how skipped breaks feed the game.
tags: [break, electron, tray, webview, integration]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-13T21:23:12.556Z
sources:
  - id: openwiki-source-4cec198464310a6af39598c8
    resource: repo://break/desktop/build.ts
  - id: openwiki-source-3f4026eb864d866d2a5a2ce5
    resource: repo://break/desktop/install.ts
  - id: openwiki-source-2d695710e1d66bb41bd59dd7
    resource: repo://break/desktop/src/bridge-preload.ts
  - id: openwiki-source-08e31b0a95cf33fb2c6632ff
    resource: repo://break/desktop/src/control.ts
  - id: openwiki-source-749b219944ecb972e6a89ec0
    resource: repo://break/desktop/src/main.ts
  - id: openwiki-source-9f132998a4c16bb97e62a3c2
    resource: repo://break/desktop/src/rules.ts
  - id: openwiki-source-49d0edb9d6a23caaa4078543
    resource: repo://break/desktop/src/settings.ts
  - id: openwiki-source-070258ef8a3e78cd911ed75c
    resource: repo://break/desktop/src/timer.ts
  - id: openwiki-source-e2b54b1cf8eab0d11416762b
    resource: repo://src/packages/ui/boot.ts
  - id: openwiki-source-6cd1f358e4b527ced9a43d84
    resource: repo://src/packages/ui/game/game.ts
generated: { by: "claude-code", at: "2026-12-13T21:23:12.556Z" }
---

# Break overlay app

`break/desktop/` holds Lifeboard Break, a TypeScript Electron tray app (macOS menu bar, Windows and Linux tray) that, on a work/break timer, covers all screens with the board. It is the one part of the repo outside the web page, and it replaced an earlier Swift menu-bar app. It talks to the page only through a small JavaScript bridge and two DOM events ([Board UI](../architecture/board-ui.md)). The agent skill `break-setup` installs and configures it.

## Build, run and install

| Command | Does |
|---|---|
| `pnpm break:build` | `break/desktop/build.ts` bundles `src/main.ts` and the two sandboxed preloads (Node, CommonJS) and the bar page (browser) into `break/out/desktop/`, with the placeholder page and tray icons |
| `pnpm break [--now]` | builds, then runs the app with Electron (`--now` starts a break at once) |
| `pnpm break:install [--uninstall]` | builds, starts the app, and registers it to start at login per platform (a LaunchAgent with label `com.lifeboard.break` on macOS, which restarts Break after a crash but not after a clean exit and replaces the retired Swift app and imports its `defaults` once; an autostart `.desktop` file on Linux; a login entry on Windows). It runs from this clone, so the clone must stay where it is |
| `pnpm test:break` | `tests/e2e/break-overlay.sh` drives the real app under Xvfb, openbox and xdotool on Linux |

## Timer and overlay

The pure timer (`src/timer.ts`) takes `now` on every call and returns effects (`start`, `end`, `tick`) that the shell in `src/main.ts` carries out, so its rules are unit-tested without Electron or a clock.

- **Work timer.** `nextBreak` is set `workMinutes` ahead and reset after any break ends, after a pause, and after idle time at least a break long (no input), since time away counts as a break. While the machine is asleep or locked (`awaySince` set) no break starts. On return, `afterAway` decides: away at least a break long resets the work timer, a shorter absence shifts the timers forward, and an absence of 30 seconds or more during a break ends it. A gap of over 5 seconds between ticks is treated as a suspend.
- **Break.** At zero the app opens one borderless full-screen window per display at screen-saver level on all workspaces; the primary one carries a bar page (countdown, a Skip button disabled for `skipDelaySeconds`, a Postpone button) over a web view of the board. Postponing delays the next break by `postponeMinutes` and is allowed `maxPostpones` times per work period. Tray entries start a break, reset or pause the timer, choose work and break lengths, and Stop or Start the timer (there is no Quit: a stop is a pause with no end, lasting until Start or a restart, and the icon stays up); the other settings (postpone length and count, skip delay, page) are set in the board's Settings → Break, which sends them to the running app as `--set=key=value` commands (`src/control.ts`). The escape chord ends a break: ⌃⌥⌘B on macOS, Ctrl+Alt+Shift+B elsewhere (`src/rules.ts`).
- **Page shown.** The overlay loads the `url` setting, normally the lifeboard artifact URL; when empty it shows the bundled `placeholder.html`. After a sign-in lands elsewhere on the same host, the view is sent back to the board at most twice per break, and Electron's tokens are stripped from the user agent so sign-in pages treat the view as plain Chrome. On Linux the app forces XWayland, since Wayland lets no app place windows or stay on top.

## Settings

Settings are a JSON file, `settings.json`, in the app's data folder (`LIFEBOARD_BREAK_HOME`, else a `LifeboardBreak` folder under the OS app-data directory). A missing file, missing key or bad value falls back to that key's default (`src/settings.ts`, zod `catch`).

| Key | Default |
|---|---|
| `workMinutes` | 50 |
| `breakMinutes` | 5 |
| `postponeMinutes` | 5 |
| `maxPostpones` | 2 |
| `skipDelaySeconds` | 15 |
| `url` | empty (placeholder page); otherwise an http(s) URL |

Each break end also appends a line to `log.tsv` in the same folder.

## Control from the board

`src/control.ts` is the one protocol between Break and the board. A second launch of Break with `--now`, `--pause=N`, `--resume`, `--login=on|off` or `--set=key=value` hands the command to the running app and quits; Break checks a sent setting the same way it checks the file and ignores a bad one. Break writes `status.json` in its data folder on every change and at least every 30 seconds, so a stale file means it is not running. Start at login is read and toggled in place in the platform's login entry (`src/login.ts`), which keeps the entry so turning it back on needs no reinstall.

In the board's desktop app with full access, Settings → Break (`ui/shared/break-app.ts`, parsing in `ui/break-status.ts`) reads that file and sends those commands. Elsewhere it shows only the last break the board logged.

## Page bridge

A sandboxed preload (`src/bridge-preload.ts`) runs in every frame of the break page and exposes `window.lifeboardBreak` with `skip()`, `postpone()` and `done()` (each sends an IPC message to the main process). The main process dispatches a `lifeboardbreaktick` event each second with the seconds remaining, and `lifeboardbreakend` with the reason (`skip`, `skip-page`, `escape`, `postpone`, `done`, `done-page`, `away`). It delays teardown of the board view by five seconds (`PAGE_GRACE_MS`) so the page can save the end event first.

## How the board uses it

`ui/boot.ts` (`listenForBreakEnds`) does nothing unless `window.lifeboardBreak` exists, so the board runs normally in any browser. When present, each `lifeboardbreakend` is mapped to a label (`skip` for skip, skip-page and escape; `done`; or `postpone`) and, once the store is ready, written as a `logs` document of kind `break` for that day ([Data layer](../architecture/data-layer.md)).

The game reads only the skips: `ui/game/game.ts` collects the dates of `break` logs labeled `skip` and passes them, with an optional `checks/break_rules` `skipCost`, into `deriveGame`. Each skipped break costs `RULES.breaks.skipCost` growth points, never dropping below the current phase ([Game derivation](../game/game-derivation.md), [SPEC.md](../../SPEC.md)).

## Extension notes

- A new break signal goes through the same pair: a reason in `EndReason` (`timer.ts`), and a label mapping in `listenForBreakEnds`.
- Timer, settings and shortcut rules are covered by Vitest in `break/desktop/tests/`; the real app is driven by `pnpm test:break`, a `pnpm verify` row on Linux ([Verification and CI](../operations/verification-and-ci.md)).
