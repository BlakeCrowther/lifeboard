/* Page events: every control carries data-act (clicks), data-form (submits) or a name the sheet watches. One listener
   per event type dispatches them. */
import { moveAlongTabs } from "./tab-keys.ts";
import { addMonths } from "../../dates/index.ts";
import type { LessonAction } from "../../game/index.ts";
import { BUY_LIST_TAGS } from "../../tasks/icons.ts";
import {
  logEvent,
  logHabit,
  startBreakTimer,
  unlogHabit,
} from "../actions/habit-actions.ts";
import {
  adjustSuggestion,
  carryAll,
  copyText,
  moveTask,
  sendToDuet,
  snooze,
  toggleTask,
} from "../actions/task-actions.ts";
import { loadGameModulesOnce, saveKeepsake } from "../game/game.ts";
import {
  closeResidentCard,
  openResidentCard,
  residentCardKey,
  saveResident,
} from "../game/resident-card.ts";
import {
  answerCurrentLesson,
  askClaudeAboutAnswer,
  checkLessonAnswer,
  decideLesson,
  closeLessons,
  lessonRun,
  nextLesson,
  openLessons,
  pickLessonChoice,
  togglePool,
} from "../game/lessons.ts";
import { loadedLessons } from "../grow/lessons-loader.ts";
import { loadedMemory } from "../grow/memory-loader.ts";
import { groceryListText, guessAisle } from "../list-kinds.ts";
import { recipeNeeds } from "../lists/view.ts";
import { isBuyListTag, isValidException } from "../board-model.ts";
import { suggestionTapLog } from "../suggestion-logs.ts";
import {
  dismissBoardTimeNotice,
  switchBoardTimeBack,
} from "../shared/board-time.ts";
import {
  VOICE_MAX,
  VOICE_PRESETS,
  parseVoiceStrings,
  resolveVoice,
  voiceStringsPrompt,
} from "../../themes/index.ts";
import { useSample } from "../shared/artifact-runtime.ts";
import { allowCalendar } from "../shared/calendar-watch.ts";
import { clock, habitWeekOf } from "../shared/clock.ts";
import { isDateString, plural } from "../shared/format.ts";
import { canShare, phoneLayout, reducedMotion } from "../shared/media.ts";
import {
  applyTheme,
  currentTheme,
  density,
  setDensity,
  setSound,
  soundOn,
} from "../shared/theme.ts";
import {
  devicePrefs,
  ecosystemLink,
  gameOn,
  saveBoardPrefs,
  saveDevicePrefs,
  isFoldOpen,
  setFoldOpen,
  setHardMode,
  setMode,
  setNamesAlways,
  setTips,
} from "../shared/prefs.ts";
import { render, renderPending, userBusy } from "../shared/redraw.ts";
import { freezeClosedDays } from "../shared/rings.ts";
import {
  model,
  profile,
  store,
  viewState,
  type Sheet,
} from "../shared/state.ts";
import { taskPrompt } from "../shared/task-row.ts";
import { toast } from "../shared/toast.ts";
import {
  deleteDoc,
  deleteTask,
  ruleDescription,
  runWrite,
} from "../shared/writes.ts";
import { chatTranscript } from "../sheet/chat.ts";
import {
  quickSync,
  readRule,
  syncRepeatFields,
} from "../sheet/repeat-fields.ts";
import { ruleForPreset } from "../repeat-presets.ts";
import {
  closeSheet,
  fabConfig,
  openSheet,
  renderSheet,
  submitSheet,
} from "../sheet/sheet.ts";
import {
  allowBreak,
  BREAK_SETUP_PROMPT,
  breakCommand,
  installBoardApp,
  refreshBreak,
  type BreakCommand,
} from "../shared/break-app.ts";
import type {
  SettingKey,
  TypeKey,
} from "../../../../break/desktop/src/control.ts";
import {
  applySettingsView,
  isSettingsPage,
  storedProfile,
  themeMakePrompt,
} from "../sheet/settings.ts";
import {
  blankSteps,
  proposeSteps,
  readSteps,
  snoozeSplit,
  splitSheet,
} from "../sheet/split.ts";
import { fillTask, keepTaskForm } from "../sheet/fill-task.ts";
import { toggleTip } from "../shared/tips.ts";
import { goToColumn, listenForBoard, toggleColumn } from "../today/board.ts";
import { shownDay } from "../today/week-rings.ts";
import { isDragging, listenForDrags } from "./drag.ts";
import { go, readHash } from "./navigation.ts";
import { onScroll } from "./render.ts";

const SHEET_KINDS: readonly string[] = [
  "task",
  "item",
  "goal",
  "habit",
  "log",
  "chat",
];
const isSheetKind = (k: string): k is Sheet["kind"] => SHEET_KINDS.includes(k);
const LESSON_ACTIONS: readonly string[] = [
  "advance",
  "wrong",
  "again",
  "drop",
  "skip",
  "flag",
];
const inputValue = (id: string): string =>
  (document.getElementById(id) as HTMLInputElement | null)?.value ?? "";
const focusFirst = (selector: string): void => {
  document.querySelector<HTMLElement>(selector)?.focus();
};

