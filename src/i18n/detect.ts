import { SITE_CONFIG } from "../config/site";
import { DEFAULT_LOCALE, isLocale, normalizeLocale } from "./registry";
import type { Locale } from "./types";

export const LOCALE_COOKIE_NAME = `${SITE_CONFIG.cookiePrefix}_locale`;

const CRAWLER_RE =
  /bot|crawler|spider|slurp|googlebot|bingbot|duckduckbot|baiduspider|yandex|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|applebot|semrush|ahrefs|lighthouse|headlesschrome/i;

function isCrawlerUserAgent(userAgent: string | null): boolean {
  if (!userAgent) return false;
  return CRAWLER_RE.test(userAgent);
}

export function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

interface RankedLang {
  readonly tag: string;
  readonly q: number;
}

export function parseAcceptLanguage(header: string | null): Locale | null {
  if (!header) return null;
  const parsed: RankedLang[] = header
    .split(",")
    .map((entry) => {
      const [rawTag = "", ...params] = entry.trim().split(";");
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const qVal = qParam ? Number(qParam.trim().slice(2)) : 1;
      return { tag: rawTag.trim().toLowerCase(), q: Number.isFinite(qVal) ? qVal : 0 };
    })
    .filter((item) => item.tag.length > 0 && item.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const item of parsed) {
    const primary = item.tag.split("-")[0] ?? "";
    if (isLocale(primary)) return primary;
  }
  return null;
}

export function detectPreferredLocale(input: {
  readonly cookieHeader: string | null;
  readonly acceptLanguage: string | null;
  readonly userAgent: string | null;
}): Locale {
  if (isCrawlerUserAgent(input.userAgent)) return DEFAULT_LOCALE;
  const cookieLocale = readCookieValue(input.cookieHeader, LOCALE_COOKIE_NAME);
  if (isLocale(cookieLocale)) return cookieLocale;
  const headerLocale = parseAcceptLanguage(input.acceptLanguage);
  if (headerLocale) return normalizeLocale(headerLocale);
  return DEFAULT_LOCALE;
}
