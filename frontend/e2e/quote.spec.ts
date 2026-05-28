import { test, expect } from "@playwright/test";

/**
 * quote.spec.ts — Configure & Quote tab.
 *
 * Spec §E.6:
 *   - User navigates to /quote
 *   - Sees three-column finance panel layout
 *   - Sees sustainability badges
 *   - Concierge drawer is present
 */

test.describe("Quote tab — Configure and Quote", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/quote");
    await page.waitForLoadState("networkidle");
  });

  test("renders the quote heading", async ({ page }) => {
    const heading = page.getByTestId("quote-heading");
    await expect(heading).toBeVisible();
  });

  test("renders three finance panel columns", async ({ page }) => {
    const panels = page.getByTestId("finance-panels");
    await expect(panels).toBeVisible();

    const emiCol = page.getByTestId("emi-column");
    await expect(emiCol).toBeVisible();

    const insuranceCol = page.getByTestId("insurance-column");
    await expect(insuranceCol).toBeVisible();

    const exchangeCol = page.getByTestId("exchange-column");
    await expect(exchangeCol).toBeVisible();
  });

  test("shows empty state panels before any query", async ({ page }) => {
    // Empty state dashes
    await expect(page.getByTestId("empty-panel-emi-calculator")).toBeVisible();
    await expect(page.getByTestId("empty-panel-insurance-quote")).toBeVisible();
    await expect(page.getByTestId("empty-panel-exchange-valuation")).toBeVisible();
  });

  test("sustainability badges present", async ({ page }) => {
    await expect(page.getByTestId("sustainability-badge-warranty")).toBeVisible();
    await expect(page.getByTestId("sustainability-badge-charging")).toBeVisible();
  });

  test("concierge drawer present", async ({ page }) => {
    const drawer = page.getByTestId("concierge-drawer-collapsed");
    await expect(drawer).toBeVisible();
  });

  test("tab nav shows quote tab as active", async ({ page }) => {
    const quoteTab = page.getByTestId("tab-quote");
    await expect(quoteTab).toHaveAttribute("aria-current", "page");
  });
});
