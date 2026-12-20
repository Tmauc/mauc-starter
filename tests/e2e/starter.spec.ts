import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = ["/", "/fr/", "/legal", "/fr/legal", "/privacy", "/fr/privacy"];

test.describe("mauc-starter E2E, i18n, security & WCAG 2.2 AA", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route} with 0 WCAG 2.2 AA violations and no horizontal overflow`, async ({
      page,
    }) => {
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status()).toBe(200);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow).toBe(false);

      const axeResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(axeResults.violations).toEqual([]);
    });
  }

  test("redirects /en to / with 301, serves sitemap.xml, and gates /admin", async ({ request }) => {
    const enRes = await request.get("/en", { maxRedirects: 0 });
    expect(enRes.status()).toBe(301);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain('hreflang="fr"');
    expect(xml).toContain('hreflang="x-default"');

    const adminPage = await request.get("/admin", { maxRedirects: 0 });
    expect(adminPage.status()).toBe(302);
    expect(adminPage.headers().location).toContain("/admin/login");

    const adminApi = await request.get("/api/admin/i18n", { maxRedirects: 0 });
    expect(adminApi.status()).toBe(401);
  });

  test("renders /admin/login with 0 WCAG 2.2 AA violations", async ({ page }) => {
    const response = await page.goto("/admin/login", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(200);
    const axeResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(axeResults.violations).toEqual([]);
  });
});
