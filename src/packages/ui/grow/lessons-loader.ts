/* Grow › Lessons loads on demand, as its own chunk (lessons-view.ts), the first time the view opens: it is off the
   board's first load. The chunk gets the page's helpers and the lesson pool from here (see lessons-view.ts), like
   Grow › Memory (memory-loader.ts). Undefined until the import resolves. */
import { validate } from "../../db/schema.ts";
import { useDb } from "../shared/artifact-runtime.ts";
import { escapeHtml, plural, textOf } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { render, scheduleRender } from "../shared/redraw.ts";
import { toast } from "../shared/toast.ts";
import { showSaveError } from "../shared/writes.ts";
import {
  ADD_HINT,
  formatLabel,
  lessonRun,
  listenLessons,
  poolCounts,
  poolDays,
  poolLine,
  poolNow,
  todayNumber,
  whenDay,
} from "../game/lessons.ts";

/* the lesson pool, under the names game/lessons.ts gives them */
const lessons = {
  lessonRun,
  listenLessons,
  poolNow,
  poolLine,
  poolCounts,
  poolDays,
  whenDay,
  formatLabel,
  todayNumber,
  ADD_HINT,
};
export interface LessonsDeps {
  validate: typeof validate;
  useDb: typeof useDb;
  escapeHtml: typeof escapeHtml;
  plural: typeof plural;
  textOf: typeof textOf;
  showSaveError: typeof showSaveError;
  icon: typeof icon;
  render: typeof render;
  scheduleRender: typeof scheduleRender;
  toast: typeof toast;
  lessons: typeof lessons;
}
type LessonsModule = typeof import("./lessons-view.ts");

let view: LessonsModule | undefined;
let loading: Promise<void> | null = null;

export const loadedLessons = (): LessonsModule | undefined => view;

/** Starts loading the view; renders again once it is in. */
export function loadLessons(): void {
  loading ??= import("./lessons-view.ts").then(
    (m) => {
      m.initLessons({
        validate,
        useDb,
        escapeHtml,
        plural,
        textOf,
        showSaveError,
        icon,
        render,
        scheduleRender,
        toast,
        lessons,
      });
      view = m;
      scheduleRender();
    },
    () => {
      loading = null;
    },
  );
}
