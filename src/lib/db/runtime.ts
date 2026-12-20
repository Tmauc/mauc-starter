import { Effect } from "effect";
import { SITE_CONFIG } from "../../config/site";
import { makeD1Driver, type D1DatabaseLike } from "./d1Driver";
import { SCHEMA_STATEMENTS, type DbError, type SqlDriver } from "./driver";

const initializedDrivers = new WeakSet<SqlDriver>();
let d1ReadyPromise: Promise<void> | null = null;
let localFallbackPromise: Promise<SqlDriver> | null = null;

export interface RuntimeDbEnv {
  readonly DB?: D1DatabaseLike;
}

export async function resolveSqlDriver(env?: RuntimeDbEnv): Promise<SqlDriver> {
  if (env?.DB) {
    const driver = makeD1Driver(env.DB);
    d1ReadyPromise ??= Effect.runPromise(ensureDatabaseReady(driver)).catch((err: unknown) => {
      d1ReadyPromise = null;
      throw err;
    });
    await d1ReadyPromise;
    return driver;
  }
  if (import.meta.env.PROD) {
    throw new Error("Missing Cloudflare D1 binding: DB");
  }
  localFallbackPromise ??= (async () => {
    const { createNodeSqliteDriver } = await import("./nodeSqliteDriver");
    const { driver } = await createNodeSqliteDriver(`.data/${SITE_CONFIG.id}.sqlite`);
    await Effect.runPromise(ensureDatabaseReady(driver));
    return driver;
  })();
  return localFallbackPromise;
}

export function ensureDatabaseReady(driver: SqlDriver): Effect.Effect<void, DbError> {
  return Effect.gen(function* () {
    if (initializedDrivers.has(driver)) return;
    for (const stmt of SCHEMA_STATEMENTS) {
      yield* driver.execute(stmt);
    }
    initializedDrivers.add(driver);
  });
}