/** Opens or shuts a task in place: the row stays where it was on screen (a task shutting above it must not pull it
    up), and when its tray of actions opens below the fold, it scrolls just far enough to show it. */
function toggleTaskOpen(b: HTMLElement, id: string): void {
  const sel = `[data-act="expand"][data-id="${CSS.escape(id)}"]`,
    at = [...document.querySelectorAll(sel)].indexOf(b),
    top = b.getBoundingClientRect().top;
  viewState.expandedId = viewState.expandedId === id ? null : id;
  render();
  const now = document.querySelectorAll<HTMLElement>(sel)[at];
  if (!now) return;
  /* a row inside a box that scrolls on its own moves that box; otherwise the page */
  const shift = now.getBoundingClientRect().top - top,
    box = now.closest<HTMLElement>("[data-keep-scroll]");
  if (box && getComputedStyle(box).overflowY !== "visible")
    box.scrollTop += shift;
  else scrollBy(0, shift);
  now.parentElement?.querySelector(".tray")?.scrollIntoView({
    block: "nearest",
    behavior: reducedMotion.matches ? "auto" : "smooth",
  });
}

function onClick(e: MouseEvent): void {
  const target = e.target as Element | null;
  const b = target?.closest<HTMLElement>("[data-act]");
  if (!b) return;
  const act = b.dataset["act"] ?? "",
    id = b.dataset["id"] ?? "",
    val = b.dataset["val"] ?? "";
  const task = (): (typeof model.tasks)[number] | undefined =>
    model.tasks.find((x) => x.id === id);
  const suggestion = (): (typeof model.suggested)[number] | undefined =>
    model.suggested.find((x) => x.id === id);
  switch (act) {
    case "tab":
      if (viewState.tab === val)
        scrollTo({
          top: 0,
          behavior: reducedMotion.matches ? "auto" : "smooth",
        });
      else go(val);
      break;
    case "go":
      go(b.dataset["to"] ?? "today", b.dataset["anchor"]);
      break;
    case "chat": {
      const t = task();
      if (t) openSheet({ kind: "chat", taskId: t.id, messages: [] });
      break;
    }
    case "chat-copy": {
      const c = viewState.sheet,
        t = c && model.tasks.find((x) => x.id === c.taskId),
        messages = c?.messages ?? [];
      if (t)
        void copyText(
          taskPrompt(t, false) +
            (messages.length ? "\n\nSo far:\n" + chatTranscript(messages) : ""),
        ).then((ok) => {
          toast(
            ok
              ? "Copied. Paste it into a full Claude chat."
              : "Couldn’t copy here.",
          );
        });
      break;
    }
    case "claudecopy": {
      const t = task();
      if (t)
        void copyText(taskPrompt(t, false)).then((ok) => {
          toast(
            ok
              ? "Task prompt copied. Paste it into a new chat (⌘N)."
              : "Couldn’t copy the prompt here.",
          );
        });
      break;
    }
    case "menu":
      openSheet({ kind: "settings" });
      void refreshBreak();
      break;
    case "break-allow":
      void allowBreak();
      break;
    case "break-start":
    case "break-now":
    case "break-pause":
    case "break-resume":
      void breakCommand(act.slice("break-".length) as BreakCommand).then(
        breakProblem,
      );
      break;
    case "break-login":
      void breakCommand(val === "on" ? "login-on" : "login-off").then(
        breakProblem,
      );
      break;
    case "break-set": {
      const key = b.dataset["key"],
        type = b.dataset["type"];
      if (!key) break;
      void breakCommand(
        type
          ? { type, key: key as TypeKey, value: val }
          : { set: key as SettingKey, value: val },
      ).then(breakProblem);
      break;
    }
    case "break-add-type":
      void breakCommand("add-type").then(breakProblem);
      break;
    case "break-remove": {
      const type = b.dataset["type"];
      if (type) void breakCommand({ remove: type }).then(breakProblem);
      break;
    }
    case "break-install":
    case "break-open":
      void installBoardApp(act === "break-open");
      break;
    case "copy-break-prompt":
      void copyText(BREAK_SETUP_PROMPT).then((ok) => {
        toast(
          ok
            ? "Copied. Paste it into Claude Code in your board’s copy."
            : "Couldn’t copy here.",
        );
      });
      break;
    case "set-page":
      showSettingsPage(val);
      break;
    case "set-mode":
      setMode(val);
      saveBoardPrefs({ theme: val });
      render();
      break;
    case "set-eco":
      devicePrefs.eco = val === "on";
      ecosystemLink.forced = false;
      saveDevicePrefs();
      saveBoardPrefs({ eco: devicePrefs.eco });
      if (gameOn()) void loadGameModulesOnce();
      render();
      break;
    case "set-garden":
      devicePrefs.garden = val === "on";
      saveDevicePrefs();
      saveBoardPrefs({ garden: devicePrefs.garden });
      if (gameOn()) void loadGameModulesOnce();
      render();
      break;
    case "set-theme":
      applyTheme(val);
      saveBoardPrefs({ themeId: currentTheme().id });
      render();
      break;
    case "set-density":
      setDensity(val);
      saveBoardPrefs({ density: density() });
      render();
      break;
    case "set-sound":
      setSound(val === "on");
      saveBoardPrefs({ sound: soundOn() });
      render();
      break;
    case "set-tips":
      setTips(val === "on");
      render();
      break;
    case "set-names":
      setNamesAlways(val === "on");
      render();
      break;
    case "set-hard":
      setHardMode(val === "on");
      render();
      break;
    case "copy-theme-prompt": {
      void copyText(
        themeMakePrompt(viewState.themeBrief, currentTheme().name),
      ).then((ok) => {
        toast(
          ok
            ? "Copied. Paste it into Claude Code in your board’s copy."
            : "Couldn’t copy here.",
        );
      });
      break;
    }
    case "set-voice": {
      if (val === "theme") {
        saveVoice(null);
        break;
      }
      const p = VOICE_PRESETS.find((x) => x.key === val);
      if (p) saveVoice(p.tone);
      break;
    }
    case "set-task-voice":
      saveBoardPrefs({ taskVoice: val === "on" });
      render();
      break;
    case "set-speed-quick":
      saveBoardPrefs({ assistantQuick: val });
      render();
      break;
    case "set-speed-chat":
      saveBoardPrefs({ assistantChat: val });
      render();
      break;
    case "set-commit-lock":
      saveBoardPrefs({ commitLock: val === "end" ? "end" : Number(val) });
      render();
      break;
    case "tip":
      toggleTip(id);
      break;
    case "zone-back":
      switchBoardTimeBack();
      break;
    case "zone-ok":
      dismissBoardTimeNotice();
      freezeClosedDays();
      break;
    case "fold":
      setFoldOpen(
        b.dataset["key"] ?? "",
        b.getAttribute("aria-expanded") !== "true",
      );
      render();
      break;
    case "fab":
      if (store.state.status === "ready") openSheet(fabConfig().sheet);
      break;
    case "new-habit":
      openSheet({ kind: "habit" });
      break;
    case "edit-habit":
      if (model.habits.some((h) => h.id === id)) {
        viewState.viewingHabit = null;
        openSheet({ kind: "habit", id });
      }
      break;
    case "sheet-close":
      closeSheet();
      break;
    case "sheet-kind": {
      const f = document.querySelector<HTMLInputElement>(
        "#sheet [name=quick], #sheet [name=title], #sheet [name=name]",
      );
      if (isSheetKind(val))
        viewState.sheet = {
          kind: val,
          list: viewState.tab === "lists" ? viewState.listKey : "groceries",
          name: f ? f.value : "",
        };
      renderSheet();
      focusFirst("#sheet [autofocus]");
      break;
    }
    case "quick-date": {
      const i = document.getElementById("fDue") as HTMLInputElement | null;
      if (i) i.value = val;
      if (viewState.sheet?.touched) viewState.sheet.touched.due = true;
      quickSync(false);
      break;
    }
    case "q-keep": {
      const c = viewState.sheet;
      if (c?.kind !== "task" || !val) break;
      (c.kept ??= []).push(val);
      quickSync(true);
      focusFirst("#sheet [name=quick]");
      break;
    }
    case "q-fill": {
      const c = viewState.sheet;
      const form = document.querySelector<HTMLFormElement>("#sheet form");
      if (c?.kind !== "task" || c.id || !form) break;
      keepTaskForm(c, form);
      const text = (c.name ?? "").trim();
      if (!text) {
        focusFirst("#sheet [name=quick]");
        toast("Type what it is first");
        break;
      }
      void fillTask(c, text, renderSheet);
      break;
    }
    case "habit-hide": {
      const h = model.habits.find((x) => x.id === id);
      closeSheet();
      if (h)
        void runWrite(
          (rec) => store.patch("habits", id, { hidden: true }, rec),
          `Hid “${h.name}”. Unhide it at the bottom of Grow.`,
        );
      break;
    }
    case "habit-unhide": {
      const h = model.hiddenHabits.find((x) => x.id === id);
      if (h)
        void runWrite(
          (rec) => store.patch("habits", id, { hidden: false }, rec),
          `“${h.name}” is back`,
        );
      break;
    }
    case "habit-del": {
      const h = model.habits.find((x) => x.id === id);
      closeSheet();
      if (h)
        void deleteDoc("habits", id, `Removed “${h.name}” (sessions kept)`);
      break;
    }
    case "sheet-del": {
      const t = task();
      closeSheet();
      if (t) void deleteTask(id, `Deleted “${t.title}”`);
      break;
    }
    case "log-pick": {
      const picked = inputValue("logDate"),
        date =
          isDateString(picked) && picked <= clock.today ? picked : clock.today;
      let exception: { reason: string; evidence: string } | null = null;
      if (date < habitWeekOf(clock.today)) {
        exception = {
          reason: inputValue("exReason").trim(),
          evidence: inputValue("exEvidence").trim(),
        };
        if (!isValidException(exception)) {
          const short = exception.reason.length < 20;
          toast(
            short
              ? "Write a real reason (at least a sentence)."
              : "Add evidence: a link, photo or record.",
          );
          document.getElementById(short ? "exReason" : "exEvidence")?.focus();
          break;
        }
      }
      closeSheet();
      logHabit(id, date, exception);
      break;
    }
    case "toggle":
      toggleTask(id, b);
      break;
    case "expand":
      toggleTaskOpen(b, id);
      break;
    case "snooze":
      snooze(id, "day");
      break;
    case "snooze-week":
      snooze(id, "week");
      break;
    case "resched":
      if (val === "today" || val === "tomorrow" || val === "weekend")
        snooze(id, val);
      break;
    case "carry-all":
      carryAll();
      break;
    case "move":
      moveTask(id, Number(b.dataset["dir"]));
      break;
    case "edit":
      openSheet({ kind: "task", id });
      break;
    case "split": {
      const t = task();
      if (!t) break;
      viewState.expandedId = null;
      void proposeSteps(openSheet(splitSheet(t)), "", renderSheet);
      break;
    }
    case "split-adjust":
    case "split-more":
    case "split-drop":
    case "split-snooze": {
      const c = viewState.sheet;
      const form = document.querySelector<HTMLFormElement>("#sheet form");
      if ((c?.kind !== "split" && c?.kind !== "task") || !form) break;
      readSteps(c, form);
      if (c.kind === "task") keepTaskForm(c, form);
      const ask = inputValue("splitAsk").trim();
      if (act === "split-adjust") void proposeSteps(c, ask, renderSheet);
      else if (act === "split-snooze") {
        snoozeSplit(c);
        closeSheet();
      } else {
        const steps = (c.steps ??= []);
        if (act === "split-drop") steps.splice(Number(val), 1);
        /* a new task's first Break into steps: two empty steps to write */
        else if (!steps.length)
          steps.push(...blankSteps(inputValue("fDeadline") || null, 2));
        else
          steps.push({
            title: "",
            due: steps[steps.length - 1]?.due ?? clock.today,
            minutes: null,
          });
        renderSheet();
      }
      break;
    }
    case "duet": {
      const t = task();
      if (t) void sendToDuet(t);
      break;
    }
    case "sug-adjust":
      viewState.adjustingId = viewState.adjustingId === id ? null : id;
      render();
      if (viewState.adjustingId) document.getElementById("adj-" + id)?.focus();
      break;
    case "cal-allow":
      void allowCalendar();
      break;
    case "sug-keep": {
      const t = suggestion();
      if (t)
        void runWrite(
          (rec) => store.patch("tasks", id, { suggested: false }, rec),
          `Kept “${t.title}”`,
        );
      break;
    }
    case "sug-done": {
      const t = suggestion();
      if (t)
        void runWrite(
          (rec) =>
            store
              .patch(
                "tasks",
                id,
                { status: "done", completed_at: Date.now() },
                rec,
              )
              .then(() =>
                store.create(
                  "logs",
                  suggestionTapLog(
                    "done",
                    { id, title: t.title, origin_key: t.doc.origin_key },
                    clock.today,
                    profile.name || "The owner",
                  ),
                  rec,
                ),
              ),
          `Marked “${t.title}” done`,
        );
      break;
    }
    case "sug-drop": {
      const t = suggestion();
      if (t)
        void runWrite(
          (rec) =>
            store
              .remove("tasks", id, rec)
              .then(() =>
                store.create(
                  "logs",
                  suggestionTapLog(
                    "dropped",
                    { id, title: t.title, origin_key: t.doc.origin_key },
                    clock.today,
                    profile.name || "The owner",
                  ),
                  rec,
                ),
              ),
          `Dismissed “${t.title}”`,
        );
      break;
    }
    case "del": {
      const t = task();
      if (t) void deleteTask(id, `Deleted “${t.title}”`);
      break;
    }
    case "tomorrow":
      viewState.showTomorrow = !viewState.showTomorrow;
      render();
      break;
    /* a past day's ring shows that day in the Now column; its ring again, or today's, goes back to today */
    case "ring-day":
      viewState.ringDay =
        val === shownDay() || val === clock.today ? null : val;
      render();
      goToColumn("now");
      break;
    case "habits-all":
      setFoldOpen("habits:all", !isFoldOpen("habits:all", false));
      render();
      break;
    /* a section title in the ring card opens or folds that section */
    case "board-go":
      toggleColumn(val);
      render();
      break;
    case "exp":
      viewState.expanded[val] = !viewState.expanded[val];
      render();
      break;
    case "log":
      logHabit(id);
      break;
    case "habit-view":
      viewState.viewingHabit = id || null;
      viewState.animateHabitView = !!id;
      render();
      viewState.animateHabitView = false;
      break;
    case "unlog":
      unlogHabit(id);
      break;
    case "cal":
      viewState.calendarMonth = addMonths(
        viewState.calendarMonth,
        Number(b.dataset["dir"]),
      );
      viewState.calendarDay =
        viewState.calendarMonth.slice(0, 7) === clock.today.slice(0, 7)
          ? clock.today
          : viewState.calendarMonth;
      render();
      break;
    case "day":
      viewState.calendarDay = b.dataset["d"] ?? clock.today;
      if (
        viewState.calendarDay.slice(0, 7) !==
        viewState.calendarMonth.slice(0, 7)
      )
        viewState.calendarMonth = viewState.calendarDay.slice(0, 7) + "-01";
      render();
      break;
    case "list":
      viewState.listKey = val;
      viewState.expandedId = null;
      render();
      break;
    case "life":
      viewState.lifeArea = val;
      viewState.expandedId = null;
      render();
      break;
    case "grow":
      viewState.growView = val;
      render();
      break;
    case "groc-toggle": {
      const g = model.groceries.find((x) => x.id === id);
      if (g)
        void runWrite((rec) =>
          store.patch("groceries", id, { checked: !g.done }, rec),
        );
      break;
    }
    case "groc-copy":
      void copyText(groceryListText(model.groceries)).then((ok) => {
        toast(ok ? "Grocery list copied" : "Couldn’t copy here.");
      });
      break;
    case "groc-share": {
      const text = groceryListText(model.groceries);
      /* the share sheet (Messages, Notes, Reminders…) where the page may open one; else copy */
      if (canShare())
        void navigator
          .share({ title: "Groceries", text })
          .catch((e: unknown) => {
            if ((e as { name?: string }).name !== "AbortError")
              void copyText(text).then((ok) => {
                toast(
                  ok
                    ? "Sharing isn’t allowed here, so the list was copied"
                    : "Couldn’t share or copy here.",
                );
              });
          });
      else
        void copyText(text).then((ok) => {
          toast(
            ok
              ? "Grocery list copied. Paste it anywhere."
              : "Couldn’t copy here.",
          );
        });
      break;
    }
    case "groc-del":
      void deleteDoc("groceries", id, "Removed");
      break;
    case "groc-clear":
      void runWrite(
        (rec) =>
          Promise.all(
            model.groceries
              .filter((x) => x.done)
              .map((x) => store.remove("groceries", x.id, rec)),
          ),
        "Cleared the cart",
      );
      break;
    case "li-toggle": {
      const x = (model.listItemsByKey[viewState.listKey] ?? []).find(
        (y) => y.id === id,
      );
      if (x)
        void runWrite((rec) =>
          store.patch(
            "list_items",
            id,
            { status: x.done ? "want" : "done" },
            rec,
          ),
        );
      break;
    }
    case "li-edit":
      if (
        (model.listItemsByKey[viewState.listKey] ?? []).some((x) => x.id === id)
      )
        openSheet({ kind: "item", list: viewState.listKey, id });
      break;
    case "li-del":
      void deleteDoc("list_items", id, "Removed");
      break;
    case "wish-filter":
      viewState.wishFilter = val;
      render();
      break;
    case "wish-bought":
      void runWrite(
        (rec) => store.patch("buy_list_items", id, { status: "bought" }, rec),
        "Marked bought",
      );
      break;
    case "wish-drop":
      viewState.expandedId = null;
      void runWrite(
        (rec) => store.patch("buy_list_items", id, { status: "dropped" }, rec),
        "Dropped",
      );
      break;
    case "wish-back":
      void runWrite(
        (rec) => store.patch("buy_list_items", id, { status: "waiting" }, rec),
        "Back on the list",
      );
      break;
    case "wish-tag":
      if (isBuyListTag(val))
        void runWrite(
          (rec) =>
            store.patch(
              "buy_list_items",
              id,
              { tag: val, added_date: clock.today },
              rec,
            ),
          `Tagged ${BUY_LIST_TAGS[val].label}`,
        );
      break;
    case "wish-edit":
      if (model.buyListItems.some((w) => w.id === id))
        openSheet({ kind: "item", list: "wish", id });
      break;
    case "wish-del":
      viewState.expandedId = null;
      void deleteDoc("buy_list_items", id, "Deleted");
      break;
    case "recipe-add": {
      const r = model.recipes.find((x) => x.id === id);
      if (!r) break;
      const { missing } = recipeNeeds(r);
      void runWrite(
        (rec) =>
          Promise.all(
            missing.map((n) =>
              store.create(
                "groceries",
                {
                  name: n,
                  group_name: guessAisle(n),
                  checked: false,
                  sort_order: 9999,
                },
                rec,
              ),
            ),
          ),
        `Added ${plural(missing.length, "item")} to Groceries`,
      );
      break;
    }
    case "recipe-cooked": {
      const r = model.recipes.find((x) => x.id === id);
      if (r)
        void runWrite(
          (rec) =>
            store.patch(
              "recipes",
              id,
              r.cooked
                ? { status: "planned" }
                : { status: "archived", cooked_at: Date.now() },
              rec,
            ),
          r.cooked ? "Planned again" : "Cooked, archived",
        );
      break;
    }
    case "gift-toggle": {
      const g = model.giftIdeas.find((x) => x.id === id);
      if (g)
        void runWrite((rec) =>
          store.patch(
            "gift_ideas",
            id,
            { status: g.done ? "idea" : "given" },
            rec,
          ),
        );
      break;
    }
    case "gift-del":
      void deleteDoc("gift_ideas", id, "Removed");
      break;
    case "check": {
      const key = b.dataset["key"] ?? "",
        week = b.dataset["week"] ?? "",
        c = model.checks[key];
      const on = !!(c?.value && (!week || c.week === week));
      void runWrite((rec) =>
        store.put(
          "checks",
          key,
          { value: !on, updated_at: Date.now(), ...(week ? { week } : {}) },
          rec,
        ),
      );
      break;
    }
    case "script":
      viewState.showCallScript = !viewState.showCallScript;
      render();
      break;
    case "timer-len":
      viewState.breakTimer.minutes = Number(val);
      render();
      break;
    case "timer-start":
      startBreakTimer();
      break;
    case "timer-end":
      viewState.breakTimer.endsAt = null;
      viewState.breakTimer.message = "Ended early and logged.";
      logEvent(
        "break",
        "ended early",
        viewState.breakTimer.minutes,
        "Break logged",
      );
      render();
      break;
    case "timer-log":
      viewState.breakTimer.message = "Logged.";
      logEvent("break", "logged manually", null, "Break logged");
      break;
    case "part":
      logEvent("parts", val, null, "Checked in");
      break;
    case "blend":
      logEvent("blended", val, null);
      break;
    case "pet":
      viewState.petFilter = val;
      render();
      break;
    case "q-edit":
      viewState.editingQuarter = id;
      render();
      focusFirst('[data-form="q"] textarea');
      break;
    case "q-cancel":
      viewState.editingQuarter = null;
      render();
      break;
    case "keep-edit":
      viewState.editingKeepsake = id;
      render();
      focusFirst('[data-form="keep"] input');
      break;
    case "keep-cancel":
      viewState.editingKeepsake = null;
      render();
      break;
    case "coll":
      viewState.collectionView = val;
      render();
      break;
    case "les-open":
      openLessons();
      break;
    case "les-pool":
      togglePool();
      break;
    case "les-close":
      closeLessons();
      break;
    case "les-act":
      if (LESSON_ACTIONS.includes(val))
        void answerCurrentLesson(val as LessonAction | "flag");
      break;
    case "les-pick":
      pickLessonChoice(Number(val));
      break;
    case "les-decide":
      if (val === "advance" || val === "again") decideLesson(val);
      break;
    case "les-ask":
      void askClaudeAboutAnswer();
      break;
    case "les-next":
      nextLesson();
      break;
    case "resident":
      openResidentCard(id);
      break;
    case "resident-close":
      closeResidentCard();
      break;
    case "inspect":
      viewState.inspectedKeepsake = id || null;
      viewState.editingKeepsake = null;
      viewState.animateInspect = !!viewState.inspectedKeepsake;
      render();
      viewState.animateInspect = false;
      break;
    case "rec":
      viewState.recordsView = val;
      render();
      break;
    case "goal-done": {
      const g = model.goals.find((x) => x.id === id);
      if (g)
        void runWrite((rec) =>
          store.patch(
            "goals",
            id,
            { status: g.done ? "active" : "completed" },
            rec,
          ),
        );
      break;
    }
    case "goal-del": {
      const g = model.goals.find((x) => x.id === id);
      if (g) void deleteDoc("goals", id, `Deleted “${g.title}”`);
      break;
    }
    case "quote":
      viewState.quoteIndex++;
      render();
      break;
    default:
      if (act.startsWith("mem-")) loadedMemory()?.memoryClick(act, b);
      else if (act.startsWith("lb-")) loadedLessons()?.lessonsClick(act, b);
      break;
  }
}

