import { Effect } from "effect";
import type { Locale } from "../../i18n/types";
import { SqlDriverTag, type DbError } from "./driver";

export interface I18nOverrideRow {
  readonly key: string;
  readonly locale: Locale;
  readonly value: string;
  readonly sourceHash: string;
  readonly updatedAt: string;
}

export function getI18nOverridesMap(
  locale: Locale,
): Effect.Effect<Map<string, string>, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const rows = yield* driver.query("SELECT key, value FROM i18n_entries WHERE locale = ?", [
      locale,
    ]);
    const map = new Map<string, string>();
    for (const row of rows) {
      if (typeof row.key === "string" && typeof row.value === "string") {
        map.set(row.key, row.value);
      }
    }
    return map;
  });
}

export function listAllI18nOverrides(): Effect.Effect<I18nOverrideRow[], DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const rows = yield* driver.query(
      "SELECT key, locale, value, source_hash, updated_at FROM i18n_entries ORDER BY key ASC, locale ASC",
    );
    return rows.map((row) => ({
      key: String(row.key ?? ""),
      locale: String(row.locale ?? "en") as Locale,
      value: String(row.value ?? ""),
      sourceHash: String(row.source_hash ?? ""),
      updatedAt: String(row.updated_at ?? ""),
    }));
  });
}

export function upsertI18nEntries(
  entries: readonly {
    readonly key: string;
    readonly locale: Locale;
    readonly value: string;
    readonly sourceHash: string;
  }[],
): Effect.Effect<void, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const now = new Date().toISOString();
    for (const entry of entries) {
      yield* driver.execute(
        `INSERT INTO i18n_entries (key, locale, value, source_hash, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key, locale) DO UPDATE SET
          value=excluded.value, source_hash=excluded.source_hash, updated_at=excluded.updated_at`,
        [entry.key, entry.locale, entry.value, entry.sourceHash, now],
      );
    }
  });
}
