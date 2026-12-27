/* Wires the debug log (debug-log package) to the page: the board's own tagged warnings and errors ("[area] …" on
   console.warn and console.error) and uncaught errors go to the db's debug_log collection, scrubbed of every text the
   board holds, with the names of the owner's last actions. The console still gets every warning as before. */
import { newUlid } from "../../db/schema.ts";
import { createDebugLog, problemFromConsole } from "../../debug-log/index.ts";
import { useDb } from "./artifact-runtime.ts";
import { store, viewState } from "./state.ts";

const COLLECTION = "debug_log";

const log = createDebugLog({
  write: async (entry) => {
    const db = await useDb();
    if (!db) throw new Error("no db");
    await db.collection(COLLECTION).doc().set(entry);
  },
  list: async () => {
    const db = await useDb();
    if (!db) return [];
    const snap = await db.collection(COLLECTION).get();
    return snap.docs.map((d) => {
      const at = (d.data() as { at?: unknown } | null)?.at;
      return { id: d.id, at: typeof at === "number" ? at : 0 };
    });
  },
  remove: async (id) => {
    const db = await useDb();
    await db?.collection(COLLECTION).doc(id).delete();
  },
  docs: function* () {
    for (const c of store.COLS) yield* store.all(c);
  },
  view: () => viewState.tab,
  session: newUlid(),
});

/** Notes the name of an action the owner took (a data-act or data-form value) for the next entry's trail. */
export const noteAction = (name: string): void => {
  log.action(name);
};

/** Starts sending problems to the debug log. Call once, first thing, so boot's own problems are caught. */
export function captureProblems(): void {
  let inside = false;
  const tap = (method: "warn" | "error"): void => {
    const original = console[method].bind(console);
    console[method] = (...args: unknown[]) => {
      original(...args);
      /* a warning raised while an entry is being made must not make another */
      if (inside) return;
      inside = true;
      try {
        const problem = problemFromConsole(args);
        if (problem) void log.record(problem);
      } finally {
        inside = false;
      }
    };
  };
  tap("warn");
  tap("error");
  addEventListener("error", (e) => {
    void log.record({ area: "page", parts: [e.error ?? e.message] });
  });
  addEventListener("unhandledrejection", (e) => {
    void log.record({ area: "page", parts: [e.reason] });
  });
}
