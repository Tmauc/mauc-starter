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
  readonly dirty: boolean;
  readonly busy: boolean;
  readonly onUpdate: (key: string, locale: Locale, value: string) => void;
  readonly onSave: (row: AdminI18nRow) => void;
  readonly onTranslateOne: (row: AdminI18nRow) => void;
}

const EMPTY_CELL: AdminI18nCell = { value: "", stale: false, overridden: false };

export function I18nRowCard({
  row,
  targetLocale,
  aiEnabled,
  dirty,
  busy,
  onUpdate,
  onSave,
  onTranslateOne,
}: I18nRowCardProps) {
  const hasStale = LOCALES.some((l) => row.values[l]?.stale);
  const hasOverride = LOCALES.some((l) => row.values[l]?.overridden);
  const maxLen = Math.max(...LOCALES.map((l) => row.values[l]?.value.length ?? 0));
  const areaRows = estimateRows("x".repeat(maxLen));

  return (
    <article
      className={`rounded-xl border bg-[var(--app-surface)] p-4 transition-colors ${
        dirty ? "border-[#111110]" : "border-[var(--app-line)]"
      }`}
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
              Unsaved
            </span>
          ) : null}
          {hasStale ? (
            <span className="rounded bg-[#fde8e8] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#9b1c1c]">
              Stale
            </span>
          ) : null}
          {hasOverride && !dirty ? (
            <span className="rounded bg-[var(--app-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--app-muted)]">
              Custom
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {aiEnabled ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onTranslateOne(row);
              }}
              className="min-h-8 cursor-pointer rounded-[6px] border border-[var(--app-line-strong)] bg-[var(--app-bg)] px-2.5 font-mono text-[11px] font-medium text-[var(--app-ink)] transition-colors hover:border-[var(--app-ink)] disabled:opacity-45"
            >
              AI → {targetLocale.toUpperCase()}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onSave(row);
            }}
            className={`min-h-8 cursor-pointer rounded-[6px] border px-3 font-mono text-[11px] font-semibold transition-all disabled:opacity-45 ${
              dirty
                ? "border-[#111110] bg-[#111110] text-white shadow-[2px_2px_0_#ff6b35]"
                : "border-[var(--app-line-strong)] bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-ink)]"
            }`}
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
          return (
            <label key={loc} className="block space-y-1">
              <span className="flex items-center justify-between font-mono text-[10px] tracking-wider uppercase">
                <span
                  className={isTarget ? "font-semibold text-[#26428e]" : "text-[var(--app-muted)]"}
                >
                  {loc} {isSource ? "· Source" : isTarget ? "· Target" : ""}
                </span>
                {cell.stale ? <span className="text-[#9b1c1c]">Stale</span> : null}
              </span>
              <textarea
                rows={areaRows}
                value={cell.value}
                onChange={(e) => {
                  onUpdate(row.key, loc, e.target.value);
                }}
                className={`w-full resize-y rounded-lg border px-2.5 py-2 text-xs leading-relaxed text-[var(--app-ink)] focus:outline-none ${
                  isSource
                    ? "border-[var(--app-line)] bg-[#faf9f6] focus:border-[var(--app-ink)]"
                    : isTarget
                      ? "border-[#26428e]/45 bg-white focus:border-[#26428e]"
                      : "border-[var(--app-line)] bg-white focus:border-[var(--app-ink)]"
                }`}
              />
            </label>
          );
        })}
      </div>
    </article>
  );
}
