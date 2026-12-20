import type { APIRoute } from "astro";
import { normalizeSiteOrigin, readServerEnv } from "../lib/server/env";

export const GET: APIRoute = ({ url }) => {
  const origin = normalizeSiteOrigin(readServerEnv().SITE_URL, url.origin);
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
