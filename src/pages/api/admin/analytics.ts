import type { APIRoute } from "astro";
import { Effect, Layer } from "effect";
import { getAnalyticsSummary, purgeExpiredRateLimits } from "../../../lib/db/analyticsRepo";
import { SqlDriverTag } from "../../../lib/db/driver";
import { resolveSqlDriver } from "../../../lib/db/runtime";
import { readServerEnv } from "../../../lib/server/env";

export const GET: APIRoute = async ({ url, locals }) => {
  const days = Number(url.searchParams.get("days") ?? "30");
  const driver = await resolveSqlDriver(readServerEnv(locals));
  const layer = Layer.succeed(SqlDriverTag, driver);

  const summary = await Effect.runPromise(
    Effect.gen(function* () {
      yield* purgeExpiredRateLimits();
      return yield* getAnalyticsSummary(Number.isFinite(days) ? days : 30);
    }).pipe(Effect.provide(layer)),
  );

  return Response.json({ summary });
};
