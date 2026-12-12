/* The log a tap on a suggestion leaves, so the next check-in knows it was handled even after the task is gone:
   a dropped suggestion is deleted, and only this log (with its origin key) stops the check-in suggesting it again. */
import type { CollectionDoc } from "../db/schema.ts";
import type { DateString } from "../dates/index.ts";

export type SuggestionTap = "done" | "dropped";

export function suggestionTapLog(
  tap: SuggestionTap,
  task: { id: string; title: string; origin_key?: unknown },
  today: DateString,
  owner: string,
): CollectionDoc<"logs"> {
  return {
    kind: tap === "done" ? "suggestion_done" : "suggestion_dropped",
    label: task.title,
    value: {
      task_id: task.id,
      origin_key:
        typeof task.origin_key === "string" && task.origin_key
          ? task.origin_key
          : null,
      note:
        tap === "done"
          ? `${owner} marked this suggestion done (already done)`
          : `${owner} dismissed this suggestion`,
    },
    date: today,
  };
}
