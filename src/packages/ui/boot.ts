/* Starts the board: mode, events, the game hooks, the db store and the live calendar. Entry point. */
import { objectOf, textOf } from "./shared/format.ts";
import { listenForEvents } from "./app/events.ts";
import { readHash } from "./app/navigation.ts";
import { registerRenderer } from "./app/render.ts";
import { isGameLink, loadGameModulesOnce } from "./game/game.ts";
import { startCalendar } from "./shared/calendar-watch.ts";
import { clock } from "./shared/clock.ts";
import {
  recordCommitments,
  seedStarterTasks,
  spawnMissingSuccessors,
} from "./shared/commitments.ts";
import { ecosystemLink, gameOn } from "./shared/prefs.ts";
import {
  applyTheme,
  currentTheme,
  refreshThemeChrome,
} from "./shared/theme.ts";
import { render, scheduleRender } from "./shared/redraw.ts";
import { followDevice } from "./shared/board-time.ts";
import { captureProblems } from "./shared/debug-log.ts";
import { refreshBoard } from "./shared/refresh.ts";
import { freezeClosedDays } from "./shared/rings.ts";
import { store } from "./shared/state.ts";

declare global {
  interface Window {
    /** injected by the break overlay app (break/) */
    lifeboardBreak?: unknown;
  }
}

/* Break overlay (break/ app): it injects window.lifeboardBreak and fires lifeboardbreakend with how the break ended,
   just after lifeboardbreaktype with the break type's name, which the log row keeps as break_type.
   Each end is logged (logs kind 'break'); skips cost growth in the game (RULES.breaks, checks/break_rules). */
function listenForBreakEnds(): void {
  if (!window.lifeboardBreak) return;
  // Break sends the break's type just before its end; an older Break sends no type.
  let type: string | null = null;
  window.addEventListener("lifeboardbreaktype", (e) => {
    type =
      textOf(objectOf((e as CustomEvent<unknown>).detail)?.["name"]) || null;
  });
  window.addEventListener("lifeboardbreakend", (e) => {
    const breakType = type;
    type = null;
    const how = textOf((e as CustomEvent<unknown>).detail);
    const label = ["skip", "skip-page", "escape"].includes(how)
      ? "skip"
      : how.startsWith("done")
        ? "done"
        : how === "postpone"
          ? "postpone"
          : null;
    if (!label || !store.ready) return;
    store
      .create("logs", {
        kind: "break",
        label,
        value: how,
        date: clock.today,
        ...(breakType ? { break_type: breakType } : {}),
      })
      .catch((err: unknown) => {
        console.warn("[break] log failed", err);
      });
  });
}

export function bootBoard(): void {
  captureProblems();
  registerRenderer();
  listenForEvents();
  try {
    const mode = localStorage.getItem("lb-theme");
    if (mode === "dark" || mode === "light")
      document.documentElement.dataset["theme"] = mode;
  } catch {
    /* ignore */
  }
  applyTheme(currentTheme().id);
  matchMedia("(prefers-color-scheme: dark)").addEventListener(
    "change",
    refreshThemeChrome,
  );
  ecosystemLink.forced = isGameLink(location.href);
  readHash();
  if (gameOn()) void loadGameModulesOnce();
  store.start(() => {
    refreshBoard();
    if (store.state.status === "ready") {
      /* starter tasks look for an empty board, so they go before this page writes its zone. Board time goes before
         freezing: its write re-enters here with the new zone, so a device that moved west doesn't freeze a day that is
         still today where it is. */
      seedStarterTasks();
      followDevice();
      spawnMissingSuccessors();
      recordCommitments();
      freezeClosedDays();
    }
    scheduleRender();
  });
  render();
  void startCalendar();
  listenForBreakEnds();
}