function onSubmit(e: SubmitEvent): void {
  const f = (e.target as Element | null)?.closest<HTMLFormElement>(
    "[data-form]",
  );
  if (!f) return;
  e.preventDefault();
  const kind = f.dataset["form"],
    field = (name: string): HTMLInputElement | HTMLTextAreaElement | null =>
      f.querySelector(`[name=${name}]`);
  const text = (name: string): string => field(name)?.value.trim() ?? "";
  if (kind === "sheet") submitSheet(f);
  else if (kind === "mem-edit") loadedMemory()?.memorySubmit(f);
  else if (kind === "lb-edit") loadedLessons()?.lessonsSubmit(f);
  else if (kind === "groc") {
    const v = text("name");
    if (!v) return;
    const input = field("name");
    if (input) input.value = "";
    void runWrite(
      (rec) =>
        store.create(
          "groceries",
          {
            name: v,
            group_name: guessAisle(v),
            checked: false,
            sort_order: 9999,
          },
          rec,
        ),
      `Added ${v}`,
    );
    document.getElementById("qaG")?.focus();
  } else if (kind === "adj") {
    const v = text("v");
    if (v) void adjustSuggestion(f.dataset["id"] ?? "", v);
  } else if (kind === "les-recall") void checkLessonAnswer(text("v"));
  else if (kind === "les-apply") {
    const v = text("v");
    if (v) void answerCurrentLesson("advance", v);
    else field("v")?.focus();
  } else if (kind === "resident")
    saveResident(f.dataset["id"] ?? "", text("name"), text("note"));
  else if (kind === "keep")
    void saveKeepsake(
      f.dataset["id"] ?? "",
      f.dataset["kind"] ?? "",
      text("title"),
      text("note"),
    );
  else if (kind === "q") {
    const v = f.querySelector("textarea")?.value.trim() ?? "",
      id = f.dataset["id"] ?? "",
      q = Number(f.dataset["q"]);
    viewState.editingQuarter = null;
    void runWrite(
      (rec) => store.patch("goals", id, { ["progress_q" + String(q)]: v }, rec),
      `Q${String(q)} note saved`,
    );
    render();
  }
}

