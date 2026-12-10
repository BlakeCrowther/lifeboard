/* Break into steps (SPEC.md Break into steps): Claude proposes 3 to 5 steps for one task, in the page, the same way it
   adjusts suggestions. The owner edits any step, asks for changes in a sentence, then adds them as tasks under it, or
   says Not now. With no Claude in the page the ask is saved for the daily routine, whose proposal waits on the task. */
import { addDays, weekdayOf, type DateString } from "../../dates/index.ts";
import { RULES, paceOn } from "../../game/index.ts";
import { firstCommittedDay, pushCount, spaceSteps } from "../../tasks/index.ts";
import type { BoardTask } from "../board-model.ts";
import { errorCode, useSample } from "../shared/artifact-runtime.ts";
import { clock, relativeDay, weekdayName } from "../shared/clock.ts";
import { escapeHtml, isDateString } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { assistantSpeed } from "../shared/prefs.ts";
import { boardRingTally } from "../shared/rings.ts";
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

const MIN_STEPS = 2;
const MAX_STEPS = 6;

const taskOf = (c: Sheet): BoardTask | undefined =>
  model.tasks.find((t) => t.id === c.taskId);

/** Open tasks already on a day, for spacing. */
const loadOn = (date: DateString): number =>
  model.tasks.filter((t) => !t.done && effectiveDateOf(t) === date).length;

/** The days a plan of `count` steps for `t` would use. */
function daysFor(t: BoardTask, count: number): DateString[] {
  return spaceSteps(count, clock.today, {
    deadline: t.deadline,
    pace: paceOn(boardRingTally(), clock.today),
    load: loadOn,
  });
}

/** Steps from Claude's (or the routine's) reply: titles kept short, days checked, the rest spaced. */
export function stepsFrom(raw: unknown, t: BoardTask): StepDraft[] {
  const list = Array.isArray(raw) ? raw : [];
  const parsed = list
    .map((x: unknown) => {
      const o = (x && typeof x === "object" ? x : {}) as Record<
        string,
        unknown
      >;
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
          (!t.deadline || due <= t.deadline)
            ? due
            : null,
      };
    })
    .filter((x) => x.title)
    .slice(0, MAX_STEPS);
  const spaced = daysFor(t, parsed.length);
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

/** Asks Claude for steps (or a change to them); without Claude, says so and offers to save the ask for tonight. */
export async function proposeSteps(
  c: Sheet,
  ask: string,
  redraw: () => void,
): Promise<void> {
  const t = taskOf(c);
  if (!t || c.busy) return;
  let sample;
  try {
    sample = await useSample();
  } catch {
    sample = null;
  }
  if (!sample) {
    c.offline = true;
    redraw();
    return;
  }
  c.busy = true;
  c.error = "";
  redraw();
  try {
    const reply = (await sample.json(prompt(t, c.steps ?? null, ask), {
      modelTier: assistantSpeed("quick"),
    })) as { steps?: unknown } | null;
    const steps = stepsFrom(reply?.steps, t);
    if (steps.length < MIN_STEPS) throw new Error("bad reply");
    c.steps = steps;
  } catch (e) {
    const code = errorCode(e);
    c.error =
      code === "rate_limited"
        ? "Claude is busy right now. Try again in a minute."
        : code === "not_granted"
          ? "Claude isn’t available in this view."
          : "Couldn’t get steps back. Try again, or write them yourself.";
  }
  c.busy = false;
  if (viewState.sheet === c) redraw();
}

