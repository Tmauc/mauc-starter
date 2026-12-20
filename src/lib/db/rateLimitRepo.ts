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
    const minGapThreshold = input.minGapMs ? now - input.minGapMs : now + 1;

    // Atomic conditional admission in a single SQL statement
    const inserted = yield* driver.query(
      `INSERT INTO rate_limit_hits (bucket, ip_hash, hit_at)
       SELECT ?, ?, ?
       WHERE (
         SELECT COUNT(*) FROM rate_limit_hits
         WHERE bucket = ? AND ip_hash = ? AND hit_at >= ?
       ) < ?
       AND NOT EXISTS (
         SELECT 1 FROM rate_limit_hits
         WHERE bucket = ? AND ip_hash = ? AND hit_at > ?
       )
       RETURNING id`,
      [
        input.bucket,
        input.ipHash,
        now,
        input.bucket,
        input.ipHash,
        windowStart,
        input.maxHits,
        input.bucket,
        input.ipHash,
        minGapThreshold,
      ],
    );

    if (inserted.length > 0) {
      yield* driver.execute(
        "DELETE FROM rate_limit_hits WHERE bucket = ? AND ip_hash = ? AND hit_at < ?",
        [input.bucket, input.ipHash, windowStart],
      );
      return { allowed: true, retryAfterSec: 0 };
    }

    const bounds = yield* driver.query(
      `SELECT MIN(hit_at) AS oldest, MAX(hit_at) AS latest
       FROM rate_limit_hits
       WHERE bucket = ? AND ip_hash = ? AND hit_at >= ?`,
      [input.bucket, input.ipHash, windowStart],
    );
    const oldest = Number(bounds[0]?.oldest ?? now);
    const latest = Number(bounds[0]?.latest ?? 0);
    if (input.minGapMs && latest > 0 && now - latest < input.minGapMs) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((input.minGapMs - (now - latest)) / 1000)),
      };
    }
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + input.windowMs - now) / 1000)),
    };
  });
}

export function reserveDailyBudget(
  counterKey: string,
  maxDailyCalls: number,
): Effect.Effect<{ readonly allowed: boolean; readonly count: number }, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const day = new Date().toISOString().slice(0, 10);
    const rows = yield* driver.query(
      `INSERT INTO daily_counters (day, counter_key, count)
       VALUES (?, ?, 1)
       ON CONFLICT(day, counter_key) DO UPDATE SET count = count + 1
       WHERE count < ?
       RETURNING count`,
      [day, counterKey, maxDailyCalls],
    );
    if (rows.length > 0) {
      return { allowed: true, count: Number(rows[0]?.count ?? 1) };
    }
    const existing = yield* driver.query(
      "SELECT count FROM daily_counters WHERE day = ? AND counter_key = ?",
      [day, counterKey],
    );
    return { allowed: false, count: Number(existing[0]?.count ?? maxDailyCalls) };
  });
}
