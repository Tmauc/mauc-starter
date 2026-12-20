import type { APIRoute } from "astro";
import { buildAlternateLinks, LOCALES, localizedPath, SITE_SUB_PATHS } from "../i18n/registry";
import { normalizeSiteOrigin, readServerEnv } from "../lib/server/env";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const GET: APIRoute = ({ locals, url }) => {
  const origin = normalizeSiteOrigin(readServerEnv(locals).SITE_URL, url.origin);
  const entries: string[] = [];

  for (const subPath of SITE_SUB_PATHS) {
    const alternates = buildAlternateLinks(origin, subPath);
    const altXml = alternates
      .map(
        (a) =>
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(a.hreflang)}" href="${escapeXml(a.href)}" />`,
      )
      .join("\n");
    for (const locale of LOCALES) {
      const loc = escapeXml(`${origin}${localizedPath(locale, subPath)}`);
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
