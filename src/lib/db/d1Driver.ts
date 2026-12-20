import { Effect } from "effect";
import { DbError, type SqlDriver, type SqlParam, type SqlRow, type SqlStatement } from "./driver";

export interface D1StatementLike {
  bind: (...values: unknown[]) => D1StatementLike;
  all: () => Promise<{ results?: unknown[] }>;
  run: () => Promise<unknown>;
}

export interface D1DatabaseLike {
  prepare: (sql: string) => D1StatementLike;
  batch?: (statements: readonly D1StatementLike[]) => Promise<unknown>;
  exec: (sql: string) => Promise<unknown>;
}

function toSqlRow(raw: unknown): SqlRow {
  const out: SqlRow = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw) as [string, unknown][]) {
    if (typeof v === "string" || typeof v === "number" || v === null) {
      out[k] = v;
    } else if (typeof v === "boolean") {
      out[k] = v ? 1 : 0;
    } else {
      out[k] = null;
    }
  }
  return out;
}

export function makeD1Driver(db: D1DatabaseLike): SqlDriver {
  return {
    query: (sql: string, params: readonly SqlParam[] = []) =>
      Effect.tryPromise({
        try: async () => {
          const stmt = db.prepare(sql);
          const bound = params.length > 0 ? stmt.bind(...params) : stmt;
          const res = await bound.all();
          return (res.results ?? []).map(toSqlRow);
        },
        catch: (cause) => new DbError({ message: "D1 query failed", cause }),
      }),

    execute: (sql: string, params: readonly SqlParam[] = []) =>
      Effect.tryPromise({
        try: async () => {
          const stmt = db.prepare(sql);
          const bound = params.length > 0 ? stmt.bind(...params) : stmt;
          await bound.run();
        },
        catch: (cause) => new DbError({ message: "D1 execute failed", cause }),
      }),

    batch: (statements: readonly SqlStatement[]) =>
      Effect.tryPromise({
        try: async () => {
          if (statements.length === 0) return;
          const prepared = statements.map((item) => {
            const stmt = db.prepare(item.sql);
            return item.params && item.params.length > 0 ? stmt.bind(...item.params) : stmt;
          });
          if (typeof db.batch === "function") {
            await db.batch(prepared);
            return;
          }
          for (const stmt of prepared) {
            await stmt.run();
          }
        },
        catch: (cause) => new DbError({ message: "D1 batch failed", cause }),
      }),

    execScript: (script: string) =>
      Effect.tryPromise({
        try: async () => {
          await db.exec(script);
        },
        catch: (cause) => new DbError({ message: "D1 exec failed", cause }),
      }),
  };
}