function onInput(e: Event): void {
  const target = e.target as HTMLInputElement;
  if (target.id === "memQ") {
    loadedMemory()?.memorySearch(target.value);
    return;
  }
  if (target.id === "lbQ") {
    loadedLessons()?.lessonsSearch(target.value);
    return;
  }
  const sheet = viewState.sheet;
  if (!sheet || !target.closest("#sheet")) return;
  if (target.id === "thBrief") {
    viewState.themeBrief = target.value;
    return;
  }
  if (target.id === "setQ") {
    viewState.settingsQuery = target.value;
    applySettingsView(target.closest("#sheet") ?? document);
    return;
  }
  const n = target.name;
  if (n === "quick") quickSync(true);
  else if (n === "title" || n === "due" || n.startsWith("r_")) {
    if (sheet.touched && n === "title") sheet.touched.title = true;
    if (sheet.touched && n === "due") sheet.touched.due = true;
    const form = target.form;
    if (n.startsWith("r_") && form) {
      const r = readRule(form),
        help = form.querySelector("#rechelp");
      if (help) help.textContent = r ? ruleDescription(r) : "";
    }
    quickSync(false);
  }
}

/** Writes the board's voice into checks/profile, keeping the profile's other fields: null follows the theme. A sentence
    of the owner's own then has Claude write the board's labels in it. */
