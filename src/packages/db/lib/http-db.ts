/* A DbAdapter over the site server's HTTP API (site-server.ts), for a board hosted outside claude.ai (a ChatGPT Site).
   Changes reach the page by polling "what changed since N": it works on any host, costs one small request while
   nothing changes, and a page that slept catches up with one call. The last confirmed copy is kept in `storage`, so a
   return visit shows the board at once (as fromCache) and asks only for what changed since. Writes show at once
   (hasPendingWrites) and are undone locally if the server refuses or can't be reached; they are not queued offline. */
import type {
  DbAdapter,
  DbCollectionRef,
  DbDocRef,
  DbSnapshot,
  DbSnapshotMetadata,
} from "./adapter.ts";
import { clone, mergeDeep } from "./merge.ts";
import { DbError, WRITE_HEADER } from "./site-protocol.ts";
import { newUlid } from "./ulid.ts";

type Body = Record<string, unknown>;
interface Row {
  body: Body | null;
  seq: number;
}
interface WireDoc {
  c: string;
  id: string;
  body: Body | null;
  seq: number;
}
/** A write not yet confirmed: `body` is the whole doc (set) or the patch (update). */
interface Op {
  kind: keyof typeof METHOD;
  body?: Body;
}

export interface HttpDbOptions {
  /** The server's db route, e.g. "/api/db". */
  url: string;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  /** Where the last confirmed copy is kept between visits; null keeps none. */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  /** ms between polls while the page is in view. */
  pollMs?: number;
  /** True while the page is out of view: polls pause, and `wake` resumes them at once. */
  isHidden?: () => boolean;
  /** Calls back whenever the page comes back into view (or online), to poll right away. */
  onWake?: (poll: () => void) => void;
  setTimer?: (f: () => void, ms: number) => unknown;
}

const CACHE_VERSION = 1;
/** Coalesces saves of the offline copy: a burst of writes costs one. */
const SAVE_AFTER_MS = 1000;
const METHOD = { set: "PUT", update: "PATCH", delete: "DELETE" } as const;

