import { Effect } from "effect";
import { LOCALES } from "../../i18n/registry";
import { getAllMessageKeys, getStaticMessages, hashSourceText } from "../../i18n/translator";
import type { Locale } from "../../i18n/types";
import { SqlDriverTag, type DbError, type SqlStatement } from "./driver";

export interface I18nOverrideRow {
  readonly key: string;
  readonly locale: Locale;
  readonly value: string;
  readonly sourceHash: string;
  readonly updatedAt: string;
}

export interface AdminI18nCellData {
  readonly value: string;
  readonly stale: boolean;
  readonly overridden: boolean;
}

export interface AdminI18nRowData {
  readonly key: string;
  readonly enHash: string;
  readonly values: Record<string, AdminI18nCellData>;
}

export function buildAdminI18nRows(overrides: readonly I18nOverrideRow[]): AdminI18nRowData[] {
  const overrideMap = new Map(overrides.map((o) => [`${o.locale}:${o.key}`, o]));
  const enBase = getStaticMessages("en");
  return getAllMessageKeys().map((key) => {
    const enValue = overrideMap.get(`en:${key}`)?.value ?? enBase[key] ?? "";
    const enHash = hashSourceText(enValue);
    const values: Record<string, AdminI18nCellData> = {};
    for (const locale of LOCALES) {
      const ov = overrideMap.get(`${locale}:${key}`);
      const staticVal = getStaticMessages(locale)[key] ?? "";
      const stale =
        locale !== "en" && ov !== undefined && ov.sourceHash !== "" && ov.sourceHash !== enHash;
      values[locale] = { value: ov?.value ?? staticVal, stale, overridden: ov !== undefined };
    }
    return { key, enHash, values };
  });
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

export function applyI18nMutations(
  upserts: readonly {
    readonly key: string;
    readonly locale: Locale;
    readonly value: string;
    readonly sourceHash: string;
  }[],
  deletes: readonly { readonly key: string; readonly locale: Locale }[] = [],
): Effect.Effect<void, DbError, SqlDriverTag> {
  return Effect.gen(function* () {
    const driver = yield* SqlDriverTag;
    const now = new Date().toISOString();
    const statements: SqlStatement[] = [
      ...deletes.map((entry) => ({
        sql: "DELETE FROM i18n_entries WHERE key = ? AND locale = ?",
        params: [entry.key, entry.locale] as const,
      })),
      ...upserts.map((entry) => ({
        sql: `INSERT INTO i18n_entries (key, locale, value, source_hash, updated_at)
              VALUES (?, ?, ?, ?, ?)
              ON CONFLICT(key, locale) DO UPDATE SET
               value=excluded.value, source_hash=excluded.source_hash, updated_at=excluded.updated_at`,
        params: [entry.key, entry.locale, entry.value, entry.sourceHash, now] as const,
      })),
    ];
    yield* driver.batch(statements);
  });
}