function saveVoice(choice: string | null): void {
  const v = choice == null ? null : choice.trim().slice(0, VOICE_MAX);
  const own =
    v != null && resolveVoice(v, null, currentTheme().voice).key === "custom";
  if (v === profile.voice && !(own && !profile.voiceStrings)) return;
  void runWrite(
    (rec) =>
      store.put(
        "checks",
        "profile",
        {
          value: { ...storedProfile(), voice: v, voice_strings: null },
          updated_at: Date.now(),
        },
        rec,
      ),
    v == null
      ? "Voice follows the theme."
      : v
        ? "Voice saved."
        : "Voice set to plain.",
  );
  if (own && v) void writeVoiceStrings(v);
}
async function writeVoiceStrings(tone: string): Promise<void> {
  let sample;
  try {
    sample = await useSample();
  } catch {
    sample = null;
  }
  if (!sample) {
    toast(
      "Voice saved for Claude. The labels stay the theme’s: Claude isn’t available in this view.",
    );
    return;
  }
  try {
    const reply = await sample.json(voiceStringsPrompt(tone), {
      modelTier: "quick",
    });
    const strings = parseVoiceStrings(reply);
    if (!strings) throw new Error("bad labels");
    if (profile.voice !== tone) return;
    void runWrite(
      (rec) =>
        store.put(
          "checks",
          "profile",
          {
            value: { ...storedProfile(), voice_strings: strings },
            updated_at: Date.now(),
          },
          rec,
        ),
      "Labels rewritten in your voice.",
    );
  } catch {
    toast(
      "Voice saved for Claude. Couldn’t write the labels in it, so the theme’s stay.",
    );
  }
}
/* voice has its own save (saveVoice): it can follow the theme and has Claude rewrite the labels */
const PROFILE_TEXT_KEYS = ["name", "place"] as const;
type ProfileTextKey = (typeof PROFILE_TEXT_KEYS)[number];
const isProfileTextKey = (k: string): k is ProfileTextKey =>
  (PROFILE_TEXT_KEYS as readonly string[]).includes(k);
