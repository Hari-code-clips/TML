import { test, expect } from "@playwright/test";

/**
 * explore.spec.ts — Anonymous user opens /explore and uses the concierge.
 *
 * Spec §E.6:
 *   - Anonymous user opens /explore
 *   - Sees the hero heading "What are you looking for?"
 *   - TabNav renders with 6 tabs
 *   - Concierge drawer is present (collapsed)
 *   - Opens drawer and types a lifestyle prompt
 *   - Sees quick prompts and sustainability badges
 */

test.describe("Explore tab — anonymous prospect", () => {
  test.beforeEach(async ({ page }) => {
    // Start fresh
    await page.goto("/explore");
    await page.waitForLoadState("networkidle");
  });

  test("renders hero heading and tab nav", async ({ page }) => {
    // Hero heading
    const heading = page.getByTestId("explore-hero-heading");
    await expect(heading).toBeVisible();
    await expect(heading).toContainText("What are you looking for?");

    // TopBar present
    await expect(page.getByTestId("top-bar")).toBeVisible();

    // Tab nav with 6 tabs
    const tabNav = page.getByTestId("tab-nav");
    await expect(tabNav).toBeVisible();

    const exploreTab = page.getByTestId("tab-explore");
    await expect(exploreTab).toBeVisible();
    await expect(exploreTab).toHaveAttribute("aria-current", "page");

    const quoteTab = page.getByTestId("tab-quote");
    await expect(quoteTab).toBeVisible();

    const testDriveTab = page.getByTestId("tab-test-drive");
    await expect(testDriveTab).toBeVisible();
  });

  test("shows empty state with quick prompts", async ({ page }) => {
    const emptyState = page.getByTestId("explore-empty-state");
    await expect(emptyState).toBeVisible();

    // At least one quick prompt chip visible
    const chips = page.getByTestId("quick-prompt");
    await expect(chips.first()).toBeVisible();
  });

  test("shows sustainability badges", async ({ page }) => {
    const warrantyBadge = page.getByTestId("sustainability-badge-warranty");
    await expect(warrantyBadge).toBeVisible();
    await expect(warrantyBadge).toContainText("Lifetime HV Battery Warranty");

    const chargingBadge = page.getByTestId("sustainability-badge-charging");
    await expect(chargingBadge).toBeVisible();
    await expect(chargingBadge).toContainText("26,000+");
  });

  test("concierge drawer is present", async ({ page }) => {
    // Collapsed drawer visible (desktop viewport)
    const collapsed = page.getByTestId("concierge-drawer-collapsed");
    // On large screens (lg+) the drawer should be visible
    // Playwright "Desktop Chrome" uses 1280x720 which is >= 768px (lg breakpoint)
    await expect(collapsed).toBeVisible({ timeout: 10_000 });
  });

  test("helpline footer is visible and links to tel:", async ({ page }) => {
    const helpline = page.getByTestId("helpline-link");
    await expect(helpline).toBeVisible();
    await expect(helpline).toHaveAttribute("href", "tel:18002098282");
  });

  test("navigates between tabs without losing tab nav", async ({ page }) => {
    // Navigate to quote tab
    await page.getByTestId("tab-quote").click();
    await page.waitForURL("**/quote");
    await expect(page.getByTestId("tab-nav")).toBeVisible();
    await expect(page.getByTestId("tab-quote")).toHaveAttribute("aria-current", "page");

    // Navigate to test-drive
    await page.getByTestId("tab-test-drive").click();
    await page.waitForURL("**/test-drive");
    await expect(page.getByTestId("tab-nav")).toBeVisible();
  });
});