export function createHttpDb(options: HttpDbOptions): DbAdapter & {
  /** Polls now; resolves once the page matches the server (or the server can't be reached). */
  sync(): Promise<void>;
} {
  const {
    url,
    fetch,
    storage = null,
    pollMs = 4000,
    isHidden = () => false,
    onWake,
    setTimer = (f: () => void, ms: number): unknown => setTimeout(f, ms),
  } = options;
  const cacheKey = `lifeboard-db:${url}`;
  const confirmed = new Map<string, Map<string, Row>>();
  /** collection -> doc id -> writes in flight, oldest first */
  const pending = new Map<string, Map<string, Op[]>>();
  const listeners = new Map<string, Set<(snap: DbSnapshot) => void>>();
  let seq = 0;
  /** true once the server confirmed the copy this load; false again while it can't be reached */
  let live = false;
  let loaded = false;
  let syncing: Promise<void> | null = null;
  let polling = false;

  const rowsOf = (c: string): Map<string, Row> => {
    let m = confirmed.get(c);
    if (!m) confirmed.set(c, (m = new Map<string, Row>()));
    return m;
  };
  /* only a newer write replaces a row: a poll that left before a write was confirmed must not undo it */
  const take = (d: WireDoc): boolean => {
    const rows = rowsOf(d.c);
    const cur = rows.get(d.id);
    if (cur && cur.seq >= d.seq) return false;
    rows.set(d.id, { body: d.body, seq: d.seq });
    return true;
  };

  (function restore() {
    const text = storage?.getItem(cacheKey);
    if (!text) return;
    try {
      const saved = JSON.parse(text) as {
        v: number;
        seq: number;
        docs: WireDoc[];
      };
      if (saved.v !== CACHE_VERSION) return;
      saved.docs.forEach(take);
      seq = saved.seq;
      loaded = true;
    } catch {
      /* a broken copy is dropped; the first poll loads everything */
    }
  })();
  let saveQueued = false;
  function save(): void {
    if (!storage || saveQueued) return;
    saveQueued = true;
    setTimer(() => {
      saveQueued = false;
      saveNow();
    }, SAVE_AFTER_MS);
  }
  function saveNow(): void {
    if (!storage) return;
    const docs: WireDoc[] = [];
    for (const [c, rows] of confirmed)
      for (const [id, r] of rows) if (r.body) docs.push({ c, id, ...r });
    try {
      storage.setItem(
        cacheKey,
        JSON.stringify({ v: CACHE_VERSION, seq, docs }),
      );
    } catch {
      /* storage full: the board still works, it just loads whole next visit */
    }
  }

  function view(c: string): Map<string, Body> {
    const out = new Map<string, Body>();
    for (const [id, r] of rowsOf(c)) if (r.body) out.set(id, r.body);
    for (const [id, ops] of pending.get(c) ?? [])
      for (const op of ops) {
        if (op.kind === "delete") out.delete(id);
        else if (op.kind === "set") out.set(id, op.body ?? {});
        else out.set(id, mergeDeep(out.get(id) ?? {}, op.body ?? {}));
      }
    return out;
  }
  const hasPending = (c: string): boolean => !!pending.get(c)?.size;
  const meta = (c: string): DbSnapshotMetadata => ({
    fromCache: !live,
    hasPendingWrites: hasPending(c),
  });
  const snapshotOf = (c: string): DbSnapshot => ({
    docs: [...view(c)].map(([id, body]) => ({ id, data: () => clone(body) })),
    metadata: meta(c),
  });
  function fire(c: string): void {
    if (!loaded) return;
    for (const f of listeners.get(c) ?? []) f(snapshotOf(c));
  }
  const fireAll = (): void => {
    for (const c of listeners.keys()) fire(c);
  };

  async function request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(url + path, {
        method,
        headers:
          method === "GET"
            ? {}
            : { "content-type": "application/json", [WRITE_HEADER]: "1" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: "no-store",
      });
    } catch {
      throw new DbError("unavailable", "the board's server can't be reached");
    }
    const out = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    if (!res.ok)
      throw new DbError(
        out?.error?.code ?? (res.status >= 500 ? "unavailable" : "failed"),
        out?.error?.message ?? `HTTP ${String(res.status)}`,
      );
    return out;
  }
  const docPath = (c: string, id?: string): string =>
    "/" +
    encodeURIComponent(c) +
    (id === undefined ? "" : "/" + encodeURIComponent(id));

  function sync(): Promise<void> {
    return (syncing ??= (async () => {
      const changed = new Set<string>();
      const wasLive = live,
        wasLoaded = loaded;
      try {
        for (;;) {
          const page = (await request("GET", `?since=${String(seq)}`)) as {
            seq: number;
            more: boolean;
            docs: WireDoc[];
          };
          if (page.seq < seq) {
            /* the server's counter went back: its database was replaced, so this copy says nothing about it */
            for (const c of confirmed.keys()) changed.add(c);
            confirmed.clear();
            seq = 0;
            continue;
          }
          for (const d of page.docs) if (take(d)) changed.add(d.c);
          seq = page.seq;
          if (!page.more) break;
        }
        live = loaded = true;
        if (changed.size) save();
      } catch {
        live = false;
      }
      if (wasLoaded !== loaded || wasLive !== live) fireAll();
      else for (const c of changed) fire(c);
    })().finally(() => {
      syncing = null;
    }));
  }
  function poll(): void {
    if (!isHidden()) void sync();
    setTimer(poll, pollMs);
  }
  function startPolling(): void {
    if (polling) return;
    polling = true;
    onWake?.(() => void sync());
    void sync().then(() => setTimer(poll, pollMs));
  }

  function write(c: string, id: string, op: Op): Promise<void> {
    let docs = pending.get(c);
    if (!docs) pending.set(c, (docs = new Map<string, Op[]>()));
    const inFlight = docs;
    inFlight.set(id, [...(inFlight.get(id) ?? []), op]);
    fire(c);
    const settle = (): void => {
      const left = (inFlight.get(id) ?? []).filter((o) => o !== op);
      if (left.length) inFlight.set(id, left);
      else inFlight.delete(id);
    };
    return request(METHOD[op.kind], docPath(c, id), op.body).then(
      (row) => {
        take(row as WireDoc);
        settle();
        save();
        fire(c);
      },
      (e: unknown) => {
        settle();
        fire(c);
        throw e;
      },
    );
  }
  /** `online()` from the server; while it can't be reached, `cached()` from this page's copy. */
  async function orCached<T>(
    online: () => Promise<T>,
    cached: () => T,
  ): Promise<T> {
    try {
      return await online();
    } catch (e) {
      if (e instanceof DbError && e.code === "unavailable") return cached();
      throw e;
    }
  }
  const CONFIRMED: DbSnapshotMetadata = {
    fromCache: false,
    hasPendingWrites: false,
  };

  const collection = (c: string): DbCollectionRef => ({
    doc(id = newUlid()): DbDocRef {
      return {
        id,
        get() {
          const found = (
            body: Body | null | undefined,
            metadata: DbSnapshotMetadata,
          ) => ({
            exists: !!body,
            data: () => (body ? clone(body) : undefined),
            metadata,
          });
          return orCached(
            async () => {
              const r = (await request("GET", docPath(c, id))) as {
                exists: boolean;
                body?: Body;
              };
              return found(r.exists ? r.body : null, CONFIRMED);
            },
            () => found(view(c).get(id), { ...meta(c), fromCache: true }),
          );
        },
        set: (body) => write(c, id, { kind: "set", body: clone(body) as Body }),
        update: (patch) =>
          write(c, id, { kind: "update", body: clone(patch) as Body }),
        delete: () => write(c, id, { kind: "delete" }),
      };
    },
    get: () =>
      orCached<DbSnapshot>(
        async () => {
          const r = (await request("GET", docPath(c))) as { docs: WireDoc[] };
          return {
            docs: r.docs.map((d) => ({ id: d.id, data: () => clone(d.body) })),
            metadata: CONFIRMED,
          };
        },
        () => ({ ...snapshotOf(c), metadata: { ...meta(c), fromCache: true } }),
      ),
    onSnapshot(next) {
      let set = listeners.get(c);
      if (!set) listeners.set(c, (set = new Set()));
      set.add(next);
      if (loaded)
        void Promise.resolve().then(() => {
          if (set.has(next)) next(snapshotOf(c));
        });
      startPolling();
      return () => {
        set.delete(next);
      };
    },
  });

  return { collection, sync };
}
