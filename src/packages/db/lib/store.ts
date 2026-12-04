/* Data layer over the artifact db: one live listener per store collection, validated on load, optimistic local
   writes (rolled back if the db refuses), one write at a time per document, and undo. It also knows since when every
   collection is confirmed by the db (not a saved copy), and can re-read them all, for writes that must not come from
   stale data (frozen days); a doc several devices change (board prefs) is rewritten from the db's copy, read just before. */
import type {
  DbAdapter,
  DbDocRef,
  DbSnapshotDoc,
  DbSnapshotMetadata,
} from "./adapter.ts";
import {
  STORE_COLLECTIONS,
  type CollectionDoc,
  type StoreCollection,
} from "./schemas.ts";
import { validate } from "./validate.ts";

export type StoredDoc<C extends StoreCollection> = CollectionDoc<C> & {
  id: string;
};
type Body = Record<string, unknown>;

/** loading → ready once every collection has delivered; slow after a wait; nodb outside claude.ai; error if a listener fails. */
export type StoreStatus = "loading" | "slow" | "ready" | "nodb" | "error";
export interface StoreState {
  status: StoreStatus;
  err: string | null | undefined;
  readonly got: Set<StoreCollection>;
}

/** What a write touched first, so undo can put it back. `before` null = the doc didn't exist. */
export interface UndoEntry {
  c: StoreCollection;
  id: string;
  before: Body | null;
}
export type UndoRecord = UndoEntry[];

export class InvalidDocError extends Error {
  readonly code = "invalid_doc";
}

export interface StoreOptions {
  /** Called once by start(); null or a null result means there is no db here. */
  connect: () => Promise<DbAdapter | null> | DbAdapter | null;
  slowAfterMs?: number;
  warn?: (message: string, detail: unknown) => void;
  /** epoch ms now; tests set it */
  now?: () => number;
}

const clone = <T>(o: T): T =>
  o == null ? o : (JSON.parse(JSON.stringify(o)) as T);
const isPlainObject = (v: unknown): boolean =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** A delivered doc's body; null when reading it throws. */
const bodyOf = (doc: { data(): unknown }): unknown => {
  try {
    return doc.data();
  } catch {
    return null;
  }
};
/** Reads a doc from the db now; rejects with code 'unavailable' (and `unconfirmed` as the message) when the db can't confirm the read. */
async function readConfirmed(
  ref: DbDocRef,
  unconfirmed: string,
): Promise<{ exists: boolean; body: unknown }> {
  const found = await ref.get();
  if (found.metadata?.fromCache)
    throw Object.assign(new Error(unconfirmed), { code: "unavailable" });
  return { exists: found.exists, body: found.exists ? bodyOf(found) : null };
}

