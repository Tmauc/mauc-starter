import { SITE_CONFIG } from "../../config/site";
import { LOCALE_CONFIGS, localizedPath } from "../../i18n/registry";
import type { Locale, SiteSubPath } from "../../i18n/types";

export function buildSiteJsonLd(
  siteUrl: string,
  locale: Locale,
  subPath: SiteSubPath,
  pageTitle: string,
  description: string,
): Record<string, unknown> {
  const origin = siteUrl.replace(/\/$/, "");
  const canonical = `${origin}${localizedPath(locale, subPath)}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: origin,
        name: SITE_CONFIG.name,
        description,
        inLanguage: LOCALE_CONFIGS[locale].bcp47,
      },
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: pageTitle,
        description,
        inLanguage: LOCALE_CONFIGS[locale].bcp47,
        isPartOf: { "@id": `${origin}/#website` },
      },
    ],
  };
}