/** Writes one text field of checks/profile from Settings, keeping the profile's other fields. */
function saveProfile(key: ProfileTextKey, raw: string): void {
  const v = raw.trim().slice(0, 80),
    base = storedProfile();
  if ((typeof base[key] === "string" ? base[key] : "") === v) return;
  void runWrite(
    (rec) =>
      store.put(
        "checks",
        "profile",
        { value: { ...base, [key]: v }, updated_at: Date.now() },
        rec,
      ),
    "Saved.",
  );
}
const breakProblem = (problem: string | null): void => {
  if (problem) toast(problem);
};
/** Opens a Settings page from the side menu or the phone dropdown; it clears the search and starts at the top. */
function showSettingsPage(page: string): void {
  if (!isSettingsPage(page)) return;
  viewState.settingsPage = page;
  viewState.settingsQuery = "";
  const sheet = document.getElementById("sheet");
  if (!sheet) return;
  const q = sheet.querySelector<HTMLInputElement>("#setQ");
  if (q) q.value = "";
  applySettingsView(sheet);
  sheet.querySelector(".sh-b")?.scrollTo({ top: 0 });
  if (page === "break") void refreshBreak();
}
function onChange(e: Event): void {
  const target = e.target as HTMLInputElement | HTMLSelectElement;
  if (target.id === "setPick") {
    showSettingsPage(target.value);
    return;
  }
  if (target.matches("#sheet [data-break-name]")) {
    void breakCommand({
      type: target.dataset["breakName"] ?? "",
      key: "name",
      value: target.value.trim(),
    }).then(breakProblem);
    target.blur();
    return;
  }
  if (target.matches("#sheet [data-break-url]")) {
    void breakCommand({ set: "url", value: target.value.trim() }).then(
      breakProblem,
    );
    target.blur();
    return;
  }
  if (target.matches("#sheet [data-profile]")) {
    const k = target.dataset["profile"] ?? "";
    if (k === "voice") saveVoice(target.value);
    else if (isProfileTextKey(k)) saveProfile(k, target.value);
    target.blur();
    render();
    return;
  }
  if (target.id === "logDate") {
    const x = document.getElementById("logEx");
    if (x)
      x.hidden = !(
        isDateString(target.value) && target.value < habitWeekOf(clock.today)
      );
  }
  if (target.matches("select[data-sort]")) {
    const k = target.dataset["sort"] ?? "";
    devicePrefs.sort[k] = target.value;
    saveDevicePrefs();
    render();
    focusFirst(`select[data-sort="${CSS.escape(k)}"]`);
    return;
  }
  const sheet = viewState.sheet,
    inSheet = !!sheet && !!target.closest("#sheet"),
    form = target.form;
  if (inSheet && target.name === "rec" && form) {
    if (sheet.touched) sheet.touched.rec = true;
    syncRepeatFields(
      form,
      ruleForPreset(
        target.value,
        form.querySelector<HTMLInputElement>("[name=due]")?.value,
        clock.today,
      ),
    );
    quickSync(false);
  }
  if (inSheet && target.name === "due") {
    if (sheet.touched) sheet.touched.due = true;
    quickSync(false);
  }
  if (target.matches('[data-act-change="sheet-list"]')) {
    const n = document.querySelector<HTMLInputElement>("#sheet [name=name]");
    viewState.sheet = {
      kind: "item",
      list: target.value,
      name: n ? n.value : "",
    };
    renderSheet();
    focusFirst("#sheet [name=list]");
  }
}

