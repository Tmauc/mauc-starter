import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { AdminWorkbench } from "../../src/components/admin/AdminWorkbench";

afterEach(() => {
  cleanup();
});

describe("AdminWorkbench accessibility and interactions", () => {
  it("tracks dirty cells per locale, filters stale keys, and switches sections cleanly", async () => {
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
          dailyUniqueSum: 7,
          byDay: [{ day: "2026-12-20", views: 12, uniques: 7 }],
          topPages: [{ label: "/", count: 12 }],
          byLocale: [{ label: "en", count: 12 }],
          byDevice: [{ label: "desktop", count: 12 }],
          topReferrers: [{ label: "direct", count: 12 }],
        }}
      />,
    );

    const search = screen.getByRole("searchbox", { name: "Search translation keys and copy" });
    expect(search).toBeTruthy();

    const saveHeroBtn = screen.getByRole("button", { name: "Save hero.title" });
    expect((saveHeroBtn as HTMLButtonElement).disabled).toBe(true);

    // Editing only FR marks only FR dirty (never EN)
    const frField = screen.getByLabelText(/^fr/i, { selector: "#i18n-hero\\.title-fr" });
    await user.type(frField, "!");
    expect((saveHeroBtn as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Unsaved (FR)")).toBeTruthy();

    // Filter to stale rows
    await user.click(screen.getByRole("button", { name: /Stale \(1\)/ }));
    expect(screen.queryByText("hero.title")).toBeNull();
    expect(screen.getByText("privacy.heading")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Reset privacy.heading (FR) to default" }),
    ).toBeTruthy();

    // Switch to Analytics section
    await user.click(screen.getByRole("button", { name: "Analytics" }));
    expect(
      screen.getByRole("table", { name: "Daily page views and unique visitors" }),
    ).toBeTruthy();
    expect(screen.getByText("0 Cookies · 24h Salt")).toBeTruthy();
  });
});
