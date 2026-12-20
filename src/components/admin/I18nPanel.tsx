import { useState } from "react";
import { LOCALES } from "../../i18n/registry";
import { I18nControlsBar } from "./I18nControlsBar";
import { collectNamespaces, filterI18nRows, type AdminI18nRow } from "./i18nHelpers";
import { I18nRowCard } from "./I18nRowCard";
import { useI18nEditor } from "./useI18nEditor";

export type { AdminI18nRow } from "./i18nHelpers";

export function I18nPanel(props: {
  readonly initialRows: readonly AdminI18nRow[];
  readonly aiEnabled: boolean;
}) {
  const editor = useI18nEditor(props.initialRows);
  const [namespace, setNamespace] = useState("all");
  const [staleOnly, setStaleOnly] = useState(false);
  const [filter, setFilter] = useState("");
  const [showAll, setShowAll] = useState(false);

  const namespaces = collectNamespaces(editor.rows);
  const staleCount = editor.rows.filter((r) => LOCALES.some((l) => r.values[l]?.stale)).length;
  const visibleRows = filterI18nRows(editor.rows, namespace, staleOnly, filter);
  const isFiltered = showAll || namespace !== "all" || filter.trim().length > 0;
  const displayRows = isFiltered ? visibleRows : visibleRows.slice(0, 24);
  const batchTarget = visibleRows.slice(0, 12);

  return (
    <div className="space-y-4">
      <I18nControlsBar
        totalCount={editor.rows.length}
        staleCount={staleCount}
        batchCount={batchTarget.length}
        namespaces={namespaces}
        namespace={namespace}
        staleOnly={staleOnly}
        filter={filter}
        targetLocale={editor.targetLocale}
        aiEnabled={props.aiEnabled}
        busyKey={editor.busyKey}
        status={editor.status}
        onNamespace={setNamespace}
        onToggleStale={() => {
          setStaleOnly((v) => !v);
        }}
        onFilter={setFilter}
        onTargetLocale={editor.setTargetLocale}
        onTranslateBatch={() => {
          void editor.translateRows(batchTarget, "__batch__");
        }}
      />

      <div className="space-y-3">
        {displayRows.map((row) => (
          <I18nRowCard
            key={row.key}
            row={row}
            targetLocale={editor.targetLocale}
            aiEnabled={props.aiEnabled}
            dirtyLocales={editor.dirtyLocalesFor(row.key)}
            busy={editor.busyKey !== null}
            onUpdate={editor.updateCell}
            onSave={(r) => {
              void editor.saveKey(r);
            }}
            onResetCell={(k, l) => {
              void editor.resetCell(k, l);
            }}
            onTranslateOne={(r) => {
              void editor.translateRows([r], r.key);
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
