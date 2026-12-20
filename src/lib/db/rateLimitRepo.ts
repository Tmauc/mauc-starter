import { Effect } from "effect";
import { SqlDriverTag, type DbError } from "./driver";

export function checkSlidingRateLimit(input: {
  readonly bucket: string;
  readonly ipHash: string;
  readonly windowMs: number;
  readonly maxHits: number;
  readonly minGapMs?: number;
}): Effect.Effect<
  { readonly allowed: boolean; readonly retryAfterSec: number },
  DbError,
  SqlDriverTag
> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const now = Date.now();
    const windowStart = now - input.windowMs;
    yield* driver.execute(
      "DELETE FROM rate_limit_hits WHERE bucket = ? AND ip_hash = ? AND hit_at < ?",
      [input.bucket, input.ipHash, windowStart],
    );
    const rows = yield* driver.query(
      "SELECT hit_at FROM rate_limit_hits WHERE bucket = ? AND ip_hash = ? ORDER BY hit_at DESC",
      [input.bucket, input.ipHash],
    );
    const latest = Number(rows[0]?.hit_at ?? 0);
    if (input.minGapMs && latest > 0 && now - latest < input.minGapMs) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((input.minGapMs - (now - latest)) / 1000)),
      };
    }
    if (rows.length >= input.maxHits) {
      const oldest = Number(rows[rows.length - 1]?.hit_at ?? now);
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((oldest + input.windowMs - now) / 1000)),
      };
    }
    yield* driver.execute(
      "INSERT INTO rate_limit_hits (bucket, ip_hash, hit_at) VALUES (?, ?, ?)",
      [input.bucket, input.ipHash, now],
    );
    return { allowed: true, retryAfterSec: 0 };
  });
}

export function incrementDailyCounter(
  counterKey: string,
): Effect.Effect<number, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const day = new Date().toISOString().slice(0, 10);
    yield* driver.execute(
      `INSERT INTO daily_counters (day, counter_key, count) VALUES (?, ?, 1)
       ON CONFLICT(day, counter_key) DO UPDATE SET count = count + 1`,
      [day, counterKey],
    );
    const rows = yield* driver.query(
      "SELECT count FROM daily_counters WHERE day = ? AND counter_key = ?",
      [day, counterKey],
    );
    return Number(rows[0]?.count ?? 1);
  });
}
