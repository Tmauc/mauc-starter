import { LOCALE_COOKIE_NAME } from "../../i18n/detect";
import { LOCALES, LOCALE_CONFIGS, localizedPath } from "../../i18n/registry";
import type { Locale, SiteSubPath } from "../../i18n/types";

interface LanguageSwitcherProps {
  readonly locale: Locale;
  readonly subPath: SiteSubPath;
  readonly ariaLabel: string;
}

export function LanguageSwitcher({ locale, subPath, ariaLabel }: LanguageSwitcherProps) {
  const persistLocale = (target: Locale): void => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${LOCALE_COOKIE_NAME}=${target}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex rounded-lg border border-[var(--app-line-strong)] bg-[var(--app-bg)] p-0.5"
    >
      {LOCALES.map((code) => {
        const active = code === locale;
        return (
          <a
            key={code}
            href={localizedPath(code, subPath)}
            hrefLang={code}
            aria-current={active ? "page" : undefined}
            onClick={() => {
              persistLocale(code);
            }}
            className={`inline-flex min-h-9 items-center rounded-md px-2.5 font-mono text-xs font-medium transition-colors ${
              active
                ? "bg-[var(--app-ink)] text-[var(--app-surface)]"
                : "text-[var(--app-muted)] hover:text-[var(--app-ink)]"
            }`}
          >
            {LOCALE_CONFIGS[code].shortLabel}
          </a>
        );
      })}
    </div>
  );
}
