import type { APIRoute } from "astro";
import { Effect, Layer, Schema } from "effect";
import { LOCALES } from "../../../i18n/registry";
import { LocaleSchema } from "../../../i18n/schema";
import { getAllMessageKeys, getStaticMessages, hashSourceText } from "../../../i18n/translator";
import { SqlDriverTag } from "../../../lib/db/driver";
import { listAllI18nOverrides, upsertI18nEntries } from "../../../lib/db/i18nRepo";
import { resolveSqlDriver } from "../../../lib/db/runtime";
import { readJsonWithLimit } from "../../../lib/security/requestGuard";
import { readServerEnv } from "../../../lib/server/env";

const SaveEntriesSchema = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({
      key: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(80)),
      locale: LocaleSchema,
      value: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(1200)),
    }),
  ).pipe(Schema.minItems(1), Schema.maxItems(100)),
});

export const GET: APIRoute = async ({ locals }) => {
  const driver = await resolveSqlDriver(readServerEnv(locals));
  const overrides = await Effect.runPromise(
    listAllI18nOverrides().pipe(Effect.provide(Layer.succeed(SqlDriverTag, driver))),
  );

  const overrideMap = new Map(overrides.map((o) => [`${o.locale}:${o.key}`, o]));
  const enBase = getStaticMessages("en");
  const rows = getAllMessageKeys().map((key) => {
    const enValue = overrideMap.get(`en:${key}`)?.value ?? enBase[key] ?? "";
    const enHash = hashSourceText(enValue);
    const values: Record<string, { value: string; stale: boolean; overridden: boolean }> = {};
    for (const locale of LOCALES) {
      const ov = overrideMap.get(`${locale}:${key}`);
      const staticVal = getStaticMessages(locale)[key] ?? "";
      const stale =
        locale !== "en" && ov !== undefined && ov.sourceHash !== "" && ov.sourceHash !== enHash;
      values[locale] = { value: ov?.value ?? staticVal, stale, overridden: ov !== undefined };
    }
    return { key, enHash, values };
  });

  return Response.json({ locales: LOCALES, rows });
};

export const POST: APIRoute = async ({ request, locals }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 32_768);
  } catch {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  const decoded = Effect.runSync(
    Effect.either(Schema.decodeUnknown(SaveEntriesSchema)(raw, { onExcessProperty: "error" })),
  );
  if (decoded._tag === "Left") {
    return Response.json({ error: "Invalid i18n entries payload" }, { status: 400 });
  }
  const enBase = getStaticMessages("en");
  const prepared = decoded.right.entries.map((entry) => ({
    ...entry,
    sourceHash: hashSourceText(enBase[entry.key] ?? entry.value),
  }));

  const driver = await resolveSqlDriver(readServerEnv(locals));
  await Effect.runPromise(
    upsertI18nEntries(prepared).pipe(Effect.provide(Layer.succeed(SqlDriverTag, driver))),
  );
  return Response.json({ ok: true, saved: prepared.length });
};
