/* Grow › Lessons loads on demand, as its own chunk (lessons-view.ts), the first time the view opens: it is off the
   board's first load. The chunk gets the page's helpers and the lesson pool from here (see lessons-view.ts), like
   Grow › Memory (memory-loader.ts). Undefined until the import resolves. */
import { validate } from "../../db/schema.ts";
import { useDb } from "../shared/artifact-runtime.ts";
import { escapeHtml, plural } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { render, scheduleRender } from "../shared/redraw.ts";
import { toast } from "../shared/toast.ts";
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

const lessons = {
  run: lessonRun,
  listen: listenLessons,
  pool: poolNow,
  line: poolLine,
  counts: poolCounts,
  days: poolDays,
  when: whenDay,
  label: formatLabel,
  today: todayNumber,
  hint: ADD_HINT,
};
export interface LessonsDeps {
  validate: typeof validate;
  useDb: typeof useDb;
  escapeHtml: typeof escapeHtml;
  plural: typeof plural;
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
