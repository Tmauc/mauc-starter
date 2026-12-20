import { LOCALES } from "../../i18n/registry";
import type { Locale } from "../../i18n/types";

export interface AdminI18nCell {
  readonly value: string;
  readonly stale: boolean;
  readonly overridden: boolean;
}

export interface AdminI18nRow {
  readonly key: string;
  readonly values: Record<string, AdminI18nCell>;
}

const NAMESPACE_COLORS: Record<string, string> = {
  hero: "#ff6b35",
  features: "#00a95c",
  legal: "#2e4fa8",
  privacy: "#2e4fa8",
  meta: "#52524d",
  nav: "#52524d",
  footer: "#52524d",
  error: "#9b1c1c",
  a11y: "#52524d",
};

function getNamespace(key: string): string {
  return key.split(".")[0] ?? "other";
}

export function getNamespaceColor(key: string): string {
  return NAMESPACE_COLORS[getNamespace(key)] ?? "#52524d";
}

export function collectNamespaces(
  rows: readonly AdminI18nRow[],
): { readonly name: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const ns = getNamespace(row.key);
    counts.set(ns, (counts.get(ns) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
}

export function estimateRows(text: string): number {
  if (text.length > 260) return 5;
  if (text.length > 150) return 4;
  if (text.length > 72) return 3;
  return 2;
}

export function filterI18nRows(
  rows: readonly AdminI18nRow[],
  namespace: string,
  staleOnly: boolean,
  query: string,
): AdminI18nRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (namespace !== "all" && getNamespace(row.key) !== namespace) return false;
    if (staleOnly && !LOCALES.some((l) => row.values[l]?.stale)) return false;
    if (!q) return true;
    return (
      row.key.toLowerCase().includes(q) ||
      LOCALES.some((l) => (row.values[l]?.value ?? "").toLowerCase().includes(q))
    );
  });
}

export function patchRowCell(
  rows: readonly AdminI18nRow[],
  key: string,
  locale: Locale,
  value: string,
  overridden = true,
): AdminI18nRow[] {
  return rows.map((row) =>
    row.key === key
      ? { ...row, values: { ...row.values, [locale]: { value, stale: false, overridden } } }
      : row,
  );
}

export function patchTranslatedRows(
  rows: readonly AdminI18nRow[],
  locale: Locale,
  translated: Readonly<Record<string, string>>,
): AdminI18nRow[] {
  return rows.map((row) => {
    const val = translated[row.key];
    return val
      ? {
          ...row,
          values: { ...row.values, [locale]: { value: val, stale: false, overridden: true } },
        }
      : row;
  });
}