export function createStore(options: StoreOptions) {
  const {
    connect,
    slowAfterMs = 10000,
    warn = (m, d) => {
      console.warn(m, d);
    },
    now = Date.now,
  } = options;
  const raw = new Map<StoreCollection, Map<string, Body>>(
    STORE_COLLECTIONS.map((c) => [c, new Map()]),
  );
  const bad = new Map<StoreCollection, Map<string, string>>(
    STORE_COLLECTIONS.map((c) => [c, new Map()]),
  );
  const state: StoreState = { status: "loading", err: null, got: new Set() };
  let db: DbAdapter | null = null;
  let onChange: () => void = () => undefined;
  const docsOf = (c: StoreCollection): Map<string, Body> =>
    raw.get(c) ?? new Map<string, Body>();
  /** when each collection last matched the db as the db itself confirmed it (epoch ms); absent while it may be stale */
  const confirmedAt = new Map<StoreCollection, number>();
  /** listener deliveries per collection, so a one-off read that a delivery overtook is dropped */
  const deliveries = new Map<StoreCollection, number>();

  /* a collection's docs as delivered: valid ones replace the loaded set, keeping optimistic bodies for docs with writes in flight */
  function apply(c: StoreCollection, docs: readonly DbSnapshotDoc[]): void {
    const good = new Map<string, Body>(),
      skipped = new Map<string, string>();
    for (const d of docs) {
      const body = bodyOf(d);
      const why = validate(c, body);
      if (why) skipped.set(d.id, why);
      else good.set(d.id, body as Body);
    }
    const prev = docsOf(c);
    for (const [key, n] of inFlight) {
      const [pc, pid = ""] = key.split("/");
      const optimistic = prev.get(pid);
      if (
        pc === c &&
        n > 0 &&
        optimistic &&
        !good.has(pid) &&
        !skipped.has(pid)
      )
        good.set(pid, optimistic);
    }
    raw.set(c, good);
    bad.set(c, skipped);
    if (skipped.size)
      warn(
        `[lifeboard] skipped ${String(skipped.size)} invalid ${c} doc(s):`,
        Object.fromEntries(skipped),
      );
  }
  /* A copy the db hasn't confirmed (a saved copy, or one sent while it can't be reached) makes the collection unconfirmed.
     One that carries this page's own unconfirmed writes says nothing about the rest, so it leaves the mark as it was. */
  function noteSource(
    c: StoreCollection,
    metadata: DbSnapshotMetadata | undefined,
  ): void {
    if (metadata?.fromCache) confirmedAt.delete(c);
    else if (!metadata?.hasPendingWrites) confirmedAt.set(c, now());
  }

  function start(changed: () => void): void {
    onChange = changed;
    const timer = setTimeout(() => {
      if (state.status === "loading") {
        state.status = "slow";
        onChange();
      }
    }, slowAfterMs);
    const noDb = (): void => {
      clearTimeout(timer);
      state.status = "nodb";
      onChange();
    };
    let pending: ReturnType<typeof connect>;
    try {
      pending = connect();
    } catch {
      noDb();
      return;
    }
    if (pending === null) {
      noDb();
      return;
    }
    Promise.resolve(pending)
      .then((adapter) => {
        if (!adapter) {
          noDb();
          return;
        }
        db = adapter;
        for (const c of STORE_COLLECTIONS) {
          adapter.collection(c).onSnapshot(
            (snap) => {
              deliveries.set(c, (deliveries.get(c) ?? 0) + 1);
              apply(c, snap.docs);
              noteSource(c, snap.metadata);
              state.got.add(c);
              if (
                state.got.size === STORE_COLLECTIONS.length &&
                (state.status === "loading" || state.status === "slow")
              ) {
                clearTimeout(timer);
                state.status = "ready";
              }
              onChange();
            },
            (e) => {
              clearTimeout(timer);
              state.status = "error";
              state.err = e?.code;
              onChange();
            },
          );
        }
      })
      .catch(noDb);
  }

  /* reads: valid docs only */
  const all = <C extends StoreCollection>(c: C): StoredDoc<C>[] =>
    [...docsOf(c)].map(([id, b]) => ({ id, ...b }) as StoredDoc<C>);
  const get = <C extends StoreCollection>(
    c: C,
    id: string,
  ): StoredDoc<C> | null => {
    const b = docsOf(c).get(id);
    return b ? ({ id, ...b } as StoredDoc<C>) : null;
  };
  /** Invalid docs the listeners left out: total and per collection. */
  const skipped = (): {
    n: number;
    by: Partial<Record<StoreCollection, number>>;
  } => {
    const by: Partial<Record<StoreCollection, number>> = {};
    let n = 0;
    for (const [c, m] of bad)
      if (m.size) {
        by[c] = m.size;
        n += m.size;
      }
    return { n, by };
  };

  /* writes */
  const chains = new Map<
    string,
    Promise<unknown>
  >(); /* per-doc promise chain */
  const inFlight = new Map<
    string,
    number
  >(); /* per-doc writes not yet settled */
  function queue<T>(
    c: StoreCollection,
    id: string,
    write: () => Promise<T>,
  ): Promise<T> {
    const key = c + "/" + id;
    inFlight.set(key, (inFlight.get(key) ?? 0) + 1);
    const p = (chains.get(key) ?? Promise.resolve())
      .catch(() => undefined)
      .then(write);
    const settle = (): void => {
      const left = (inFlight.get(key) ?? 1) - 1;
      if (left) {
        inFlight.set(key, left);
        return;
      }
      inFlight.delete(key);
      if (chains.get(key) === tail) chains.delete(key);
    };
    const tail = p.then(
      (v) => {
        settle();
        return v;
      },
      (e: unknown) => {
        settle();
        throw e;
      },
    );
    chains.set(key, tail);
    return tail;
  }
  const requireDb = (): DbAdapter => {
    if (!db) throw new Error("db not connected");
    return db;
  };
  const newId = (c: StoreCollection): string =>
    db
      ? db.collection(c).doc().id
      : "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function rollback(c: StoreCollection, id: string, before: Body | null): void {
    if (before === null) docsOf(c).delete(id);
    else docsOf(c).set(id, before);
    onChange();
  }
  const note = (
    rec: UndoRecord | undefined,
    c: StoreCollection,
    id: string,
    before: Body | null,
  ): void => {
    if (rec && !rec.some((r) => r.c === c && r.id === id))
      rec.push({ c, id, before: clone(before) });
  };
  const invalid = (
    c: StoreCollection,
    body: unknown,
  ): InvalidDocError | null => {
    const why = validate(c, body);
    return why ? new InvalidDocError(`${c}: ${why}`) : null;
  };

  /** Adds a doc (stamping created_at if missing). Resolves to its id. */
  function create<C extends StoreCollection>(
    c: C,
    body: Partial<CollectionDoc<C>>,
    rec?: UndoRecord,
    id?: string,
  ): Promise<string> {
    const docId = id ?? newId(c);
    const full: Body = {
      ...body,
      created_at: (body as Body)["created_at"] ?? Date.now(),
    };
    const err = invalid(c, full);
    if (err) return Promise.reject(err);
    note(rec, c, docId, null);
    docsOf(c).set(docId, full);
    onChange();
    return queue(c, docId, () =>
      requireDb().collection(c).doc(docId).set(full),
    ).then(
      () => docId,
      (e: unknown) => {
        rollback(c, docId, null);
        throw e;
      },
    );
  }
  /** Replaces a doc whole. */
  function put<C extends StoreCollection>(
    c: C,
    id: string,
    body: CollectionDoc<C> | Body,
    rec?: UndoRecord,
  ): Promise<unknown> {
    const err = invalid(c, body);
    if (err) return Promise.reject(err);
    const cur = docsOf(c).get(id);
    const before = cur ? clone(cur) : null;
    note(rec, c, id, before);
    docsOf(c).set(id, clone(body as Body));
    onChange();
    return queue(c, id, () =>
      requireDb().collection(c).doc(id).set(body),
    ).catch((e: unknown) => {
      rollback(c, id, before);
      throw e;
    });
  }
  /** Merges into the loaded doc. A patch carrying an object (recurrence_rule) is written whole with set,
      because the db's update merges nested objects and would leave stale rule keys behind. */
  function patch<C extends StoreCollection>(
    c: C,
    id: string,
    changes: Partial<CollectionDoc<C>> | Body,
    rec?: UndoRecord,
  ): Promise<unknown> {
    const cur = docsOf(c).get(id);
    if (!cur)
      return Promise.reject(new InvalidDocError(`${c}/${id} is not loaded`));
    const p = changes as Body;
    const next: Body = { ...cur, ...p };
    if (
      !Object.keys(p).some(
        (k) => JSON.stringify(cur[k]) !== JSON.stringify(p[k]),
      )
    )
      return Promise.resolve();
    const err = invalid(c, next);
    if (err) return Promise.reject(err);
    const before = clone(cur);
    note(rec, c, id, before);
    docsOf(c).set(id, next);
    onChange();
    const whole = Object.values(p).some(isPlainObject);
    return queue(c, id, () => {
      const ref = requireDb().collection(c).doc(id);
      return whole ? ref.set(next) : ref.update(p);
    }).catch((e: unknown) => {
      rollback(c, id, before);
      throw e;
    });
  }
  function remove(
    c: StoreCollection,
    id: string,
    rec?: UndoRecord,
  ): Promise<unknown> {
    const cur = docsOf(c).get(id);
    const before = cur ? clone(cur) : null;
    note(rec, c, id, before);
    docsOf(c).delete(id);
    onChange();
    return queue(c, id, () => requireDb().collection(c).doc(id).delete()).catch(
      (e: unknown) => {
        rollback(c, id, before);
        throw e;
      },
    );
  }
  /**
   * Writes a doc only if the db has none with that id, read from the db right before the write (the db has no
   * create-if-absent). Resolves true when written, false when one exists (it then replaces any local copy). Rejects
   * without writing when the db can't confirm the read. Not optimistic: nothing shows until the write is done. Two
   * pages writing the same id between one's read and its write still both write, and the later write stands.
   */
  function createIfAbsent<C extends StoreCollection>(
    c: C,
    id: string,
    body: Partial<CollectionDoc<C>>,
  ): Promise<boolean> {
    const full: Body = {
      ...body,
      created_at: (body as Body)["created_at"] ?? now(),
    };
    const err = invalid(c, full);
    if (err) return Promise.reject(err);
    return queue(c, id, async () => {
      const ref = requireDb().collection(c).doc(id);
      const existing = await readConfirmed(
        ref,
        `${c}/${id}: the db could not confirm it is absent`,
      );
      if (existing.exists) {
        if (!validate(c, existing.body)) {
          docsOf(c).set(id, existing.body as Body);
          onChange();
        }
        return false;
      }
      await ref.set(full);
      docsOf(c).set(id, full);
      onChange();
      return true;
    });
  }

  /**
   * Replaces a doc with `change(current)`, where `current` is the doc as the db holds it, read right before the write
   * (null when there is none), so a change made elsewhere that this page never received is kept rather than overwritten
   * by its stale copy. Shows `change(loaded copy)` at once and puts the loaded copy back if the write fails. Rejects
   * without writing when the db can't confirm the read. `change` must be pure: it runs twice. Two pages rewriting the
   * same doc between one's read and its write still both write, and the later write stands.
   */
  function rewrite<C extends StoreCollection>(
    c: C,
    id: string,
    change: (current: Body | null) => CollectionDoc<C> | Body,
    rec?: UndoRecord,
  ): Promise<unknown> {
    const cur = docsOf(c).get(id) ?? null;
    const shown = change(cur ? clone(cur) : null);
    const err = invalid(c, shown);
    if (err) return Promise.reject(err);
    const before = cur ? clone(cur) : null;
    note(rec, c, id, before);
    docsOf(c).set(id, clone(shown as Body));
    onChange();
    return queue(c, id, async () => {
      const ref = requireDb().collection(c).doc(id);
      const { body: stored } = await readConfirmed(
        ref,
        `${c}/${id}: the db could not confirm what it holds`,
      );
      const next = change(isPlainObject(stored) ? (stored as Body) : null);
      const bad = invalid(c, next);
      if (bad) throw bad;
      await ref.set(next);
      docsOf(c).set(id, clone(next as Body));
      onChange();
    }).catch((e: unknown) => {
      rollback(c, id, before);
      throw e;
    });
  }

  /**
   * The instant (epoch ms) since which every collection is known to match the db: the oldest of their last confirmed
   * deliveries. Null while any collection holds only an unconfirmed copy.
   */
  function confirmedSince(): number | null {
    let oldest = Infinity;
    for (const c of STORE_COLLECTIONS) {
      const at = confirmedAt.get(c);
      if (at == null) return null;
      oldest = Math.min(oldest, at);
    }
    return Number.isFinite(oldest) ? oldest : null;
  }

  let resyncing: Promise<void> | null = null;
  /**
   * Reads every collection once from the db and loads what it confirms, so a page whose listeners went quiet (asleep,
   * or a connection lost without notice) catches up. A collection whose listener delivered meanwhile keeps that delivery.
   */
  function resync(): Promise<void> {
    if (resyncing) return resyncing;
    const adapter = db;
    if (!adapter) return Promise.resolve();
    resyncing = Promise.allSettled(
      STORE_COLLECTIONS.map((c) => {
        const before = deliveries.get(c) ?? 0;
        return adapter
          .collection(c)
          .get()
          .then((snap) => {
            if (
              (deliveries.get(c) ?? 0) !== before ||
              snap.metadata?.fromCache ||
              snap.metadata?.hasPendingWrites
            )
              return;
            apply(c, snap.docs);
            confirmedAt.set(c, now());
          });
      }),
    ).then(() => {
      resyncing = null;
      onChange();
    });
    return resyncing;
  }

  /** Puts every recorded doc back the way it was, newest first. */
  function undo(rec: UndoRecord): Promise<unknown[]> {
    return Promise.all(
      rec
        .slice()
        .reverse()
        .map(({ c, id, before }) =>
          before ? put(c, id, before) : remove(c, id),
        ),
    );
  }

  return {
    COLS: STORE_COLLECTIONS,
    start,
    all,
    get,
    skipped,
    create,
    createIfAbsent,
    rewrite,
    put,
    patch,
    remove,
    undo,
    newId,
    confirmedSince,
    resync,
    state,
    /** True once connected to a db. */
    get ready(): boolean {
      return !!db;
    },
  };
}
export type Store = ReturnType<typeof createStore>;
