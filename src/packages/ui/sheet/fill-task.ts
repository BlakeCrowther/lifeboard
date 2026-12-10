/* New task, Fill in (SPEC.md Task tree): the owner describes a task in a sentence and Claude, in the page, fills in the
   title, group, do date, deadline and notes, and steps when it is more than one sitting of work. Nothing is added until
   the owner reviews the fields and presses Add; with no Claude in the page the quick text's own reading fills them. */
import { weekdayOf } from "../../dates/index.ts";
import { TASK_GROUPS } from "../../tasks/index.ts";
import { errorCode, useSample } from "../shared/artifact-runtime.ts";
import { clock, weekdayName } from "../shared/clock.ts";
import { isDateString } from "../shared/format.ts";
import { assistantSpeed } from "../shared/prefs.ts";
import { viewState, type Sheet, type TaskFill } from "../shared/state.ts";
import { voiceSuffix } from "../shared/voice.ts";
import { parseQuickAdd } from "../quick-add.ts";
import { stepsFrom, usableSteps } from "./split.ts";

function prompt(text: string): string {
  return (
    [
      `You turn one line someone typed into a task for their personal to-do board. Today is ${weekdayName(weekdayOf(clock.today))} ${clock.today}.`,
      `They typed: ${JSON.stringify(text)}`,
      `Write a short title that starts with a verb. Pick the group from ${TASK_GROUPS.join(", ")}. A do date is the day they plan to do it; a deadline is the day it is due. Give either only when the line names or clearly implies one, as YYYY-MM-DD on or after today. Notes hold any detail the title leaves out (times, places, people), or "".`,
      "When it is more than one sitting of work, also write 3 to 5 steps: each starts with a verb and ends in something you can see, the first is the smallest possible start (10 minutes or less), the last is the finish line. Suggest minutes for each (10 to 30). Otherwise steps is [].",
      'Reply with JSON only: {"title": string, "group": string, "due": "YYYY-MM-DD" or "", "deadline": "YYYY-MM-DD" or "", "notes": string, "steps": [{"title": string, "minutes": number}]}',
    ].join("\n") + voiceSuffix("\n")
  );
}

const dateOr = (v: unknown, fallback: string): string =>
  isDateString(v) && v >= clock.today ? v : fallback;

/** Claude's reply as fields, each checked; anything unusable falls back to the quick text's own reading. */
export function fillFrom(raw: unknown, base: TaskFill): TaskFill {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const text = (k: string): string =>
    typeof o[k] === "string" ? o[k].trim() : "";
  const group = text("group");
  return {
    title: text("title").slice(0, 120) || base.title,
    notes: text("notes") || base.notes,
    group: (TASK_GROUPS as readonly string[]).includes(group)
      ? group
      : base.group,
    due: dateOr(o["due"], base.due),
    deadline: dateOr(o["deadline"], base.deadline),
  };
}

/** Fills the new-task sheet's fields from its quick text, with Claude when the page has it. */
export async function fillTask(
  c: Sheet,
  text: string,
  redraw: () => void,
): Promise<void> {
  if (c.busy) return;
  const p = parseQuickAdd(text, clock.today, c.kept);
  const base: TaskFill = {
    title: p.title,
    notes: c.fill?.notes ?? "",
    group: c.fill?.group ?? c.defaults?.group ?? "Personal",
    due: p.date ?? c.fill?.due ?? c.baseDue ?? "",
    deadline: c.fill?.deadline ?? "",
  };
  c.touched = { ...c.touched, title: true, due: true };
  let sample;
  try {
    sample = await useSample();
  } catch {
    sample = null;
  }
  if (!sample) {
    c.fill = base;
    c.error = "Claude isn’t in this view, so check the fields below yourself.";
    redraw();
    return;
  }
  c.busy = true;
  c.error = "";
  redraw();
  try {
    const reply = (await sample.json(prompt(text), {
      modelTier: assistantSpeed("quick"),
    })) as { steps?: unknown } | null;
    if (!reply || typeof reply !== "object") throw new Error("bad reply");
    const fill = fillFrom(reply, base);
    c.fill = fill;
    c.steps = usableSteps(stepsFrom(reply.steps, fill.deadline || null));
  } catch (e) {
    const code = errorCode(e);
    c.fill = base;
    c.error =
      code === "rate_limited"
        ? "Claude is busy right now. Check the fields below, or try again in a minute."
        : "Couldn’t fill it in. Check the fields below, or try again.";
  }
  c.busy = false;
  if (viewState.sheet === c) redraw();
}

/** Reads the new-task form back into the sheet, so a redraw (a step added or removed) keeps the owner's edits. */
export function keepTaskForm(c: Sheet, form: HTMLFormElement): void {
  const v = (n: string): string => {
    const x = form.elements.namedItem(n);
    if (x instanceof RadioNodeList) return x.value;
    return x instanceof HTMLInputElement || x instanceof HTMLTextAreaElement
      ? x.value
      : "";
  };
  c.name = v("quick");
  if (c.fill)
    c.fill = {
      title: v("title"),
      notes: v("notes"),
      group: v("group") || c.fill.group,
      due: v("due"),
      deadline: v("deadline"),
    };
}
