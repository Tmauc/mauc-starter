import { Effect, Layer } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import {
  getAnalyticsSummary,
  purgeExpiredRateLimits,
  recordPageView,
} from "../../src/lib/db/analyticsRepo";
import { SqlDriverTag } from "../../src/lib/db/driver";
import {
  getI18nOverridesMap,
  listAllI18nOverrides,
  upsertI18nEntries,
} from "../../src/lib/db/i18nRepo";
import { createNodeSqliteDriver } from "../../src/lib/db/nodeSqliteDriver";
import { checkSlidingRateLimit, incrementDailyCounter } from "../../src/lib/db/rateLimitRepo";
import { ensureDatabaseReady } from "../../src/lib/db/runtime";

let cleanup: (() => void) | null = null;

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

describe("Zero-mock real SQLite integration", () => {
  it("persists i18n overrides, cookieless analytics, rate limits, and daily counters", async () => {
    const sqlite = await createNodeSqliteDriver(":memory:");
    cleanup = sqlite.close;
    const layer = Layer.succeed(SqlDriverTag, sqlite.driver);

    await Effect.runPromise(ensureDatabaseReady(sqlite.driver));

    await Effect.runPromise(
      upsertI18nEntries([
        { key: "hero.title", locale: "fr", value: "Bonjour le monde", sourceHash: "abcd1234" },
      ]).pipe(Effect.provide(layer)),
    );

    const frMap = await Effect.runPromise(getI18nOverridesMap("fr").pipe(Effect.provide(layer)));
    expect(frMap.get("hero.title")).toBe("Bonjour le monde");

    const allOverrides = await Effect.runPromise(
      listAllI18nOverrides().pipe(Effect.provide(layer)),
    );
    expect(allOverrides).toHaveLength(1);
    expect(allOverrides[0]?.sourceHash).toBe("abcd1234");

    await Effect.runPromise(
      Effect.gen(function* () {
        yield* recordPageView({
          path: "/",
          locale: "en",
          referrerHost: "github.com",
          deviceType: "desktop",
          visitorHash: "visitor-a",
        });
        yield* recordPageView({
          path: "/fr/",
          locale: "fr",
          referrerHost: "",
          deviceType: "mobile",
          visitorHash: "visitor-b",
        });
      }).pipe(Effect.provide(layer)),
    );

    const summary = await Effect.runPromise(getAnalyticsSummary(30).pipe(Effect.provide(layer)));
    expect(summary.totalViews).toBe(2);
    expect(summary.uniqueVisitors).toBe(2);
    expect(summary.topReferrers.map((r) => r.label)).toContain("github.com");

    const hit1 = await Effect.runPromise(
      checkSlidingRateLimit({
        bucket: "admin_login",
        ipHash: "ip-1",
        windowMs: 60_000,
        maxHits: 2,
      }).pipe(Effect.provide(layer)),
    );
    const hit2 = await Effect.runPromise(
      checkSlidingRateLimit({
        bucket: "admin_login",
        ipHash: "ip-1",
        windowMs: 60_000,
        maxHits: 2,
      }).pipe(Effect.provide(layer)),
    );
    const hit3 = await Effect.runPromise(
      checkSlidingRateLimit({
        bucket: "admin_login",
        ipHash: "ip-1",
        windowMs: 60_000,
        maxHits: 2,
      }).pipe(Effect.provide(layer)),
    );
    expect(hit1.allowed).toBe(true);
    expect(hit2.allowed).toBe(true);
    expect(hit3.allowed).toBe(false);
    expect(hit3.retryAfterSec).toBeGreaterThan(0);

    const count1 = await Effect.runPromise(
      incrementDailyCounter("ai_translations").pipe(Effect.provide(layer)),
    );
    const count2 = await Effect.runPromise(
      incrementDailyCounter("ai_translations").pipe(Effect.provide(layer)),
    );
    expect(count1).toBe(1);
    expect(count2).toBe(2);

    await Effect.runPromise(purgeExpiredRateLimits().pipe(Effect.provide(layer)));
  });
});
