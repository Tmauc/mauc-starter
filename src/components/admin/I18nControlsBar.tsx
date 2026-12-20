import { LOCALES } from "../../i18n/registry";
import type { Locale } from "../../i18n/types";

const TARGET_LOCALES: readonly Locale[] = LOCALES.filter((l) => l !== "en");

interface I18nControlsBarProps {
  readonly totalCount: number;
  readonly staleCount: number;
  readonly batchCount: number;
  readonly namespaces: readonly { readonly name: string; readonly count: number }[];
  readonly namespace: string;
  readonly staleOnly: boolean;
  readonly filter: string;
  readonly targetLocale: Locale;
  readonly aiEnabled: boolean;
  readonly busyKey: string | null;
  readonly status: { readonly text: string; readonly error: boolean } | null;
  readonly onNamespace: (ns: string) => void;
  readonly onToggleStale: () => void;
  readonly onFilter: (value: string) => void;
  readonly onTargetLocale: (locale: Locale) => void;
  readonly onTranslateBatch: () => void;
}

function pillClass(active: boolean): string {
  const colors = active
    ? "border-[var(--app-ink)] bg-[var(--app-ink)] text-[var(--app-surface)]"
    : "border-[var(--app-line)] bg-[var(--app-bg)] text-[var(--app-muted)] hover:text-[var(--app-ink)]";
  return `min-h-8 cursor-pointer rounded-full border px-3 font-mono text-[11px] transition-colors ${colors}`;
}

export function I18nControlsBar(props: I18nControlsBarProps) {
  return (
    <div className="space-y-3 rounded-xl border border-[var(--app-line-strong)] bg-[var(--app-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search translation keys and copy"
            value={props.filter}
            onChange={(e) => {
              props.onFilter(e.target.value);
            }}
            placeholder="Search key or copy (e.g. hero., privacy.)..."
            className="min-h-10 w-full max-w-sm rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-bg)] px-3 text-xs focus:border-[var(--app-ink)]"
          />
          {props.staleCount > 0 ? (
            <button
              type="button"
              aria-pressed={props.staleOnly}
              onClick={props.onToggleStale}
              className={`min-h-10 cursor-pointer rounded-lg border px-3 font-mono text-xs ${
                props.staleOnly
                  ? "border-[var(--color-app-danger)] bg-[var(--color-app-danger)] text-white"
                  : "border-[var(--app-line-strong)] bg-[var(--app-surface)] text-[var(--color-app-danger)]"
              }`}
            >
              Stale ({props.staleCount})
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TARGET_LOCALES.length > 1 ? (
            <div
              role="group"
              aria-label="Target translation language"
              className="inline-flex rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-bg)] p-0.5"
            >
              {TARGET_LOCALES.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  aria-pressed={props.targetLocale === loc}
                  onClick={() => {
                    props.onTargetLocale(loc);
                  }}
                  className={`min-h-9 cursor-pointer rounded-md px-2.5 font-mono text-xs font-medium uppercase transition-colors ${
                    props.targetLocale === loc
                      ? "bg-[var(--app-ink)] text-white"
                      : "text-[var(--app-muted)] hover:text-[var(--app-ink)]"
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          ) : null}
          {props.aiEnabled ? (
            <button
              type="button"
              disabled={props.busyKey !== null || props.batchCount === 0}
              onClick={props.onTranslateBatch}
              className="min-h-10 cursor-pointer rounded-[6px] border border-[var(--app-ink)] bg-[var(--app-ink)] px-3.5 font-mono text-xs font-semibold text-white shadow-[3px_3px_0_var(--app-accent)] transition-transform hover:-translate-y-0.5 disabled:opacity-45"
            >
              {props.busyKey === "__batch__"
                ? "Translating..."
                : `AI Translate ${props.batchCount} → ${props.targetLocale.toUpperCase()}`}
            </button>
          ) : (
            <span className="rounded-lg border border-[var(--app-line)] bg-[var(--app-bg)] px-3 py-2 font-mono text-[11px] text-[var(--app-muted)]">
              Workers AI optional (env.AI)
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--app-line)] pt-3">
        {[{ name: "all", count: props.totalCount }, ...props.namespaces].map((ns) => (
          <button
            key={ns.name}
            type="button"
            aria-pressed={props.namespace === ns.name}
            onClick={() => {
              props.onNamespace(ns.name);
            }}
            className={pillClass(props.namespace === ns.name)}
          >
            {ns.name} ({ns.count})
          </button>
        ))}
      </div>

      <p
        role="status"
        aria-live="polite"
        className={
          props.status
            ? `rounded-lg px-3 py-2 font-mono text-xs ${
                props.status.error
                  ? "border border-[#f8b4b4] bg-[var(--color-app-danger-bg)] text-[var(--color-app-danger)]"
                  : "border border-[var(--app-line)] bg-[var(--app-bg)] text-[var(--app-ink)]"
              }`
            : "sr-only"
        }
      >
        {props.status?.text ?? ""}
      </p>
    </div>
  );
}
