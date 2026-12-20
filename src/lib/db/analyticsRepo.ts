import { Effect } from "effect";
import { SqlDriverTag, type DbError } from "./driver";

export interface PageViewInput {
  readonly path: string;
  readonly locale: string;
  readonly referrerHost: string;
  readonly deviceType: "mobile" | "tablet" | "desktop";
  readonly visitorHash: string;
}

export interface AnalyticsBucket {
  readonly label: string;
  readonly count: number;
}

export interface AnalyticsSummary {
  readonly totalViews: number;
  readonly dailyUniqueSum: number;
  readonly byDay: readonly {
    readonly day: string;
    readonly views: number;
    readonly uniques: number;
  }[];
  readonly topPages: readonly AnalyticsBucket[];
  readonly byLocale: readonly AnalyticsBucket[];
  readonly byDevice: readonly AnalyticsBucket[];
  readonly topReferrers: readonly AnalyticsBucket[];
}

function isoDayOffset(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function recordPageView(input: PageViewInput): Effect.Effect<void, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const now = new Date().toISOString();
    const day = now.slice(0, 10);
    yield* driver.execute(
      `INSERT INTO analytics_events (day, path, locale, referrer_host, device_type, visitor_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        day,
        input.path.slice(0, 120),
        input.locale.slice(0, 8),
        input.referrerHost.slice(0, 80),
        input.deviceType,
        input.visitorHash.slice(0, 32),
        now,
      ],
    );
  });
}

export function getAnalyticsSummary(
  days = 30,
): Effect.Effect<AnalyticsSummary, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const clampedDays = Math.max(1, Math.min(90, days));
    const sinceDay = isoDayOffset(clampedDays - 1);

    const totals = yield* driver.query(
      `SELECT COUNT(*) AS views, COUNT(DISTINCT day || ':' || visitor_hash) AS uniques
       FROM analytics_events WHERE day >= ?`,
      [sinceDay],
    );
    const byDayRows = yield* driver.query(
      `SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS uniques
       FROM analytics_events WHERE day >= ? GROUP BY day ORDER BY day ASC`,
      [sinceDay],
    );
    const pageRows = yield* driver.query(
      `SELECT path AS label, COUNT(*) AS cnt FROM analytics_events
       WHERE day >= ? GROUP BY path ORDER BY cnt DESC LIMIT 8`,
      [sinceDay],
    );
    const localeRows = yield* driver.query(
      `SELECT locale AS label, COUNT(*) AS cnt FROM analytics_events
       WHERE day >= ? GROUP BY locale ORDER BY cnt DESC`,
      [sinceDay],
    );
    const deviceRows = yield* driver.query(
      `SELECT device_type AS label, COUNT(*) AS cnt FROM analytics_events
       WHERE day >= ? GROUP BY device_type ORDER BY cnt DESC`,
      [sinceDay],
    );
    const refRows = yield* driver.query(
      `SELECT CASE WHEN referrer_host = '' THEN 'direct' ELSE referrer_host END AS label, COUNT(*) AS cnt
       FROM analytics_events WHERE day >= ? GROUP BY label ORDER BY cnt DESC LIMIT 8`,
      [sinceDay],
    );

    const toBuckets = (
      rows: readonly Record<string, string | number | null>[],
    ): AnalyticsBucket[] =>
      rows.map((r) => ({ label: String(r.label ?? ""), count: Number(r.cnt ?? 0) }));

    return {
      totalViews: Number(totals[0]?.views ?? 0),
      dailyUniqueSum: Number(totals[0]?.uniques ?? 0),
      byDay: byDayRows.map((r) => ({
        day: String(r.day ?? ""),
        views: Number(r.views ?? 0),
        uniques: Number(r.uniques ?? 0),
      })),
      topPages: toBuckets(pageRows),
      byLocale: toBuckets(localeRows),
      byDevice: toBuckets(deviceRows),
      topReferrers: toBuckets(refRows),
    };
  });
}

export function purgeExpiredTelemetry(
  retentionDays = 90,
): Effect.Effect<void, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const cutoffDay = isoDayOffset(retentionDays);
    const cutoffMs = Date.now() - 86_400_000;
    yield* driver.batch([
      { sql: "DELETE FROM rate_limit_hits WHERE hit_at < ?", params: [cutoffMs] },
      { sql: "DELETE FROM analytics_events WHERE day < ?", params: [cutoffDay] },
      { sql: "DELETE FROM daily_counters WHERE day < ?", params: [cutoffDay] },
    ]);
  });
}
