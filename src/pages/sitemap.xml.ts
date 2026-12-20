import type { APIRoute } from "astro";
import { SITE_CONFIG } from "../config/site";
import { buildAlternateLinks, LOCALES, localizedPath } from "../i18n/registry";
import type { SiteSubPath } from "../i18n/types";
import { readServerEnv } from "../lib/server/env";

const SUB_PATHS: readonly SiteSubPath[] = ["", "legal", "privacy"];

export const GET: APIRoute = ({ locals }) => {
  const origin = (readServerEnv(locals).SITE_URL ?? SITE_CONFIG.defaultSiteUrl).replace(/\/$/, "");
  const entries: string[] = [];

  for (const subPath of SUB_PATHS) {
    const alternates = buildAlternateLinks(origin, subPath);
    const altXml = alternates
      .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`)
      .join("\n");
    for (const locale of LOCALES) {
      const loc = `${origin}${localizedPath(locale, subPath)}`;
      entries.push(`  <url>\n    <loc>${loc}</loc>\n${altXml}\n  </url>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
