import type { Locale, LocaleConfig, SiteSubPath } from "./types";

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALES: readonly Locale[] = ["en", "fr"] as const;

export const LOCALE_CONFIGS: Record<Locale, LocaleConfig> = {
  en: {
    code: "en",
    bcp47: "en-US",
    nativeLabel: "English",
    shortLabel: "EN",
    englishName: "English",
    pathPrefix: "",
    legalPath: "/legal",
    privacyPath: "/privacy",
  },
  fr: {
    code: "fr",
    bcp47: "fr-FR",
    nativeLabel: "Français",
    shortLabel: "FR",
    englishName: "French",
    pathPrefix: "/fr",
    legalPath: "/fr/legal",
    privacyPath: "/fr/privacy",
  },
};

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "fr";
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
  if (subPath === "legal") return LOCALE_CONFIGS[locale].legalPath;
  return LOCALE_CONFIGS[locale].privacyPath;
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
