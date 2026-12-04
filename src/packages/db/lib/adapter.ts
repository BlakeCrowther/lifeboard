/* The artifact db as the page gets it from `window.claude.use('db')`: the only boundary the store talks through.
   The fake (fake-db.ts) implements the same shape in memory. The runtime's own typings (the `db` capability's db.d.ts)
   are the authority; only the parts the store uses are typed here. */

/** Where a delivery came from. `fromCache`: the db hasn't confirmed it (a copy saved on an earlier visit, or delivered
    while the db can't be reached). `hasPendingWrites`: it includes this page's own writes the db hasn't confirmed yet. */
export interface DbSnapshotMetadata {
  readonly fromCache: boolean;
  readonly hasPendingWrites: boolean;
}
export interface DbSnapshotDoc {
  readonly id: string;
  data(): unknown;
}
export interface DbSnapshot {
  readonly docs: readonly DbSnapshotDoc[];
  /** Missing only from adapters without a cache; read as confirmed. */
  readonly metadata?: DbSnapshotMetadata;
}
export interface DbDocSnapshot {
  /** False for a missing doc (and one this viewer can't see). */
  readonly exists: boolean;
  data(): unknown;
  readonly metadata?: DbSnapshotMetadata;
}
export interface DbDocRef {
  readonly id: string;
  /** Reads the doc once. */
  get(): Promise<DbDocSnapshot>;
  /** Replaces the doc whole, creating it if absent. Last writer wins; the db has no create-if-absent and no transactions. */
  set(body: object): Promise<unknown>;
  /** Merge into the stored doc; nested objects merge key by key. */
  update(patch: object): Promise<unknown>;
  delete(): Promise<unknown>;
}
export interface DbCollectionRef {
  /** No id: a fresh id the db picks. */
  doc(id?: string): DbDocRef;
  /** Reads the whole collection once. */
  get(): Promise<DbSnapshot>;
  /** Calls `next` with every doc now and after each change. */
  onSnapshot(
    next: (snap: DbSnapshot) => void,
    error?: (err: { code?: string } | undefined) => void,
  ): unknown;
}
export interface DbAdapter {
  collection(name: string): DbCollectionRef;
}
