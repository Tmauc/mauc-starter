import { Effect, Layer } from "effect";
import initialMigrationSql from "../../../db/migrations/0001_init.sql?raw";
import { SITE_CONFIG } from "../../config/site";
import { readServerEnv } from "../server/env";
import { makeD1Driver, type D1DatabaseLike } from "./d1Driver";
import { SqlDriverTag, type DbError, type SqlDriver } from "./driver";

const initializedDrivers = new WeakSet<SqlDriver>();
let localFallbackPromise: Promise<SqlDriver> | null = null;

export interface RuntimeDbEnv {
  readonly DB?: D1DatabaseLike;
}

export async function resolveSqlDriver(env?: RuntimeDbEnv): Promise<SqlDriver> {
  if (env?.DB) {
    // Production D1 relies on versioned `wrangler d1 migrations apply`.
    // In local dev, apply the checked-in SQL schema once if needed.
    const driver = makeD1Driver(env.DB);
    if (!import.meta.env.PROD) {
      await Effect.runPromise(ensureLocalSchema(driver));
    }
    return driver;
  }
  if (import.meta.env.PROD) {
    throw new Error("Missing Cloudflare D1 binding: DB");
  }
  localFallbackPromise ??= (async () => {
    const { createNodeSqliteDriver } = await import("./nodeSqliteDriver");
    const { driver, close } = await createNodeSqliteDriver(`.data/${SITE_CONFIG.id}.sqlite`);
    try {
      await Effect.runPromise(ensureLocalSchema(driver));
      return driver;
    } catch (err) {
      close();
      localFallbackPromise = null;
      throw err;
    }
  })();
  return localFallbackPromise;
}

export function ensureLocalSchema(driver: SqlDriver): Effect.Effect<void, DbError> {
  return Effect.gen(function* () {
    if (initializedDrivers.has(driver)) return;
    const statements = initialMigrationSql
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      yield* driver.execute(stmt);
    }
    initializedDrivers.add(driver);
  });
}

export async function runDb<A, E>(
  locals: App.Locals | undefined,
  effect: Effect.Effect<A, E, SqlDriverTag>,
): Promise<A> {
  const driver = await resolveSqlDriver(readServerEnv(locals));
  return Effect.runPromise(effect.pipe(Effect.provide(Layer.succeed(SqlDriverTag, driver))));
}
