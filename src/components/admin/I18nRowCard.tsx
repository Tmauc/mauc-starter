import { LOCALES } from "../../i18n/registry";
import type { Locale } from "../../i18n/types";
import {
  estimateRows,
  getNamespaceColor,
  type AdminI18nCell,
  type AdminI18nRow,
} from "./i18nHelpers";

interface I18nRowCardProps {
  readonly row: AdminI18nRow;
  readonly targetLocale: Locale;
  readonly aiEnabled: boolean;
  readonly dirtyLocales: readonly Locale[];
  readonly busy: boolean;
  readonly onUpdate: (key: string, locale: Locale, value: string) => void;
  readonly onSave: (row: AdminI18nRow) => void;
  readonly onResetCell: (key: string, locale: Locale) => void;
  readonly onTranslateOne: (row: AdminI18nRow) => void;
}

const EMPTY_CELL: AdminI18nCell = { value: "", stale: false, overridden: false };

function fieldClass(isSource: boolean, isTarget: boolean): string {
  const tone = isSource
    ? "border-[var(--app-line)] bg-[#faf9f6]"
    : isTarget
      ? "border-[var(--color-app-target)]/45 bg-white"
      : "border-[var(--app-line)] bg-white";
  return `w-full resize-y rounded-lg border px-2.5 py-2 text-xs leading-relaxed text-[var(--app-ink)] ${tone}`;
}

export function I18nRowCard(props: I18nRowCardProps) {
  const { row, targetLocale, aiEnabled, dirtyLocales, busy } = props;
  const dirty = dirtyLocales.length > 0;
  const hasStale = LOCALES.some((l) => row.values[l]?.stale);
  const maxLen = Math.max(...LOCALES.map((l) => row.values[l]?.value.length ?? 0));
  const areaRows = estimateRows("x".repeat(maxLen));
  const saveStyle = dirty
    ? "border-[var(--app-ink)] bg-[var(--app-ink)] text-white shadow-[2px_2px_0_var(--app-accent)]"
    : "border-[var(--app-line-strong)] bg-[var(--app-surface)] text-[var(--app-ink)]";

  return (
    <article
      className={`rounded-xl border bg-[var(--app-surface)] p-4 transition-colors ${dirty ? "border-[var(--app-ink)]" : "border-[var(--app-line)]"}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-line)] pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: getNamespaceColor(row.key) }}
          />
          <code className="font-mono text-xs font-semibold text-[var(--app-ink)]">{row.key}</code>
          {dirty ? (
            <span className="rounded bg-[#fff3e6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#9a3d10]">
              Unsaved ({dirtyLocales.join(", ").toUpperCase()})
            </span>
          ) : null}
          {hasStale ? (
            <span className="rounded bg-[var(--color-app-danger-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--color-app-danger)]">
              Stale
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {aiEnabled ? (
            <button
              type="button"
              disabled={busy}
              aria-label={`AI translate ${row.key} to ${targetLocale.toUpperCase()}`}
              onClick={() => {
                props.onTranslateOne(row);
              }}
              className="min-h-8 cursor-pointer rounded-[6px] border border-[var(--app-line-strong)] bg-[var(--app-bg)] px-2.5 font-mono text-[11px] font-medium text-[var(--app-ink)] hover:border-[var(--app-ink)] disabled:opacity-45"
            >
              AI → {targetLocale.toUpperCase()}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy || !dirty}
            aria-label={`Save ${row.key}`}
            onClick={() => {
              props.onSave(row);
            }}
            className={`min-h-8 cursor-pointer rounded-[6px] border px-3 font-mono text-[11px] font-semibold transition-all disabled:opacity-45 ${saveStyle}`}
          >
            Save
          </button>
        </div>
      </div>

      <div className="grid gap-2.5 md:grid-cols-2">
        {LOCALES.map((loc) => {
          const cell = row.values[loc] ?? EMPTY_CELL;
          const isSource = loc === "en";
          const isTarget = loc === targetLocale;
          const id = `i18n-${row.key}-${loc}`;
          return (
            <div key={loc} className="space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] tracking-wider uppercase">
                <label
                  htmlFor={id}
                  className={
                    isTarget
                      ? "font-semibold text-[var(--color-app-target)]"
                      : "text-[var(--app-muted)]"
                  }
                >
                  {loc} {isSource ? "· Source" : isTarget ? "· Target" : ""}
                </label>
                {cell.overridden ? (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Reset ${row.key} (${loc.toUpperCase()}) to default`}
                    onClick={() => {
                      props.onResetCell(row.key, loc);
                    }}
                    className="cursor-pointer text-[10px] text-[var(--app-muted)] underline hover:text-[var(--app-ink)] disabled:opacity-45"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
              <textarea
                id={id}
                rows={areaRows}
                value={cell.value}
                onChange={(e) => {
                  props.onUpdate(row.key, loc, e.target.value);
                }}
                className={fieldClass(isSource, isTarget)}
              />
            </div>
          );
        })}
      </div>
    </article>
  );
}
