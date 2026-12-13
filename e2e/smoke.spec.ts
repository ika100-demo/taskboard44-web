import { expect, test } from "@playwright/test";

import { gotoHydrated } from "./hydration";

test.skip(!process.env.SMOKE_BASE_URL, "SMOKE_BASE_URL not set");

// Read-only, so it runs in every environment. A smoke test that creates or changes data also carries
// @writes in its title (or { tag: "@writes" }) and then runs only in dev (#474). Open pages with gotoHydrated
// before filling or clicking: an input before hydration does a native submit and creates nothing.

test("the root page loads at the base URL @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the task list loads without the load error @smoke", async ({ page }) => {
  await gotoHydrated(page, "/");
  const region = page.getByRole("region", { name: "Your tasks" });
  await expect(region).toBeVisible();
  await expect(region.getByText("Tasks could not be loaded. Please try again later.")).toHaveCount(0);
});

test("a task added through the form shows in the list @smoke @writes", async ({ page }) => {
  const title = `smoke-${crypto.randomUUID()}`;
  await gotoHydrated(page, "/");
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByRole("region", { name: "Your tasks" }).getByText(title)).toBeVisible();
});