/** Reads the step fields back into the sheet, so an edit survives a redraw. */
export function readSteps(c: Sheet, form: ParentNode): void {
  if (!c.steps) return;
  c.steps = c.steps.map((s, i) => {
    const field = (name: string): string =>
      form.querySelector<HTMLInputElement>(`[name="step-${name}-${String(i)}"]`)
        ?.value ?? "";
    const minutes = Number(field("min"));
    const due = field("due");
    return {
      title: field("title").trim() || s.title,
      due: isDateString(due) && due >= clock.today ? due : s.due,
      minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
    };
  });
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
    t.deadline ? `deadline ${relativeDay(t.deadline)}` : "no deadline",
  ]
    .filter(Boolean)
    .join(", ");
  const steps = c.steps ?? [];
  const rows = steps
    .map(
      (s, i) => `<li class="step">
        <label class="fld"><span class="sr">Step ${String(i + 1)}</span><input name="step-title-${String(i)}" value="${escapeHtml(s.title)}" autocomplete="off"></label>
        <div class="step-when"><label class="fld"><span>Day</span><input type="date" name="step-due-${String(i)}" value="${s.due}" min="${clock.today}"${t.deadline ? ` max="${t.deadline}"` : ""}></label><label class="fld"><span>Minutes</span><input type="number" name="step-min-${String(i)}" min="1" max="240" inputmode="numeric" placeholder="none" value="${s.minutes ? String(s.minutes) : ""}"></label><button type="button" class="iconbtn" data-act="split-drop" data-val="${String(i)}" aria-label="Remove step ${String(i + 1)}">${icon("x", 18)}</button></div>
      </li>`,
    )
    .join("");
  const body = c.busy
    ? `<p class="qhint">Claude is writing the steps…</p>`
    : steps.length
      ? `<ol class="steps">${rows}</ol>${steps.length < MAX_STEPS ? `<button type="button" class="link" data-act="split-more">${icon("plus", 16)} Add a step</button>` : ""}`
      : "";
  const adjust = c.offline
    ? `<p class="qhint">Claude isn’t in this view. Say how you’d like it split (or leave it blank) and the daily routine will propose steps tonight; they’ll wait here on the task.</p>
      <label class="fld"><span class="sr">How to split it</span><input name="splitAsk" id="splitAsk" autocomplete="off" placeholder="e.g. 3 steps, finish by Friday"></label>
      <div class="row-btns"><button type="button" class="btn" data-act="split-later">Save for tonight</button></div>`
    : `<label class="fld"><span>Or change it in a sentence</span><span class="inrow"><input name="splitAsk" id="splitAsk" autocomplete="off" placeholder="e.g. skip the weekend, make it 3 steps"${c.busy ? " disabled" : ""}><button type="button" class="btn" data-act="split-adjust"${c.busy ? " disabled" : ""}>${steps.length ? "Adjust" : "Ask"}</button></span></label>`;
  return {
    title: "Break into steps",
    fields: `<p class="qhint" style="margin-top:0"><b>${escapeHtml(t.title)}</b><br>${escapeHtml(about)}. It becomes a project; each step is a task of its own, with its own day.</p>
      ${body}${c.error ? `<p class="qhint" style="color:var(--bad)">${escapeHtml(c.error)}</p>` : ""}${adjust}
      <div class="row-btns"><button type="button" class="btn ghost" data-act="split-snooze">Not now</button></div>`,
    submit: steps.length && !c.busy ? `Add ${String(steps.length)} steps` : "",
  };
}

/** Adds the steps as tasks under the task, which becomes a container: no do date of its own (SPEC.md Task tree). */
export function acceptSteps(c: Sheet): boolean {
  const t = taskOf(c);
  const steps = (c.steps ?? []).filter((s) => s.title);
  if (!t || steps.length < MIN_STEPS) return false;
  const since = firstCommittedDay({
    eff: effectiveDateOf(t) || null,
    days: t.days,
    since: t.since,
  });
  void runWrite(
    (rec) =>
      Promise.all([
        ...steps.map((s, i) =>
          store.create(
            "tasks",
            {
              ...newTaskBody({
                title: s.title,
                category: t.group,
                due_date: s.due,
                deadline_date: t.deadline,
                icon_key: t.icon,
              }),
              parent_id: t.id,
              sort_order: i,
              time_box: s.minutes,
              age_from: since && since < clock.today ? since : null,
            },
            rec,
          ),
        ),
        store.patch(
          "tasks",
          t.id,
          {
            due_date: null,
            urgent_sort_order: null,
            split_request: null,
            split_proposal: null,
          },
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
        {
          split_snoozed: addDays(clock.today, RULES.split.snoozeDays),
          split_proposal: null,
        },
        rec,
      ),
    `Okay. It won’t ask to split “${t.title}” for a week.`,
  );
}

/** With no Claude in the page: the ask waits on the task for the daily routine. */
export function saveSplitRequest(c: Sheet, ask: string): void {
  const t = taskOf(c);
  if (!t) return;
  void runWrite(
    (rec) =>
      store.patch(
        "tasks",
        t.id,
        { split_request: ask || "Break it into steps" },
        rec,
      ),
    "Saved. Steps will be waiting on the task tomorrow.",
  );
}

/** The sheet for `t`, with the routine's waiting proposal when there is one. */
export function splitSheet(t: BoardTask): Sheet {
  const waiting = stepsFrom(t.doc.split_proposal, t);
  return {
    kind: "split",
    taskId: t.id,
    steps: waiting.length >= MIN_STEPS ? waiting : undefined,
  };
}
