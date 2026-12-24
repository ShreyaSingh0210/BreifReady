import { test, expect } from "@playwright/test";
test("paper geometry and final layout", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const top = page.locator(".orbitPaper").last();
  await expect(top.locator(".paperBand")).toHaveCount(8);
  await expect(page.locator(".starfield")).toBeVisible();
  await page.screenshot({ path: info.outputPath("orbit.png") });
  await expect(page.locator("#create")).toBeVisible();
  await page.screenshot({ path: info.outputPath("stack.png") });
  await page.setViewportSize({ width: 960, height: 540 });
  await expect(top).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("wide.png") });
});
