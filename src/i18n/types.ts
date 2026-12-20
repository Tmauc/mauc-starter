export type Locale = "en" | "fr";

export type SiteSubPath = "" | "legal" | "privacy";

export interface LocaleConfig {
  readonly code: Locale;
  readonly bcp47: string;
  readonly nativeLabel: string;
  readonly shortLabel: string;
  readonly englishName: string;
  readonly pathPrefix: string;
  readonly legalPath: string;
  readonly privacyPath: string;
}

export type MessageDict = Record<string, string>;
