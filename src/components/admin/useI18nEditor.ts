import { useState } from "react";
import { LOCALES } from "../../i18n/registry";
import type { Locale } from "../../i18n/types";
import { resetI18nCellApi, runChunkedTranslation, saveI18nCellsApi } from "./i18nActions";
import { patchRowCell, patchTranslatedRows, type AdminI18nRow } from "./i18nHelpers";

export interface StatusMsg {
  readonly text: string;
  readonly error: boolean;
}

export function useI18nEditor(initialRows: readonly AdminI18nRow[]) {
  const [rows, setRows] = useState<AdminI18nRow[]>([...initialRows]);
  const [dirtyCells, setDirtyCells] = useState<Set<string>>(() => new Set());
  const [targetLocale, setTargetLocale] = useState<Locale>("fr");
  const [status, setStatus] = useState<StatusMsg | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const dirtyLocalesFor = (key: string): Locale[] =>
    LOCALES.filter((loc) => dirtyCells.has(`${key}:${loc}`));

  const updateCell = (key: string, locale: Locale, value: string): void => {
    setRows((prev) => patchRowCell(prev, key, locale, value, true));
    setDirtyCells((prev) => new Set(prev).add(`${key}:${locale}`));
  };

  const saveKey = async (row: AdminI18nRow): Promise<void> => {
    const changed = dirtyLocalesFor(row.key);
    if (changed.length === 0) return;
    setBusyKey(row.key);
    setStatus({ text: `Saving ${row.key}...`, error: false });
    try {
      const ok = await saveI18nCellsApi(row, changed);
      if (ok) {
        setDirtyCells((prev) => new Set([...prev].filter((id) => !id.startsWith(`${row.key}:`))));
      }
      setStatus({ text: ok ? `Saved ${row.key}.` : `Failed to save ${row.key}.`, error: !ok });
    } finally {
      setBusyKey(null);
    }
  };

  const resetCell = async (key: string, locale: Locale): Promise<void> => {
    setBusyKey(`${key}:${locale}`);
    try {
      const res = await resetI18nCellApi(key, locale);
      if (!res.ok) {
        setStatus({ text: `Failed to reset ${key} (${locale}).`, error: true });
        return;
      }
      setRows((prev) => patchRowCell(prev, key, locale, res.value ?? "", false));
      setDirtyCells((prev) => new Set([...prev].filter((id) => id !== `${key}:${locale}`)));
      setStatus({ text: `Reset ${key} (${locale.toUpperCase()}) to default.`, error: false });
    } finally {
      setBusyKey(null);
    }
  };

  const translateRows = async (batch: readonly AdminI18nRow[], marker: string): Promise<void> => {
    if (busyKey || batch.length === 0) return;
    setBusyKey(marker);
    try {
      const res = await runChunkedTranslation(
        batch,
        targetLocale,
        (text) => {
          setStatus({ text, error: false });
        },
        (translated) => {
          setRows((prev) => patchTranslatedRows(prev, targetLocale, translated));
        },
      );
      const summary = res.ok
        ? `Translated ${res.done} key${res.done > 1 ? "s" : ""} to ${targetLocale.toUpperCase()} (${res.provider}).`
        : res.error;
      setStatus({ text: summary, error: !res.ok });
    } finally {
      setBusyKey(null);
    }
  };

  return {
    rows,
    targetLocale,
    setTargetLocale,
    status,
    busyKey,
    dirtyLocalesFor,
    updateCell,
    saveKey,
    resetCell,
    translateRows,
  };
}
