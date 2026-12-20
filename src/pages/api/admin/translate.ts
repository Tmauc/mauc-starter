import type { APIRoute } from "astro";
import { Effect, Schema } from "effect";
import { TranslateBatchRequestSchema } from "../../../i18n/schema";
import { getAllMessageKeys, hashSourceText } from "../../../i18n/translator";
import { translateEntriesBatch } from "../../../lib/ai/translator";
import { applyI18nMutations } from "../../../lib/db/i18nRepo";
import { reserveDailyBudget } from "../../../lib/db/rateLimitRepo";
import { runDb } from "../../../lib/db/runtime";
import { PayloadTooLargeError, readJsonWithLimit } from "../../../lib/security/requestGuard";
import { parseDailyCap, readServerEnv, resolveWorkersAiConfig } from "../../../lib/server/env";

export const POST: APIRoute = async ({ request, locals }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 12_288);
  } catch (err) {
    const status = err instanceof PayloadTooLargeError ? 413 : 400;
    return Response.json(
      { error: status === 413 ? "Payload too large" : "Invalid JSON payload" },
      { status },
    );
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
  const keys = Object.keys(body.entries);
  const knownKeys = new Set(getAllMessageKeys());
  if (keys.length === 0 || keys.length > 25 || keys.some((k) => !knownKeys.has(k))) {
    return Response.json({ error: "Invalid translation keys or batch size" }, { status: 400 });
  }

  const env = readServerEnv(locals);
  const workersAi = resolveWorkersAiConfig(env);
  if (!workersAi) {
    return Response.json(
      { error: "Cloudflare Workers AI binding (env.AI) is not configured" },
      { status: 503 },
    );
  }

  const cap = parseDailyCap(env.DAILY_AI_TRANSLATION_CAP);
  if (cap < 1) {
    return Response.json({ error: "AI translation budget is misconfigured" }, { status: 503 });
  }

  const budget = await runDb(locals, reserveDailyBudget("ai_translations", cap));
  if (!budget.allowed) {
    return Response.json({ error: "Daily AI translation cap reached" }, { status: 429 });
  }

  const result = await Effect.runPromise(
    Effect.either(
      translateEntriesBatch(body.entries, body.sourceLocale, body.targetLocale, workersAi),
    ),
  );
  if (result._tag === "Left") {
    console.error("Workers AI translation failed", result.left.message);
    return Response.json({ error: "AI translation failed" }, { status: 502 });
  }

  if (body.persist) {
    const toSave = Object.entries(result.right.translated).map(([key, value]) => ({
      key,
      locale: body.targetLocale,
      value,
      sourceHash: hashSourceText(body.entries[key] ?? value),
    }));
    await runDb(locals, applyI18nMutations(toSave));
  }

  return Response.json({
    ok: true,
    provider: result.right.provider,
    translated: result.right.translated,
  });
};
