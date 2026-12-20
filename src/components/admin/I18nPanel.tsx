import { useState } from "react";
import { LOCALES } from "../../i18n/registry";
import type { Locale } from "../../i18n/types";
import { runChunkedTranslation, saveI18nRowApi } from "./i18nActions";
import { I18nControlsBar } from "./I18nControlsBar";
import {
  collectNamespaces,
  filterI18nRows,
  patchRowCell,
  patchTranslatedRows,
  type AdminI18nRow,
} from "./i18nHelpers";
import { I18nRowCard } from "./I18nRowCard";

export type { AdminI18nRow } from "./i18nHelpers";

export function I18nPanel({
  initialRows,
  aiEnabled,
}: {
  readonly initialRows: readonly AdminI18nRow[];
  readonly aiEnabled: boolean;
}) {
  const [rows, setRows] = useState<AdminI18nRow[]>([...initialRows]);
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(() => new Set());
  const [namespace, setNamespace] = useState("all");
  const [staleOnly, setStaleOnly] = useState(false);
  const [filter, setFilter] = useState("");
  const [targetLocale, setTargetLocale] = useState<Locale>("fr");
  const [status, setStatus] = useState<{ readonly text: string; readonly error: boolean } | null>(
    null,
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const namespaces = collectNamespaces(rows);
  const staleCount = rows.filter((r) => LOCALES.some((l) => r.values[l]?.stale)).length;
  const visibleRows = filterI18nRows(rows, namespace, staleOnly, filter);

  const updateCell = (key: string, locale: Locale, value: string): void => {
    setRows((prev) => patchRowCell(prev, key, locale, value));
    setDirtyKeys((prev) => new Set(prev).add(key));
  };

  const saveKey = async (row: AdminI18nRow): Promise<void> => {
    setBusyKey(row.key);
    setStatus({ text: `Saving ${row.key}...`, error: false });
    try {
      const ok = await saveI18nRowApi(row);
      if (ok) setDirtyKeys((prev) => new Set([...prev].filter((k) => k !== row.key)));
      setStatus({ text: ok ? `Saved ${row.key}.` : `Failed to save ${row.key}.`, error: !ok });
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
      setStatus(
        res.ok
          ? {
              text: `Translated ${res.done} key${res.done > 1 ? "s" : ""} to ${targetLocale.toUpperCase()} (${res.provider}).`,
              error: false,
            }
          : { text: res.error, error: true },
      );
    } finally {
      setBusyKey(null);
    }
  };

  const isFiltered = showAll || namespace !== "all" || filter.trim().length > 0;
  const displayRows = isFiltered ? visibleRows : visibleRows.slice(0, 24);
  const batchTarget = visibleRows.slice(0, 12);

  return (
    <div className="space-y-4">
      <I18nControlsBar
        totalCount={rows.length}
        staleCount={staleCount}
        batchCount={batchTarget.length}
        namespaces={namespaces}
        namespace={namespace}
        staleOnly={staleOnly}
        filter={filter}
        targetLocale={targetLocale}
        aiEnabled={aiEnabled}
        busyKey={busyKey}
        status={status}
        onNamespace={setNamespace}
        onToggleStale={() => {
          setStaleOnly((v) => !v);
        }}
        onFilter={setFilter}
        onTargetLocale={setTargetLocale}
        onTranslateBatch={() => {
          void translateRows(batchTarget, "__batch__");
        }}
      />

      <div className="space-y-3">
        {displayRows.map((row) => (
          <I18nRowCard
            key={row.key}
            row={row}
            targetLocale={targetLocale}
            aiEnabled={aiEnabled}
            dirty={dirtyKeys.has(row.key)}
            busy={busyKey !== null}
            onUpdate={updateCell}
            onSave={(r) => {
              void saveKey(r);
            }}
            onTranslateOne={(r) => {
              void translateRows([r], r.key);
            }}
          />
        ))}
      </div>

      {!isFiltered && visibleRows.length > displayRows.length ? (
        <button
          type="button"
          onClick={() => {
            setShowAll(true);
          }}
          className="mx-auto block min-h-10 cursor-pointer rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-surface)] px-4 font-mono text-xs text-[var(--app-ink)] hover:border-[var(--app-ink)]"
        >
          Show all {visibleRows.length} keys
        </button>
      ) : null}
    </div>
  );
}
