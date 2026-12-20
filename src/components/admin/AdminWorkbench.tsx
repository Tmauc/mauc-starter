import { useState } from "react";
import { SITE_CONFIG } from "../../config/site";
import type { AnalyticsSummary } from "../../lib/db/analyticsRepo";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { I18nPanel, type AdminI18nRow } from "./I18nPanel";

type AdminSection = "i18n" | "analytics";

interface AdminWorkbenchProps {
  readonly initialI18n: readonly AdminI18nRow[];
  readonly initialAnalytics: AnalyticsSummary;
  readonly aiEnabled: boolean;
}

export function AdminWorkbench({ initialI18n, initialAnalytics, aiEnabled }: AdminWorkbenchProps) {
  const [section, setSection] = useState<AdminSection>("i18n");

  const signOut = async (): Promise<void> => {
    await fetch("/api/admin/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    window.location.href = "/admin/login";
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--app-line)] pb-4">
        <div>
          <p className="font-mono text-xs tracking-wider text-[var(--app-muted)] uppercase">
            {SITE_CONFIG.name} · studio
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--app-ink)]">Admin Workbench</h1>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/"
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-surface)] px-3.5 font-mono text-xs text-[var(--app-ink)] hover:border-[var(--app-ink)]"
          >
            View Site
          </a>
          <button
            type="button"
            onClick={() => {
              void signOut();
            }}
            className="min-h-10 cursor-pointer rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-surface)] px-3.5 font-mono text-xs text-[var(--app-muted)] hover:border-[var(--app-ink)] hover:text-[var(--app-ink)]"
          >
            Sign Out
          </button>
        </div>
      </header>

      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {(
          [
            { id: "i18n", label: "Texts & i18n" },
            { id: "analytics", label: "Analytics" },
          ] as const
        ).map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSection(item.id);
              }}
              className={`min-h-10 cursor-pointer rounded-lg border px-4 font-mono text-xs font-medium transition-colors ${
                active
                  ? "border-[var(--app-ink)] bg-[var(--app-ink)] text-[var(--app-surface)]"
                  : "border-[var(--app-line-strong)] bg-[var(--app-surface)] text-[var(--app-muted)] hover:text-[var(--app-ink)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <section aria-label={section === "i18n" ? "Texts & i18n" : "Analytics"}>
        {section === "i18n" ? (
          <I18nPanel initialRows={initialI18n} aiEnabled={aiEnabled} />
        ) : (
          <AnalyticsPanel summary={initialAnalytics} />
        )}
      </section>
    </div>
  );
}
