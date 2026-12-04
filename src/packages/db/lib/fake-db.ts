/* In-memory stand-in for the artifact db: same shape as `window.claude.use('db')`. Writes land in `data`
   (the seed object itself, so a page or test can read what was saved) and every listener of that collection hears them. */
import type {
  DbAdapter,
  DbCollectionRef,
  DbSnapshot,
  DbSnapshotMetadata,
} from "./adapter.ts";

/** collection -> doc id -> body */
export type FakeData = Record<string, Record<string, object> | undefined>;

export interface FakeDb extends DbAdapter {
  readonly data: FakeData;
  /** The next `count` writes (set, update or delete) reject with `{ code }` and change nothing. */
  failNextWrites(count: number, code?: string): void;
  /** A change made elsewhere (another device): stored and delivered to listeners. null deletes. */
  remoteWrite(collection: string, id: string, body: object | null): void;
  /** A page that is asleep or lost its connection without noticing: while held, listeners hear nothing (writes and
      one-off reads still reach `data`). Releasing delivers every collection as it stands. */
  holdDeliveries(held: boolean): void;
  /** Delivers `docs` to the collection's listeners as an unconfirmed copy (fromCache), as on a return visit. */
  deliverCached(collection: string, docs: Record<string, object>): void;
  /** While on, one-off reads of a doc answer from this page's saved copy (`cached`, else the data) as unconfirmed
      (fromCache), as on a device that is offline. */
  readFromCache(on: boolean, cached?: FakeData): void;
}

const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/* Like the artifact db's update: nested objects merge key by key instead of being replaced. */
function mergeDeep(
  target: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    const cur = out[k];
    out[k] = isPlainObject(v) && isPlainObject(cur) ? mergeDeep(cur, v) : v;
  }
  return out;
}

const CONFIRMED: DbSnapshotMetadata = {
  fromCache: false,
  hasPendingWrites: false,
};
const CACHED: DbSnapshotMetadata = { fromCache: true, hasPendingWrites: false };

export function createFakeDb(seed: FakeData = {}): FakeDb {
  const data = seed;
  const listeners = new Map<string, ((snap: DbSnapshot) => void)[]>();
  let failures: { left: number; code: string } = { left: 0, code: "failed" };
  let counter = 0;
  let held = false;
  let offline: { cached: FakeData | undefined } | null = null;

  const docsOf = (c: string): Record<string, object> => (data[c] ??= {});
  const snapshotOf = (
    docs: Record<string, object>,
    metadata: DbSnapshotMetadata,
  ): DbSnapshot => ({
    docs: Object.entries(docs).map(([id, body]) => ({
      id,
      data: () => clone(body),
    })),
    metadata,
  });
  const snapshot = (c: string): DbSnapshot =>
    snapshotOf(data[c] ?? {}, CONFIRMED);
  const fire = (c: string): void => {
    if (!held) for (const f of listeners.get(c) ?? []) f(snapshot(c));
  };
  const write = (c: string, change: () => void): Promise<void> => {
    if (failures.left > 0) {
      failures.left--;
      return Promise.reject(
        Object.assign(new Error("fake db write refused"), {
          code: failures.code,
        }),
      );
    }
    change();
    fire(c);
    return Promise.resolve();
  };

  const collection = (c: string): DbCollectionRef => ({
    onSnapshot(next) {
      const list = listeners.get(c) ?? [];
      list.push(next);
      listeners.set(c, list);
      setTimeout(() => {
        if (!held) next(snapshot(c));
      });
      return () => {
        listeners.set(
          c,
          (listeners.get(c) ?? []).filter((f) => f !== next),
        );
      };
    },
    get: () => Promise.resolve(snapshot(c)),
    doc(
      id = "m" +
        (++counter).toString(36) +
        Math.random().toString(36).slice(2, 8),
    ) {
      return {
        id,
        get: () => {
          const body = offline
            ? (offline.cached ?? data)[c]?.[id]
            : data[c]?.[id];
          return Promise.resolve({
            exists: !!body,
            data: () => (body ? clone(body) : undefined),
            metadata: offline ? CACHED : CONFIRMED,
          });
        },
        set: (body) =>
          write(c, () => {
            docsOf(c)[id] = clone(body);
          }),
        update: (patch) =>
          write(c, () => {
            docsOf(c)[id] = mergeDeep(
              { ...docsOf(c)[id] },
              clone(patch) as Record<string, unknown>,
            );
          }),
        delete: () =>
          write(c, () => {
            Reflect.deleteProperty(docsOf(c), id);
          }),
      };
    },
  });

  return {
    data,
    collection,
    failNextWrites(count, code = "failed") {
      failures = { left: count, code };
    },
    remoteWrite(c, id, body) {
      if (body === null) Reflect.deleteProperty(docsOf(c), id);
      else docsOf(c)[id] = clone(body);
      fire(c);
    },
    holdDeliveries(on) {
      held = on;
      if (!on) for (const c of listeners.keys()) fire(c);
    },
    readFromCache(on, cached) {
      offline = on ? { cached } : null;
    },
    deliverCached(c, docs) {
      for (const f of listeners.get(c) ?? []) f(snapshotOf(docs, CACHED));
    },
  };
}
