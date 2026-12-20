import { Effect, Layer } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { hashSourceText } from "../../src/i18n/translator";
import {
  getAnalyticsSummary,
  purgeExpiredTelemetry,
  recordPageView,
} from "../../src/lib/db/analyticsRepo";
import { SqlDriverTag } from "../../src/lib/db/driver";
import {
  applyI18nMutations,
  buildAdminI18nRows,
  getI18nOverridesMap,
  listAllI18nOverrides,
} from "../../src/lib/db/i18nRepo";
import { createNodeSqliteDriver } from "../../src/lib/db/nodeSqliteDriver";
import { checkSlidingRateLimit, reserveDailyBudget } from "../../src/lib/db/rateLimitRepo";
import { ensureLocalSchema } from "../../src/lib/db/runtime";

let cleanup: (() => void) | null = null;

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

describe("Zero-mock real SQLite integration", () => {
  it("persists i18n overrides atomically, computes effective EN stale state, and resets overrides", async () => {
    const sqlite = await createNodeSqliteDriver(":memory:");
    cleanup = sqlite.close;
    const layer = Layer.succeed(SqlDriverTag, sqlite.driver);

    await Effect.runPromise(ensureLocalSchema(sqlite.driver));

    const customEn = "New English headline";
    const customEnHash = hashSourceText(customEn);

    await Effect.runPromise(
      applyI18nMutations([
        { key: "hero.title", locale: "en", value: customEn, sourceHash: customEnHash },
        { key: "hero.title", locale: "fr", value: "Nouveau titre FR", sourceHash: customEnHash },
      ]).pipe(Effect.provide(layer)),
    );

    const overrides = await Effect.runPromise(listAllI18nOverrides().pipe(Effect.provide(layer)));
    const rows = buildAdminI18nRows(overrides);
    const heroRow = rows.find((r) => r.key === "hero.title");
    expect(heroRow?.values.en?.value).toBe(customEn);
    expect(heroRow?.values.fr?.value).toBe("Nouveau titre FR");
    expect(heroRow?.values.fr?.stale).toBe(false);

    // Updating EN again marks FR stale
    await Effect.runPromise(
      applyI18nMutations([
        {
          key: "hero.title",
          locale: "en",
          value: "Updated EN v2",
          sourceHash: hashSourceText("Updated EN v2"),
        },
      ]).pipe(Effect.provide(layer)),
    );
    const rowsAfterEnEdit = buildAdminI18nRows(
      await Effect.runPromise(listAllI18nOverrides().pipe(Effect.provide(layer))),
    );
    expect(rowsAfterEnEdit.find((r) => r.key === "hero.title")?.values.fr?.stale).toBe(true);

    // Resetting FR removes override cleanly
    await Effect.runPromise(
      applyI18nMutations([], [{ key: "hero.title", locale: "fr" }]).pipe(Effect.provide(layer)),
    );
    const frMap = await Effect.runPromise(getI18nOverridesMap("fr").pipe(Effect.provide(layer)));
    expect(frMap.has("hero.title")).toBe(false);
  });

  it("enforces atomic rate limits, daily budget reservation, and telemetry analytics", async () => {
    const sqlite = await createNodeSqliteDriver(":memory:");
    cleanup = sqlite.close;
    const layer = Layer.succeed(SqlDriverTag, sqlite.driver);

    await Effect.runPromise(ensureLocalSchema(sqlite.driver));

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
    expect(summary.dailyUniqueSum).toBe(2);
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

    const b1 = await Effect.runPromise(
      reserveDailyBudget("ai_translations", 2).pipe(Effect.provide(layer)),
    );
    const b2 = await Effect.runPromise(
      reserveDailyBudget("ai_translations", 2).pipe(Effect.provide(layer)),
    );
    const b3 = await Effect.runPromise(
      reserveDailyBudget("ai_translations", 2).pipe(Effect.provide(layer)),
    );
    expect(b1).toEqual({ allowed: true, count: 1 });
    expect(b2).toEqual({ allowed: true, count: 2 });
    expect(b3).toEqual({ allowed: false, count: 2 });

    await Effect.runPromise(purgeExpiredTelemetry(90).pipe(Effect.provide(layer)));
  });
});
