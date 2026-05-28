import { test, expect } from "@playwright/test";

/**
 * test-drive.spec.ts — Test Drive tab.
 *
 * Spec §E.6:
 *   - User navigates to /test-drive
 *   - Sees dealer map placeholder and slot picker
 *   - Sees test drive tips panel
 *   - Concierge drawer present
 */

test.describe("Test Drive tab", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-drive");
    await page.waitForLoadState("networkidle");
  });

  test("renders heading and map section", async ({ page }) => {
    const heading = page.getByTestId("test-drive-heading");
    await expect(heading).toBeVisible();
    await expect(heading).toContainText("Book a Test Drive");

    const mapSection = page.getByTestId("test-drive-map-section");
    await expect(mapSection).toBeVisible();

    const map = page.getByTestId("dealer-map");
    await expect(map).toBeVisible();
  });

  test("renders slot picker with dealers and slots", async ({ page }) => {
    const picker = page.getByTestId("slot-picker");
    await expect(picker).toBeVisible();

    // At least one dealer option visible
    const dealers = page.getByTestId("dealer-option");
    await expect(dealers.first()).toBeVisible();

    // At least one slot
    const slots = page.getByTestId("slot-option");
    await expect(slots.first()).toBeVisible();
  });

  test("renders test drive tips panel", async ({ page }) => {
    const tips = page.getByTestId("test-drive-tips");
    await expect(tips).toBeVisible();
  });

  test("concierge drawer present", async ({ page }) => {
    const drawer = page.getByTestId("concierge-drawer-collapsed");
    await expect(drawer).toBeVisible();
  });

  test("tab nav shows test-drive as active", async ({ page }) => {
    const tab = page.getByTestId("tab-test-drive");
    await expect(tab).toHaveAttribute("aria-current", "page");
  });
});
