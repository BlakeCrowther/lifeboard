/* Break into steps (SPEC.md Break into steps): Claude proposes 3 to 5 steps for one task, in the page, the same way it
   adjusts suggestions. The owner edits any step, asks for changes in a sentence, then adds them as tasks under it, or
   says Not now. With no Claude in the page (or no usable reply) the owner writes the steps by hand. */
import { addDays, weekdayOf, type DateString } from "../../dates/index.ts";
import { RULES } from "../../game/index.ts";
import {
  firstCommittedDay,
  leavesOf,
  pushCount,
  spaceSteps,
} from "../../tasks/index.ts";
import type { BoardTask } from "../board-model.ts";
import {
  clock,
  inSentence,
  relativeDay,
  weekdayName,
} from "../shared/clock.ts";
import type { UndoRecord } from "../../db/index.ts";
import {
  capitalize,
  escapeHtml,
  isDateString,
  objectOf,
} from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { assistantSpeed } from "../shared/prefs.ts";
import { todayPace } from "../shared/rings.ts";
import {
  model,
  store,
  viewState,
  type Sheet,
  type StepDraft,
} from "../shared/state.ts";
import { effectiveDateOf } from "../shared/tasks.ts";
import { voiceSuffix } from "../shared/voice.ts";
import { newTaskBody, runWrite } from "../shared/writes.ts";
import { askForSheet } from "./sheet-ask.ts";

const MIN_STEPS = 2;
const MAX_STEPS = 6;

const taskOf = (c: Sheet): BoardTask | undefined =>
  model.tasks.find((t) => t.id === c.taskId);

/** A deadline steps can still keep: one already passed would make every step overdue the moment it is made. */
const liveDeadline = (deadline: DateString | null): DateString | null =>
  deadline && deadline >= clock.today ? deadline : null;

/** The days a plan of `count` steps due by `deadline` would use. A day's load is its open doable tasks: a container is
    never done itself, so it holds no room. */
function daysFor(deadline: DateString | null, count: number): DateString[] {
  if (!count) return [];
  const load = new Map<DateString, number>();
  for (const t of leavesOf(model.tasks)) {
    const date = t.done ? null : effectiveDateOf(t);
    if (date) load.set(date, (load.get(date) ?? 0) + 1);
  }
  return spaceSteps(count, clock.today, {
    deadline,
    pace: todayPace(),
    load: (date) => load.get(date) ?? 0,
  });
}

/** Steps from Claude's (or the routine's) reply: titles kept short, days checked, the rest spaced. */
export function stepsFrom(raw: unknown, dueBy: DateString | null): StepDraft[] {
  const deadline = liveDeadline(dueBy);
  const list = Array.isArray(raw) ? raw : [];
  const parsed = list
    .map((x: unknown) => {
      const o = objectOf(x) ?? {};
      const title = typeof o["title"] === "string" ? o["title"].trim() : "";
      const minutes = Number(o["minutes"]);
      const due = o["due"];
      return {
        title: title.slice(0, 120),
        minutes:
          Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null,
        due:
          isDateString(due) &&
          due >= clock.today &&
          (!deadline || due <= deadline)
            ? due
            : null,
      };
    })
    .filter((x) => x.title)
    .slice(0, MAX_STEPS);
  const spaced = daysFor(deadline, parsed.length);
  return parsed.map((x, i) => ({
    title: x.title,
    minutes: x.minutes,
    due: x.due ?? spaced[i] ?? clock.today,
  }));
}

function prompt(t: BoardTask, steps: StepDraft[] | null, ask: string): string {
  const pushes = pushCount({ eff: effectiveDateOf(t) || null, days: t.days });
  const lines = [
    `You break one task from a personal to-do board into small steps. Today is ${weekdayName(weekdayOf(clock.today))} ${clock.today}.`,
    `Task: ${JSON.stringify(t.title)}${t.notes ? `. Notes: ${JSON.stringify(t.notes)}` : ""}. Group: ${t.group}.${t.deadline ? ` Deadline ${t.deadline}.` : " No deadline."}${pushes ? ` It has been pushed ${String(pushes)} times.` : ""}`,
    "Write 3 to 5 steps. Each starts with a verb and ends in something you can see. The first is the smallest possible start, 10 minutes or less. The last is the finish line (send, order, submit, print). Suggest minutes for each (10 to 30). Leave due out unless the person asks for days; when you give one it must be on or after today" +
      (t.deadline ? ` and on or before ${t.deadline}.` : "."),
  ];
  if (steps)
    lines.push(
      `Current steps (JSON): ${JSON.stringify(steps)}`,
      `The person wrote: ${JSON.stringify(ask)}. Apply only that change and keep the rest.`,
    );
  else if (ask) lines.push(`The person asked: ${JSON.stringify(ask)}.`);
  lines.push(
    'Reply with JSON only: {"steps": [{"title": string, "minutes": number, "due": "YYYY-MM-DD" (optional)}]}',
  );
  return lines.join("\n") + voiceSuffix("\n");
}

