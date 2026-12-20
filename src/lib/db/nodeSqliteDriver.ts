import { Effect } from "effect";
import { DbError, type SqlDriver, type SqlParam, type SqlRow, type SqlStatement } from "./driver";

interface NodeSqliteStatement {
  all: (...params: SqlParam[]) => Record<string, unknown>[];
  run: (...params: SqlParam[]) => unknown;
}

interface NodeSqliteDatabase {
  prepare: (sql: string) => NodeSqliteStatement;
  exec: (sql: string) => void;
  close: () => void;
}

interface NodeSqliteModule {
  DatabaseSync: new (filename: string) => NodeSqliteDatabase;
}

function toSqlRow(raw: Record<string, unknown>): SqlRow {
  const out: SqlRow = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" || typeof v === "number" || v === null) {
      out[k] = v;
    } else if (typeof v === "bigint") {
      out[k] = Number(v);
    } else {
      out[k] = null;
    }
  }
  return out;
}

export async function createNodeSqliteDriver(filename: string): Promise<{
  readonly driver: SqlDriver;
  readonly close: () => void;
}> {
  if (filename !== ":memory:") {
    const fs = await import("node:fs");
    const path = await import("node:path");
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const sqliteModuleName = "node:sqlite";
  const mod = (await import(/* @vite-ignore */ sqliteModuleName)) as NodeSqliteModule;
  const db = new mod.DatabaseSync(filename);
  db.exec("PRAGMA foreign_keys = ON;");

  const driver: SqlDriver = {
    query: (sql: string, params: readonly SqlParam[] = []) =>
      Effect.try({
        try: () =>
          db
            .prepare(sql)
            .all(...params)
            .map(toSqlRow),
        catch: (cause) => new DbError({ message: "SQLite query failed", cause }),
      }),
    execute: (sql: string, params: readonly SqlParam[] = []) =>
      Effect.try({
        try: () => {
          db.prepare(sql).run(...params);
        },
        catch: (cause) => new DbError({ message: "SQLite execute failed", cause }),
      }),
    batch: (statements: readonly SqlStatement[]) =>
      Effect.try({
        try: () => {
          if (statements.length === 0) return;
          db.exec("BEGIN IMMEDIATE");
          try {
            for (const stmt of statements) {
              db.prepare(stmt.sql).run(...(stmt.params ?? []));
            }
            db.exec("COMMIT");
          } catch (err) {
            db.exec("ROLLBACK");
            throw err;
          }
        },
        catch: (cause) => new DbError({ message: "SQLite batch failed", cause }),
      }),
    execScript: (script: string) =>
      Effect.try({
        try: () => {
          db.exec(script);
        },
        catch: (cause) => new DbError({ message: "SQLite exec failed", cause }),
      }),
  };

  return {
    driver,
    close: () => {
      db.close();
    },
  };
}
