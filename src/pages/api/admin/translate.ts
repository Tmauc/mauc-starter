import type { APIRoute } from "astro";
import { Effect, Layer, Schema } from "effect";
import { TranslateBatchRequestSchema } from "../../../i18n/schema";
import { hashSourceText } from "../../../i18n/translator";
import { translateEntriesBatch } from "../../../lib/ai/translator";
import { SqlDriverTag } from "../../../lib/db/driver";
import { upsertI18nEntries } from "../../../lib/db/i18nRepo";
import { incrementDailyCounter } from "../../../lib/db/rateLimitRepo";
import { resolveSqlDriver } from "../../../lib/db/runtime";
import { readJsonWithLimit } from "../../../lib/security/requestGuard";
import { readServerEnv, resolveWorkersAiConfig } from "../../../lib/server/env";

export const POST: APIRoute = async ({ request, locals }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 12_288);
  } catch {
    return Response.json({ error: "Payload too large or invalid JSON" }, { status: 400 });
  }

  const decoded = Effect.runSync(
    Effect.either(
      Schema.decodeUnknown(TranslateBatchRequestSchema)(raw, { onExcessProperty: "error" }),
    ),
  );
  if (decoded._tag === "Left") {
    return Response.json({ error: "Invalid translation batch schema" }, { status: 400 });
  }

  const body = decoded.right;
  const env = readServerEnv(locals);
  const workersAi = resolveWorkersAiConfig(env);
  if (!workersAi) {
    return Response.json(
      { error: "Cloudflare Workers AI binding (env.AI) is not configured" },
      { status: 503 },
    );
  }

  const driver = await resolveSqlDriver(env);
  const layer = Layer.succeed(SqlDriverTag, driver);

  const cap = Number(env.DAILY_AI_TRANSLATION_CAP ?? "200");
  const count = await Effect.runPromise(
    incrementDailyCounter("ai_translations").pipe(Effect.provide(layer)),
  );
  if (Number.isFinite(cap) && count > cap) {
    return Response.json({ error: "Daily AI translation cap reached" }, { status: 429 });
  }

  const result = await Effect.runPromise(
    Effect.either(
      translateEntriesBatch(body.entries, body.sourceLocale, body.targetLocale, workersAi),
    ),
  );
  if (result._tag === "Left") {
    return Response.json({ error: result.left.message }, { status: 502 });
  }

  if (body.persist) {
    const toSave = Object.entries(result.right.translated).map(([key, value]) => ({
      key,
      locale: body.targetLocale,
      value,
      sourceHash: hashSourceText(body.entries[key] ?? value),
    }));
    await Effect.runPromise(upsertI18nEntries(toSave).pipe(Effect.provide(layer)));
  }

  return Response.json({
    ok: true,
    provider: result.right.provider,
    translated: result.right.translated,
  });
};
