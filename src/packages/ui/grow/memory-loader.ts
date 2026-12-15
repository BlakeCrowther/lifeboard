/* Grow › Memory loads on demand, as its own chunk (memory.ts and the memory package), the first time the view opens:
   it is off the board's first load. The chunk gets the page's helpers from here (see memory.ts). Undefined until
   the import resolves. */
import { validate } from "../../db/schema.ts";
import { useDb } from "../shared/artifact-runtime.ts";
import { escapeHtml, plural } from "../shared/format.ts";
import { icon } from "../shared/icons.ts";
import { render, scheduleRender } from "../shared/redraw.ts";
import { toast } from "../shared/toast.ts";

export interface MemoryDeps {
  validate: typeof validate;
  useDb: typeof useDb;
  escapeHtml: typeof escapeHtml;
  plural: typeof plural;
  icon: typeof icon;
  render: typeof render;
  scheduleRender: typeof scheduleRender;
  toast: typeof toast;
}
type MemoryModule = typeof import("./memory.ts");

let memory: MemoryModule | undefined;
let loading: Promise<void> | null = null;

export const loadedMemory = (): MemoryModule | undefined => memory;

/** Starts loading the view; renders again once it is in. */
export function loadMemory(): void {
  loading ??= import("./memory.ts").then(
    (m) => {
      m.initMemory({
        validate,
        useDb,
        escapeHtml,
        plural,
        icon,
        render,
        scheduleRender,
        toast,
      });
      memory = m;
      scheduleRender();
    },
    () => {
      loading = null;
    },
  );
}