/** Asks Claude for steps (or a change to them); without Claude, or with no usable reply, leaves empty steps to write by
    hand. */
export async function proposeSteps(
  c: Sheet,
  ask: string,
  redraw: () => void,
): Promise<void> {
  const t = taskOf(c);
  if (!t || c.busy) return;
  /* empty rows left by a failed ask aren't steps to keep: ask afresh */
  const named = (c.steps ?? []).filter((s) => s.title);
  const asked = await askForSheet(
    c,
    redraw,
    async (sample) => {
      const reply = objectOf(
        await sample.json(prompt(t, named.length ? named : null, ask), {
          modelTier: assistantSpeed("quick"),
        }),
      );
      const steps = stepsFrom(reply?.["steps"], t.deadline);
      if (steps.length < MIN_STEPS) throw new Error("bad reply");
      c.steps = steps;
    },
    "Couldn’t get steps back. Try again, or write them yourself.",
  );
  if (!asked) c.offline = true;
  /* no Claude, or no usable reply: rows to write the steps by hand */
  if (!c.steps?.length) c.steps = blankSteps(t.deadline);
  if (viewState.sheet === c) redraw();
}

/** Empty steps on the days a plan of that many would use, for writing them by hand. */
export const blankSteps = (
  deadline: DateString | null,
  count = 3,
): StepDraft[] =>
  daysFor(liveDeadline(deadline), count).map((due) => ({
    title: "",
    due,
    minutes: null,
  }));

/** Reads the step fields back into the sheet, so an edit survives a redraw. */
export function readSteps(c: Sheet, form: ParentNode): void {
  if (!c.steps) return;
  /* the day field's max is only a hint to the picker: a typed day past the deadline is pulled back to it */
  const typedDeadline =
    form.querySelector<HTMLInputElement>("[name=deadline]")?.value ?? "";
  const deadline = liveDeadline(
    c.kind === "split"
      ? (taskOf(c)?.deadline ?? null)
      : isDateString(typedDeadline)
        ? typedDeadline
        : null,
  );
  c.steps = c.steps.map((s, i) => {
    const input = (name: string): HTMLInputElement | null =>
      form.querySelector<HTMLInputElement>(
        `[name="step-${name}-${String(i)}"]`,
      );
    /* a row that isn't shown (Claude still writing) keeps what the sheet holds */
    if (!input("title")) return s;
    const field = (name: string): string => input(name)?.value ?? "";
    const minutes = Number(field("min"));
    const due = field("due");
    return {
      title: field("title").trim(),
      due:
        isDateString(due) && due >= clock.today
          ? deadline && due > deadline
            ? deadline
            : due
          : s.due,
      minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
    };
  });
}

/** The editable list of steps (title, day, minutes, remove), with Add a step while there is room. */
export function stepRows(
  steps: readonly StepDraft[],
  dueBy: DateString | null,
): string {
  const deadline = liveDeadline(dueBy);
  const rows = steps
    .map(
      (s, i) => `<li class="step">
        <label class="fld"><span class="sr">Step ${String(i + 1)}</span><input name="step-title-${String(i)}" value="${escapeHtml(s.title)}" autocomplete="off" placeholder="${i ? `Step ${String(i + 1)}` : "A small first step"}"></label>
        <div class="step-when"><label class="fld"><span>Day</span><input type="date" name="step-due-${String(i)}" value="${s.due}" min="${clock.today}"${deadline ? ` max="${deadline}"` : ""}></label><label class="fld"><span>Minutes</span><input type="number" name="step-min-${String(i)}" min="1" max="240" inputmode="numeric" placeholder="none" value="${s.minutes ? String(s.minutes) : ""}"></label><button type="button" class="iconbtn" data-act="split-drop" data-val="${String(i)}" aria-label="Remove step ${String(i + 1)}">${icon("x", 18)}</button></div>
      </li>`,
    )
    .join("");
  return `<ol class="steps">${rows}</ol>${steps.length < MAX_STEPS ? `<button type="button" class="link" data-act="split-more">${icon("plus", 16)} Add a step</button>` : ""}`;
}

