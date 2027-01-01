/* The board's database on a host that gives the page plain HTTP and SQL (a ChatGPT Site): every doc is one row, and
   every write takes the next number of one counter, so a page asks "what changed since N" instead of holding a socket.
   A delete keeps the row with a null body, so a page that was away still hears about it. */
import { mergeDeep, isPlainObject } from "./merge.ts";
import { DbError } from "./site-protocol.ts";

/** The subset of a SQL database the server uses: Cloudflare D1's statement API (node:sqlite is wrapped to match). */
export type SqlValue = string | number | null;
export interface SqlStatement {
  bind(...values: SqlValue[]): SqlStatement;
  all(): Promise<{ results: unknown[] }>;
  first(): Promise<unknown>;
  run(): Promise<unknown>;
}
export interface SqlDb {
  prepare(sql: string): SqlStatement;
  /** Runs the statements in one transaction. */
  batch(statements: SqlStatement[]): Promise<unknown>;
}

export const SCHEMA_SQL = [
  "CREATE TABLE IF NOT EXISTS lb_docs (collection TEXT NOT NULL, id TEXT NOT NULL, body TEXT, seq INTEGER NOT NULL, PRIMARY KEY (collection, id))",
  "CREATE INDEX IF NOT EXISTS lb_docs_seq ON lb_docs (seq)",
  "CREATE TABLE IF NOT EXISTS lb_seq (one INTEGER PRIMARY KEY CHECK (one = 1), seq INTEGER NOT NULL)",
  "INSERT OR IGNORE INTO lb_seq (one, seq) VALUES (1, 0)",
];

export type Body = Record<string, unknown>;
/** One doc as stored: `body` null once deleted. `seq` is the counter value of its last write. */
export interface DocRow {
  collection: string;
  id: string;
  body: Body | null;
  seq: number;
}

const MAX_NAME = 512;
function checkName(kind: string, name: string): void {
  if (!name || name.length > MAX_NAME)
    throw new DbError("invalid_argument", `bad ${kind}`);
}
function checkBody(body: unknown): asserts body is Body {
  if (!isPlainObject(body))
    throw new DbError("invalid_argument", "a doc must be an object");
}

interface RawRow {
  collection: string;
  id: string;
  body: string | null;
  seq: number;
}
const rowOf = (r: RawRow): DocRow => ({
  collection: r.collection,
  id: r.id,
  body: r.body == null ? null : (JSON.parse(r.body) as Body),
  seq: r.seq,
});

/** Rows per changes() answer; the caller asks again from the last seq while `more`. */
const PAGE = 2000;

