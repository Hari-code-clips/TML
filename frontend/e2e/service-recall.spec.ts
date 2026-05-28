import { test, expect } from "@playwright/test";

/**
 * service-recall.spec.ts — Service tab and recall notice.
 *
 * Spec §E.6:
 *   - User navigates to /service
 *   - Sees the roadside emergency strip (always visible)
 *   - Sees the service empty state
 *   - Can open the accident modal
 *   - Concierge drawer present
 */

test.describe("Service tab", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/service");
    await page.waitForLoadState("networkidle");
  });

  test("renders service heading", async ({ page }) => {
    const heading = page.getByTestId("service-heading");
    await expect(heading).toBeVisible();
    await expect(heading).toContainText("Service Centre");
  });

  test("roadside emergency strip always visible", async ({ page }) => {
    const strip = page.getByTestId("roadside-strip");
    await expect(strip).toBeVisible();
    await expect(strip).toContainText("Roadside Emergency");

    // CTA links to tel:
    const cta = page.getByTestId("roadside-cta");
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "tel:18002098282");
  });

  test("service empty state visible with quick actions", async ({ page }) => {
    const empty = page.getByTestId("service-empty-state");
    await expect(empty).toBeVisible();

    const actions = page.getByTestId("service-quick-action");
    await expect(actions.first()).toBeVisible();
  });

  test("accident reporting button is visible", async ({ page }) => {
    const accidentBtn = page.getByTestId("accident-button");
    await expect(accidentBtn).toBeVisible({ timeout: 10_000 });
    await expect(accidentBtn).toContainText("Report an Accident");
  });

  test("concierge drawer present", async ({ page }) => {
    const drawer = page.getByTestId("concierge-drawer-collapsed");
    await expect(drawer).toBeVisible();
  });

  test("helpline footer on service page", async ({ page }) => {
    const helpline = page.getByTestId("helpline-link");
    await expect(helpline).toBeVisible();
  });
});
