import { Context, Data, type Effect } from "effect";

export type SqlParam = string | number | null;
export type SqlRow = Record<string, SqlParam>;

export interface SqlStatement {
  readonly sql: string;
  readonly params?: readonly SqlParam[];
}

export class DbError extends Data.TaggedError("DbError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

export interface SqlDriver {
  readonly query: (sql: string, params?: readonly SqlParam[]) => Effect.Effect<SqlRow[], DbError>;
  readonly execute: (sql: string, params?: readonly SqlParam[]) => Effect.Effect<void, DbError>;
  readonly batch: (statements: readonly SqlStatement[]) => Effect.Effect<void, DbError>;
  readonly execScript: (script: string) => Effect.Effect<void, DbError>;
}

// Internal Effect service tag identifier; keep stable across rebrands.
export class SqlDriverTag extends Context.Service<SqlDriverTag, SqlDriver>()(
  "mauc-starter/SqlDriver",
) {}