/** Docs over a SqlDb. Creates its tables on first use; with `seed`, fills an empty database once. */
export function createDocStore(
  sql: SqlDb,
  seed?: () => Record<string, Record<string, Body>>,
) {
  let ready: Promise<void> | null = null;
  const init = (): Promise<void> =>
    (ready ??= (async () => {
      await sql.batch(SCHEMA_SQL.map((s) => sql.prepare(s)));
      if (!seed) return;
      const any = await sql
        .prepare("SELECT 1 AS x FROM lb_docs LIMIT 1")
        .first();
      if (any) return;
      /* one transaction: a seed that fails leaves the database empty, so the next request seeds it again */
      await sql.batch(
        Object.entries(seed()).flatMap(([c, docs]) =>
          Object.entries(docs).flatMap(([id, body]) => writeStmt(c, id, body)),
        ),
      );
    })().catch((e: unknown) => {
      ready = null;
      throw e;
    }));

  /* bump the counter, then stamp the row with it: one transaction. With `expectSeq`, an existing row is replaced only
     while its seq is still that one (-1: only if there is no row), so a read-merge-write can't drop a write between. */
  const writeStmt = (
    c: string,
    id: string,
    body: Body | null,
    expectSeq?: number,
  ) => [
    sql.prepare("UPDATE lb_seq SET seq = seq + 1 WHERE one = 1"),
    sql
      .prepare(
        "INSERT INTO lb_docs (collection, id, body, seq) VALUES (?, ?, ?, (SELECT seq FROM lb_seq WHERE one = 1)) " +
          "ON CONFLICT (collection, id) DO UPDATE SET body = excluded.body, seq = excluded.seq" +
          (expectSeq === undefined ? "" : " WHERE lb_docs.seq = ?"),
      )
      .bind(
        c,
        id,
        body == null ? null : JSON.stringify(body),
        ...(expectSeq === undefined ? [] : [expectSeq]),
      ),
  ];

  async function read(c: string, id: string): Promise<DocRow | null> {
    await init();
    const r = (await sql
      .prepare(
        "SELECT collection, id, body, seq FROM lb_docs WHERE collection = ? AND id = ?",
      )
      .bind(c, id)
      .first()) as RawRow | null;
    return r ? rowOf(r) : null;
  }
  async function write(
    c: string,
    id: string,
    body: Body | null,
  ): Promise<DocRow> {
    checkName("collection", c);
    checkName("id", id);
    await init();
    await sql.batch(writeStmt(c, id, body));
    const row = await read(c, id);
    if (!row) throw new DbError("internal", "write not found");
    return row;
  }

  return {
    /** Every row written after `since` (deletes included), oldest first, and the counter as of the answer. */
    async changes(
      since: number,
    ): Promise<{ seq: number; docs: DocRow[]; more: boolean }> {
      await init();
      const top = (await sql
        .prepare("SELECT seq FROM lb_seq WHERE one = 1")
        .first()) as { seq: number } | null;
      const seq = top?.seq ?? 0;
      const results = (
        await sql
          .prepare(
            "SELECT collection, id, body, seq FROM lb_docs WHERE seq > ? AND seq <= ? ORDER BY seq LIMIT ?",
          )
          .bind(since, seq, PAGE + 1)
          .all()
      ).results as RawRow[];
      const more = results.length > PAGE;
      const docs = results.slice(0, PAGE).map(rowOf);
      return { seq: more ? (docs.at(-1)?.seq ?? seq) : seq, docs, more };
    },
    /** The collection's live docs. */
    async list(c: string): Promise<DocRow[]> {
      await init();
      const results = (
        await sql
          .prepare(
            "SELECT collection, id, body, seq FROM lb_docs WHERE collection = ? AND body IS NOT NULL ORDER BY id",
          )
          .bind(c)
          .all()
      ).results as RawRow[];
      return results.map(rowOf);
    },
    /** Collection names with their live doc counts. */
    async collections(): Promise<{ collection: string; count: number }[]> {
      await init();
      return (
        await sql
          .prepare(
            "SELECT collection, COUNT(*) AS count FROM lb_docs WHERE body IS NOT NULL GROUP BY collection ORDER BY collection",
          )
          .all()
      ).results as { collection: string; count: number }[];
    },
    /** The doc, or null when absent or deleted. */
    async get(c: string, id: string): Promise<DocRow | null> {
      const row = await read(c, id);
      return row?.body ? row : null;
    },
    set(c: string, id: string, body: unknown): Promise<DocRow> {
      checkBody(body);
      return write(c, id, body);
    },
    /** Merges into the stored doc (an absent one starts empty), as the artifact db's update does. `check` sees the
        merged doc first and throws to refuse it. A write that lands between the read and this write makes it merge again. */
    async update(
      c: string,
      id: string,
      patch: unknown,
      check?: (merged: Body) => void,
    ): Promise<DocRow> {
      checkBody(patch);
      checkName("collection", c);
      checkName("id", id);
      for (let attempt = 0; attempt < 5; attempt++) {
        const cur = await read(c, id);
        const merged = mergeDeep(cur?.body ?? {}, patch);
        check?.(merged);
        await sql.batch(writeStmt(c, id, merged, cur?.seq ?? -1));
        const row = await read(c, id);
        if (row && JSON.stringify(row.body) === JSON.stringify(merged))
          return row;
      }
      throw new DbError("aborted", "the doc kept changing; try again");
    },
    delete(c: string, id: string): Promise<DocRow> {
      return write(c, id, null);
    },
  };
}
export type DocStore = ReturnType<typeof createDocStore>;
