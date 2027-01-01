// Node only: node:sqlite behind the SqlDb shape the site server takes, for the local Site preview and tests.
import { DatabaseSync } from "node:sqlite";
import type { SqlDb, SqlStatement, SqlValue } from "./lib/doc-server.ts";

/** `path` ":memory:" (the default) keeps nothing on disk. */
export function nodeSqlite(path = ":memory:"): SqlDb {
  const db = new DatabaseSync(path);
  const statement = (sql: string, values: SqlValue[] = []): SqlStatement => ({
    bind: (...more) => statement(sql, [...values, ...more]),
    all: () => Promise.resolve({ results: db.prepare(sql).all(...values) }),
    first: () => Promise.resolve(db.prepare(sql).get(...values) ?? null),
    run: () => Promise.resolve(db.prepare(sql).run(...values)),
  });
  return {
    prepare: (sql) => statement(sql),
    batch: (statements) => {
      db.exec("BEGIN");
      try {
        const out = statements.map((s) => s.run());
        db.exec("COMMIT");
        return Promise.all(out);
      } catch (e) {
        db.exec("ROLLBACK");
        return Promise.reject(e instanceof Error ? e : new Error(String(e)));
      }
    },
  };
}
