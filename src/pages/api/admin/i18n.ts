import type { APIRoute } from "astro";
import { Effect, Schema } from "effect";
import { LOCALES } from "../../../i18n/registry";
import { LocaleSchema } from "../../../i18n/schema";
import { getAllMessageKeys, getStaticMessages, hashSourceText } from "../../../i18n/translator";
import type { Locale } from "../../../i18n/types";
import {
  applyI18nMutations,
  buildAdminI18nRows,
  listAllI18nOverrides,
} from "../../../lib/db/i18nRepo";
import { runDb } from "../../../lib/db/runtime";
import { PayloadTooLargeError, readJsonWithLimit } from "../../../lib/security/requestGuard";

const SaveEntriesSchema = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({
      key: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
      locale: LocaleSchema,
      value: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1200)),
    }),
  ).check(Schema.isMinLength(1), Schema.isMaxLength(100)),
});

const DeleteEntrySchema = Schema.Struct({
  key: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  locale: LocaleSchema,
});

export const GET: APIRoute = async () => {
  const overrides = await runDb(listAllI18nOverrides());
  return Response.json({ locales: LOCALES, rows: buildAdminI18nRows(overrides) });
};

export const POST: APIRoute = async ({ request }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 32_768);
  } catch (err) {
    const status = err instanceof PayloadTooLargeError ? 413 : 400;
    return Response.json(
      { error: status === 413 ? "Payload too large" : "Invalid payload" },
      { status },
    );
  }
  const decoded = Effect.runSync(
    Effect.result(
      Schema.decodeUnknownEffect(SaveEntriesSchema)(raw, { onExcessProperty: "error" }),
    ),
  );
  if (decoded._tag === "Failure") {
    return Response.json({ error: "Invalid i18n entries payload" }, { status: 400 });
  }

  const knownKeys = new Set(getAllMessageKeys());
  if (decoded.success.entries.some((e) => !knownKeys.has(e.key))) {
    return Response.json({ error: "Unknown i18n key" }, { status: 400 });
  }

  const enBase = getStaticMessages("en");
  const batchEn = new Map(
    decoded.success.entries.filter((e) => e.locale === "en").map((e) => [e.key, e.value]),
  );

  const saved = await runDb(
    Effect.gen(function* () {
      const existing = yield* listAllI18nOverrides();
      const existingEn = new Map(
        existing.filter((o) => o.locale === "en").map((o) => [o.key, o.value]),
      );
      const upserts: { key: string; locale: Locale; value: string; sourceHash: string }[] = [];
      const deletes: { key: string; locale: Locale }[] = [];

      for (const entry of decoded.success.entries) {
        const staticVal = getStaticMessages(entry.locale)[entry.key];
        if (staticVal !== undefined && entry.value === staticVal) {
          deletes.push({ key: entry.key, locale: entry.locale });
          continue;
        }
        const effectiveEn =
          batchEn.get(entry.key) ?? existingEn.get(entry.key) ?? enBase[entry.key] ?? entry.value;
        upserts.push({
          key: entry.key,
          locale: entry.locale,
          value: entry.value,
          sourceHash: hashSourceText(effectiveEn),
        });
      }
      yield* applyI18nMutations(upserts, deletes);
      return upserts.length + deletes.length;
    }),
  );
  return Response.json({ ok: true, saved });
};

export const DELETE: APIRoute = async ({ request }) => {
  let raw: unknown;
  try {
    raw = await readJsonWithLimit(request, 1024);
  } catch (err) {
    const status = err instanceof PayloadTooLargeError ? 413 : 400;
    return Response.json(
      { error: status === 413 ? "Payload too large" : "Invalid payload" },
      { status },
    );
  }
  const decoded = Effect.runSync(
    Effect.result(
      Schema.decodeUnknownEffect(DeleteEntrySchema)(raw, { onExcessProperty: "error" }),
    ),
  );
  if (decoded._tag === "Failure") {
    return Response.json({ error: "Invalid delete payload" }, { status: 400 });
  }
  const { key, locale } = decoded.success;
  const staticVal = getStaticMessages(locale)[key] ?? "";
  await runDb(applyI18nMutations([], [{ key, locale }]));
  return Response.json({ ok: true, value: staticVal });
};
