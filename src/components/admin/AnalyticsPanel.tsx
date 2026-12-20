import type { AnalyticsBucket, AnalyticsSummary } from "../../lib/db/analyticsRepo";

interface AnalyticsPanelProps {
  readonly summary: AnalyticsSummary;
}

function BucketList({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly AnalyticsBucket[];
}) {
  return (
    <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
      <h3 className="font-mono text-xs font-semibold text-[var(--app-muted)] uppercase">{title}</h3>
      <ul className="mt-3 space-y-1.5 text-xs">
        {items.length === 0 ? (
          <li className="text-[var(--app-muted)]">No data yet.</li>
        ) : (
          items.map((item) => (
            <li key={item.label} className="flex items-center justify-between font-mono">
              <span className="truncate text-[var(--app-ink)]">{item.label}</span>
              <span className="text-[var(--app-muted)]">{item.count}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

export function AnalyticsPanel({ summary }: AnalyticsPanelProps) {
  const maxViews = Math.max(1, ...summary.byDay.map((d) => d.views));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
          <p className="font-mono text-xs text-[var(--app-muted)] uppercase">Page Views (30d)</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--app-ink)]">{summary.totalViews}</p>
        </div>
        <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
          <p className="font-mono text-xs text-[var(--app-muted)] uppercase">Cookieless Uniques</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--app-ink)]">
            {summary.uniqueVisitors}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
          <p className="font-mono text-xs text-[var(--app-muted)] uppercase">Active Locales</p>
          <p className="mt-2 text-2xl font-semibold text-[var(--app-ink)]">
            {summary.byLocale.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
          <p className="font-mono text-xs text-[var(--app-muted)] uppercase">Privacy Mode</p>
          <p className="mt-2 font-mono text-sm font-semibold text-emerald-700">
            0 Cookies · 24h Salt
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--app-line)] bg-[var(--app-surface)] p-4">
        <h3 className="font-mono text-xs font-semibold text-[var(--app-muted)] uppercase">
          Daily Views
        </h3>
        <div className="mt-4 flex h-32 items-end gap-1.5">
          {summary.byDay.length === 0 ? (
            <p className="text-xs text-[var(--app-muted)]">No daily traffic recorded yet.</p>
          ) : (
            summary.byDay.map((d) => (
              <div
                key={d.day}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${d.day}: ${d.views} views`}
              >
                <div
                  className="w-full rounded-t bg-[var(--app-ink)]"
                  style={{ height: `${Math.max(8, Math.round((d.views / maxViews) * 100))}%` }}
                />
                <span className="font-mono text-[9px] text-[var(--app-muted)]">
                  {d.day.slice(5)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <BucketList title="Top Pages" items={summary.topPages} />
        <BucketList title="Locales" items={summary.byLocale} />
        <BucketList title="Devices" items={summary.byDevice} />
        <BucketList title="Referrers" items={summary.topReferrers} />
      </div>
    </div>
  );
}