function onKeydown(e: KeyboardEvent): void {
  const target = e.target as Element | null;
  if (residentCardKey(e)) return;
  if (e.key === "Escape" && viewState.sheet) {
    closeSheet();
    return;
  }
  if (
    e.key === "Escape" &&
    viewState.tab === "today" &&
    !lessonRun.deck &&
    !viewState.inspectedKeepsake &&
    !viewState.viewingHabit &&
    shownDay() !== clock.today &&
    !target?.closest("input, textarea, select")
  ) {
    viewState.ringDay = null;
    render();
    return;
  }
  if (viewState.sheet && e.key === "Tab") {
    const focusable = [
      ...document.querySelectorAll<HTMLElement & { disabled?: boolean }>(
        "#sheet button, #sheet input, #sheet select, #sheet textarea",
      ),
    ].filter((x) => !x.disabled && x.offsetParent !== null);
    const first = focusable[0],
      last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  moveAlongTabs(e);
  const grip = target?.closest<HTMLElement>("[data-drag]");
  if (grip && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    moveTask(grip.dataset["drag"] ?? "", e.key === "ArrowUp" ? -1 : 1);
  }
}
/* Escape also closes the lessons deck, then the keepsake inspector. */
function onEscapeGame(e: KeyboardEvent): void {
  if (e.key === "Escape" && lessonRun.deck) {
    closeLessons();
    return;
  }
  if (e.key === "Escape" && viewState.viewingHabit) {
    viewState.viewingHabit = null;
    render();
    return;
  }
  if (e.key === "Escape" && viewState.inspectedKeepsake) {
    viewState.inspectedKeepsake = null;
    viewState.editingKeepsake = null;
    render();
  }
}

/* Leaving a text field draws any redraw that waited on the typing. A press on a button blurs the field first, so drawing
   then would replace the button (and the typed text) before the click lands: wait for the press to end. */
let pointerDown = false,
  blurredWhilePressed = false;
function drawWaitingRedraw(): void {
  if (renderPending() && !userBusy()) render();
}
function catchUpAfterBlur(): void {
  if (pointerDown) {
    blurredWhilePressed = true;
    return;
  }
  setTimeout(drawWaitingRedraw, 0);
}
function onPointerRelease(): void {
  pointerDown = false;
  if (!blurredWhilePressed) return;
  blurredWhilePressed = false;
  /* the click (and any submit it starts) is dispatched after pointerup; draw after it */
  setTimeout(drawWaitingRedraw, 0);
}

export function listenForEvents(): void {
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("input", onInput);
  // <details> toggle doesn't bubble; keep the open state so a redraw doesn't fold it
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (d instanceof HTMLDetailsElement && d.id === "thOwn")
        viewState.expanded["thOwn"] = d.open;
    },
    true,
  );
  document.addEventListener("change", onChange);
  document.addEventListener("keydown", onKeydown);
  listenForDrags();
  listenForBoard();
  document
    .getElementById("main")
    ?.addEventListener("focusout", catchUpAfterBlur);
  document.addEventListener(
    "pointerdown",
    () => {
      pointerDown = true;
    },
    true,
  );
  document.addEventListener("pointerup", onPointerRelease, true);
  document.addEventListener("pointercancel", onPointerRelease, true);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("hashchange", () => {
    readHash();
    render();
  });
  matchMedia("(min-width:1280px)").addEventListener("change", () => {
    render();
  });
  phoneLayout.addEventListener("change", () => {
    render();
  });
  setInterval(() => {
    const a = document.activeElement;
    if (
      !viewState.sheet &&
      !isDragging() &&
      document.visibilityState === "visible" &&
      viewState.tab === "today" &&
      !a?.matches("input,textarea")
    )
      render();
  }, 60000);
  document.addEventListener("keydown", onEscapeGame);
}
