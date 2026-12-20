import type { APIRoute } from "astro";
import { Effect } from "effect";
import { getAnalyticsSummary, purgeExpiredTelemetry } from "../../../lib/db/analyticsRepo";
import { runDb } from "../../../lib/db/runtime";

export const GET: APIRoute = async ({ url, locals }) => {
  const days = Number(url.searchParams.get("days") ?? "30");
  const summary = await runDb(
    locals,
    Effect.gen(function* () {
      yield* purgeExpiredTelemetry(90);
      return yield* getAnalyticsSummary(Number.isFinite(days) ? days : 30);
    }),
  );

  return Response.json({ summary });
};
