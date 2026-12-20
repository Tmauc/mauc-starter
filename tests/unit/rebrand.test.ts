import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_CONFIG, type SiteConfig } from "../../src/config/site";
import { detectPreferredLocale, LOCALE_COOKIE_NAME } from "../../src/i18n/detect";
import { LOCALES } from "../../src/i18n/registry";
import { getStaticMessages, t } from "../../src/i18n/translator";
import { buildAdminSetCookie } from "../../src/lib/auth/adminAuth";
import { buildSiteJsonLd } from "../../src/lib/seo/jsonLd";
import { normalizeSiteOrigin } from "../../src/lib/server/env";

describe("Rebrand guardrail", () => {
  it("keeps astro.config site synchronized with SITE_CONFIG.defaultSiteUrl", async () => {
    const mod = await import("../../astro.config.mjs");
    expect(mod.default.site).toBe(SITE_CONFIG.defaultSiteUrl);
  });

  it("keeps the Cloudflare Worker and D1 names synchronized with SITE_CONFIG.id", async () => {
    const { default: config } = await import("../../cloudflare.config");
    const { worker } = config({ mode: "production", isPreview: false });
    expect(worker.name).toBe(SITE_CONFIG.id);
    expect(worker.env.DB.name).toBe(`${SITE_CONFIG.id}-db`);
  });

  it("derives cookies, fallback origins, JSON-LD, and meta titles dynamically under a rebrand", () => {
    expect(LOCALE_COOKIE_NAME).toBe(`${SITE_CONFIG.cookiePrefix}_locale`);

    const snapshot: SiteConfig = { ...SITE_CONFIG };
    const mutable = SITE_CONFIG as {
      id: string;
      name: string;
      defaultSiteUrl: string;
      cookiePrefix: string;
    };

    try {
      mutable.id = "acme";
      mutable.name = "Acme Studio";
      mutable.defaultSiteUrl = "https://acme.test";
      mutable.cookiePrefix = "acme";

      expect(normalizeSiteOrigin(undefined)).toBe("https://acme.test");
      expect(normalizeSiteOrigin("javascript:alert(1)")).toBe("https://acme.test");
      expect(buildAdminSetCookie("tok", true)).toContain("__Host-acme_admin=tok");
      expect(buildAdminSetCookie("tok", false)).toContain("acme_admin=tok");

      const jsonLd = buildSiteJsonLd("https://acme.test", "en", "", "Home", "Desc");
      expect(JSON.stringify(jsonLd)).toContain("Acme Studio");
      expect(JSON.stringify(jsonLd)).not.toContain("mauc-starter");

      for (const locale of LOCALES) {
        const dict = getStaticMessages(locale);
        for (const key of ["meta.title", "meta.legalTitle", "meta.privacyTitle"] as const) {
          const rendered = t(dict, key, { siteName: SITE_CONFIG.name });
          expect(rendered).toContain("Acme Studio");
          expect(rendered).not.toContain("mauc-starter");
        }
      }
    } finally {
      mutable.id = snapshot.id;
      mutable.name = snapshot.name;
      mutable.defaultSiteUrl = snapshot.defaultSiteUrl;
      mutable.cookiePrefix = snapshot.cookiePrefix;
    }

    expect(
      detectPreferredLocale({
        cookieHeader: `${LOCALE_COOKIE_NAME}=fr`,
        acceptLanguage: "en-US",
        userAgent: "Mozilla/5.0",
      }),
    ).toBe("fr");
  });

  it("forbids hardcoded template identity in core unit tests and locale dictionaries", () => {
    const coreTestSource = fs.readFileSync(path.resolve("tests/unit/core.test.ts"), "utf8");
    expect(coreTestSource).not.toContain("mauc_starter");
    expect(coreTestSource).not.toContain("mauc-starter");

    for (const locale of LOCALES) {
      const dictSource = fs.readFileSync(path.resolve(`src/i18n/locales/${locale}.json`), "utf8");
      expect(dictSource).not.toContain("mauc-starter");
      expect(dictSource).not.toContain("mauc_starter");
    }
  });
});
