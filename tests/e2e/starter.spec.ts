import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { SITE_CONFIG } from "../../src/config/site";

const PUBLIC_ROUTES = ["/", "/fr/", "/legal", "/fr/legal", "/privacy", "/fr/privacy"];

test.describe(`${SITE_CONFIG.name} E2E, i18n, security & WCAG 2.2 AA`, () => {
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

  test("blocks /en open redirects, serves sitemap.xml & robots.txt, and gates /admin", async ({
    request,
  }) => {
    const enRes = await request.get("/en", { maxRedirects: 0 });
    expect(enRes.status()).toBe(301);

    const openRedirect = await request.get("/en//outside.example/evil", { maxRedirects: 0 });
    expect(openRedirect.status()).toBe(301);
    const loc = openRedirect.headers().location ?? "";
    expect(new URL(loc).hostname).toBe("127.0.0.1");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain('hreflang="fr"');
    expect(xml).toContain('hreflang="x-default"');

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Sitemap:");

    const notFound = await request.get("/does-not-exist");
    expect(notFound.status()).toBe(404);

    // Astro serves a page at its .html address too.
    for (const path of ["/admin", "/admin.html", "/admin/", "/admin/index.html", "/%61dmin.html"]) {
      const adminPage = await request.get(path, { maxRedirects: 0 });
      expect(adminPage.status(), path).toBe(302);
      expect(adminPage.headers().location).toContain("/admin/login");
    }

    const adminApi = await request.get("/api/admin/i18n", { maxRedirects: 0 });
    expect(adminApi.status()).toBe(401);
  });

  test("switches FR -> EN cleanly via ?lang= without redirect loop even with Accept-Language: fr", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      locale: "fr-FR",
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0",
    });
    const page = await context.newPage();
    await page.goto("/", { waitUntil: "networkidle" });
    expect(new URL(page.url()).pathname).toBe("/fr/");

    await page.getByRole("link", { name: "EN", exact: true }).click();
    await page.waitForURL((u) => u.pathname === "/");
    expect(new URL(page.url()).pathname).toBe("/");
    expect(await page.locator("html").getAttribute("lang")).toBe("en-US");
    await context.close();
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
