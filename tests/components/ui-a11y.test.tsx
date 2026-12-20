import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AdminWorkbench } from "../../src/components/admin/AdminWorkbench";
import { LanguageSwitcher } from "../../src/components/ui/LanguageSwitcher";

afterEach(() => {
  cleanup();
});

describe("UI component accessibility and interactions", () => {
  it("renders LanguageSwitcher with current locale indicator and valid hrefs", () => {
    render(<LanguageSwitcher locale="en" subPath="privacy" ariaLabel="Language" />);
    const enLink = screen.getByRole("link", { name: "EN" });
    const frLink = screen.getByRole("link", { name: "FR" });
    expect(enLink.getAttribute("aria-current")).toBe("page");
    expect(enLink.getAttribute("href")).toBe("/privacy");
    expect(frLink.getAttribute("href")).toBe("/fr/privacy");
  });

  it("filters i18n keys and switches between i18n and Analytics tabs in AdminWorkbench", async () => {
    const user = userEvent.setup();
    render(
      <AdminWorkbench
        aiEnabled={false}
        initialI18n={[
          {
            key: "hero.title",
            values: {
              en: { value: "English title", stale: false, overridden: false },
              fr: { value: "Titre français", stale: false, overridden: false },
            },
          },
          {
            key: "privacy.heading",
            values: {
              en: { value: "Privacy policy", stale: false, overridden: false },
              fr: { value: "Politique", stale: true, overridden: true },
            },
          },
        ]}
        initialAnalytics={{
          totalViews: 12,
          uniqueVisitors: 7,
          byDay: [{ day: "2026-12-20", views: 12, uniques: 7 }],
          topPages: [{ label: "/", count: 12 }],
          byLocale: [{ label: "en", count: 12 }],
          byDevice: [{ label: "desktop", count: 12 }],
          topReferrers: [{ label: "direct", count: 12 }],
        }}
      />,
    );

    expect(screen.getByText("hero.title")).toBeTruthy();
    expect(screen.getByText("privacy.heading")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /Stale \(1\)/ }));
    expect(screen.queryByText("hero.title")).toBeNull();
    expect(screen.getByText("privacy.heading")).toBeTruthy();

    await user.click(screen.getByRole("tab", { name: "Analytics" }));
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("0 Cookies · 24h Salt")).toBeTruthy();
  });
});
