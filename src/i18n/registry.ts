import { LOCALES, SITE_SUB_PATHS, type Locale, type LocaleConfig, type SiteSubPath } from "./types";

export { LOCALES, SITE_SUB_PATHS };

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_CONFIGS: Record<Locale, LocaleConfig> = {
  en: {
    code: "en",
    bcp47: "en-US",
    shortLabel: "EN",
    englishName: "English",
    pathPrefix: "",
  },
  fr: {
    code: "fr",
    bcp47: "fr-FR",
    shortLabel: "FR",
    englishName: "French",
    pathPrefix: "/fr",
  },
};

export function isLocale(value: string | null | undefined): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  const base = value.toLowerCase().split(/[-_]/)[0] ?? "";
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

export function homePath(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "/" : `${LOCALE_CONFIGS[locale].pathPrefix}/`;
}

export function localizedPath(locale: Locale, subPath: SiteSubPath): string {
  if (subPath === "") return homePath(locale);
  const prefix = LOCALE_CONFIGS[locale].pathPrefix;
  return `${prefix}/${subPath}`;
}

export function isKnownPublicPath(pathname: string): boolean {
  for (const locale of LOCALES) {
    for (const subPath of SITE_SUB_PATHS) {
      if (localizedPath(locale, subPath) === pathname) return true;
    }
  }
  return false;
}

export interface AlternateHref {
  readonly hreflang: string;
  readonly href: string;
}

export function buildAlternateLinks(siteOrigin: string, subPath: SiteSubPath): AlternateHref[] {
  const origin = siteOrigin.replace(/\/$/, "");
  const links: AlternateHref[] = LOCALES.map((code) => ({
    hreflang: code,
    href: `${origin}${localizedPath(code, subPath)}`,
  }));
  links.push({
    hreflang: "x-default",
    href: `${origin}${localizedPath(DEFAULT_LOCALE, subPath)}`,
  });
  return links;
}
