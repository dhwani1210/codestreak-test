import { expect, type Page } from "@playwright/test";

/** After onboarding a new user lands on /placement; skip it to reach the path at Level 1. */
export async function skipPlacement(page: Page) {
  await expect(page).toHaveURL(/\/placement$/);
  await page.getByRole("button", { name: "Skip — start at Level 1" }).click();
  await expect(page).toHaveURL(/\/learn$/);
}
