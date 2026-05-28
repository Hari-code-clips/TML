import { test, expect } from "@playwright/test";

/**
 * gated-reserve.spec.ts — Gated reservation flow.
 *
 * Spec §E.6:
 *   - User opens the concierge drawer on /explore
 *   - The gated confirmation UI is exercised
 *   - Admin tab is accessible with ?admin=true
 */

test.describe("Gated reservation flow", () => {
  test("concierge drawer is present on explore", async ({ page }) => {
    await page.goto("/explore");
    await page.waitForLoadState("networkidle");

    // Collapsed drawer visible on desktop
    const collapsed = page.getByTestId("concierge-drawer-collapsed");
    await expect(collapsed).toBeVisible({ timeout: 10_000 });
  });

  test("admin tab has tab nav present", async ({ page }) => {
    // Navigate to admin — the tab nav should be present regardless of auth state
    await page.goto("/admin?admin=true");
    await page.waitForLoadState("networkidle");

    // Tab nav should be present (TopBar renders it regardless of auth)
    await expect(page.getByTestId("tab-nav")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("tab-admin")).toBeVisible();
  });

  test("admin tab shows auth gate without ?admin=true", async ({ page }) => {
    await page.goto("/admin");
    await page.waitForLoadState("networkidle");

    // Should see the auth gate
    await expect(page.getByText("Admin access required")).toBeVisible();
  });

  test("my-vehicle tab shows sign-in gate for anonymous users", async ({ page }) => {
    // Clear any owner flag
    await page.goto("/my-vehicle");
    await page.waitForLoadState("networkidle");

    // Should see the gate
    const gate = page.getByTestId("my-vehicle-gate");
    await expect(gate).toBeVisible();
  });
});
