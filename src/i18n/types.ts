export const LOCALES = ["en", "fr"] as const;

export type Locale = (typeof LOCALES)[number];

export const SITE_SUB_PATHS = ["", "legal", "privacy"] as const;

export type SiteSubPath = (typeof SITE_SUB_PATHS)[number];

export interface LocaleConfig {
  readonly code: Locale;
  readonly bcp47: string;
  readonly shortLabel: string;
  readonly englishName: string;
  readonly pathPrefix: string;
}

export type MessageDict = Record<string, string>;
