/* Wires the debug log (debug-log package) to the page: the board's own tagged warnings and errors ("[area] …" on
   console.warn and console.error) and uncaught errors go to the db's debug_log collection, scrubbed of every text the
   board holds, with the names of the owner's last actions. The console still gets every warning as before. */
import { OPTIONAL_COLLECTIONS, newUlid, validate } from "../../db/schema.ts";
import { createDebugLog, problemFromConsole } from "../../debug-log/index.ts";
import { useDb } from "./artifact-runtime.ts";
import { store, viewState } from "./state.ts";

const debugLog = async () => {
  const db = await useDb();
  if (!db) throw new Error("no db");
  return db.collection("debug_log");
};

const LOAD_WAIT_MS = 20000;
/* The store's docs once every collection has arrived: a problem during load waits for them, so its line is scrubbed
   of texts the board hadn't delivered yet. */
async function loadedDocs(): Promise<unknown[]> {
  const until = Date.now() + LOAD_WAIT_MS;
  while (
    (store.state.status === "loading" || store.state.status === "slow") &&
    Date.now() < until
  )
    await new Promise((r) => setTimeout(r, 250));
  return store.COLS.flatMap((c) => store.all(c));
}
/* The collections the store never loads (lessons, memory notes and others), read once a load, the first time a
   problem needs them. */
let optional: Promise<unknown[]> | null = null;
const optionalDocs = (): Promise<unknown[]> =>
  (optional ??= (async () => {
    const db = await useDb();
    if (!db) return [];
    const snaps = await Promise.allSettled(
      OPTIONAL_COLLECTIONS.filter((c) => c !== "debug_log").map((c) =>
        db.collection(c).get(),
      ),
    );
    return snaps.flatMap((r) =>
      r.status === "fulfilled"
        ? r.value.docs.map((d) => {
            try {
              return d.data();
            } catch {
              return null;
            }
          })
        : [],
    );
  })());

const log = createDebugLog({
  write: async (entry) => {
    const why = validate("debug_log", entry);
    if (why) throw new Error(why);
    await (await debugLog()).doc().set(entry);
  },
  list: async () =>
    (await (await debugLog()).get()).docs.map((d) => {
      const at = (d.data() as { at?: unknown } | null)?.at;
      return { id: d.id, at: typeof at === "number" ? at : 0 };
    }),
  remove: async (id) => (await debugLog()).doc(id).delete(),
  docs: async () => [...(await optionalDocs()), ...(await loadedDocs())],
  view: () => viewState.tab,
  session: newUlid(),
});

/* The names of the owner's actions, read before the page's own handlers (capture phase): data-act on clicks,
   form:<data-form> on submits. */
function followActions(): void {
  document.addEventListener(
    "click",
    (e) => {
      const act = (e.target as Element | null)?.closest<HTMLElement>(
        "[data-act]",
      )?.dataset["act"];
      if (act) log.action(act);
    },
    true,
  );
  document.addEventListener(
    "submit",
    (e) => {
      const form = (e.target as Element | null)?.closest<HTMLElement>(
        "[data-form]",
      )?.dataset["form"];
      if (form) log.action(`form:${form}`);
    },
    true,
  );
}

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
  followActions();
}