export function splitFields(c: Sheet): {
  title: string;
  fields: string;
  submit: string;
} {
  const t = taskOf(c);
  if (!t) return { title: "Break into steps", fields: "", submit: "" };
  const pushes = pushCount({ eff: effectiveDateOf(t) || null, days: t.days });
  const about = [
    pushes ? `Pushed ${String(pushes)}×` : "",
    t.deadline
      ? `due by ${inSentence(relativeDay(t.deadline))}`
      : "no due date",
  ]
    .filter(Boolean)
    .join(", ");
  const steps = c.steps ?? [];
  const body = c.busy
    ? `<p class="qhint">Claude is writing the steps…</p>`
    : steps.length
      ? stepRows(steps, t.deadline)
      : "";
  const adjust = c.offline
    ? `<p class="qhint">Claude isn’t in this view, so write the steps yourself: each a small thing you can see done, the first one easy to start.</p>`
    : `<label class="fld"><span>Or change it in a sentence</span><span class="inrow"><input name="splitAsk" id="splitAsk" autocomplete="off" placeholder="e.g. skip the weekend, make it 3 steps"${c.busy ? " disabled" : ""}><button type="button" class="btn" data-act="split-adjust"${c.busy ? " disabled" : ""}>${usableSteps(steps).length ? "Adjust" : "Ask"}</button></span></label>`;
  const named = usableSteps(steps).length;
  return {
    title: "Break into steps",
    fields: `<p class="qhint" style="margin-top:0"><b>${escapeHtml(t.title)}</b><br>${escapeHtml(capitalize(about))}. It becomes a project; each step is a task of its own, with its own day.</p>
      ${c.offline ? adjust : ""}${body}${c.error ? `<p class="qhint" style="color:var(--bad)">${escapeHtml(c.error)}</p>` : ""}${c.offline ? "" : adjust}
      <div class="row-btns"><button type="button" class="btn ghost" data-act="split-snooze">Not now</button></div>`,
    submit:
      !steps.length || c.busy
        ? ""
        : named
          ? `Add ${String(named)} steps`
          : "Add steps",
  };
}

/** The parent a list of steps goes under. `since`: the day its age counts from, which its steps inherit. */
interface StepParent {
  id: string;
  group: string;
  icon: string | null;
  deadline: DateString | null;
  since: DateString | null;
}

/** Creates `steps` as tasks under `parent` (SPEC.md Task tree), in order. */
export function createSteps(
  parent: StepParent,
  steps: readonly StepDraft[],
  rec: UndoRecord,
): Promise<string>[] {
  const ageFrom =
    parent.since && parent.since < clock.today ? parent.since : null;
  return steps
    .filter((s) => s.title)
    .map((s, i) =>
      store.create(
        "tasks",
        {
          ...newTaskBody({
            title: s.title,
            category: parent.group,
            due_date: s.due,
            deadline_date: liveDeadline(parent.deadline),
            icon_key: parent.icon,
          }),
          parent_id: parent.id,
          sort_order: i,
          time_box: s.minutes,
          age_from: ageFrom,
        },
        rec,
      ),
    );
}

/** At least two named steps, or none. */
export const usableSteps = (
  steps: readonly StepDraft[] | undefined,
): StepDraft[] => {
  const named = (steps ?? []).filter((s) => s.title);
  return named.length >= MIN_STEPS ? named : [];
};

/** Adds the steps as tasks under the task, which becomes a container: no do date of its own (SPEC.md Task tree). */
export function acceptSteps(c: Sheet): boolean {
  const t = taskOf(c);
  const steps = usableSteps(c.steps);
  if (!t || !steps.length) return false;
  const since = firstCommittedDay({
    eff: effectiveDateOf(t) || null,
    days: t.days,
    since: t.since,
  });
  const parent = {
    id: t.id,
    group: t.group,
    icon: t.icon,
    deadline: t.deadline,
    since,
  };
  void runWrite(
    (rec) =>
      Promise.all([
        ...createSteps(parent, steps, rec),
        store.patch(
          "tasks",
          t.id,
          { due_date: null, urgent_sort_order: null },
          rec,
        ),
      ]),
    `Broke “${t.title}” into ${String(steps.length)} steps`,
  );
  return true;
}

/** Not now: no Split? chip for RULES.split.snoozeDays. */
export function snoozeSplit(c: Sheet): void {
  const t = taskOf(c);
  if (!t) return;
  void runWrite(
    (rec) =>
      store.patch(
        "tasks",
        t.id,
        { split_snoozed: addDays(clock.today, RULES.split.snoozeDays) },
        rec,
      ),
    `Okay. It won’t ask to split “${t.title}” for ${String(RULES.split.snoozeDays)} days.`,
  );
}

/** The sheet for `t`; its steps come from Claude, or are written by hand. */
export const splitSheet = (t: BoardTask): Sheet => ({
  kind: "split",
  taskId: t.id,
});
