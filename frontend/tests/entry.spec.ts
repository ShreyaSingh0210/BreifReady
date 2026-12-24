import { readFileSync } from "node:fs";
const code = () =>
  readFileSync("../backend/.local/e2e/latest-code.txt", "utf8");
import { test, expect } from "@playwright/test";
test("panther plays once then signup and workspace lead to the client request", async ({
  page,
}) => {
  await page.goto("/");
  const video = page.locator("video");
  await expect(video).toBeVisible();
  expect(
    await video.evaluate(
      (v: HTMLVideoElement) =>
        v.muted && v.playsInline && !v.loop && v.playbackRate === 1,
    ),
  ).toBe(true);
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);
  expect(
    await video.evaluate((v: HTMLVideoElement) => [
      v.videoWidth,
      v.videoHeight,
    ]),
  ).toEqual([1920, 1080]);
  await page.getByText("Create Project Brief").click();
  await page.getByText("Create an account").click();
  await page.getByLabel("Username").fill(`alex${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("sample-testing-123");
  await page.getByText("Create account", { exact: true }).click();
  await page.getByLabel("Save conversation history").selectOption("7");
  await page.getByLabel("Workspace name").fill("Studio North");
  await page.getByText("Create Workspace", { exact: true }).click();
  await expect(page.getByText("Studio North")).toBeVisible();
  await page.reload();
  await page.getByText("New project", { exact: true }).click();
  await page.getByLabel("Project name").fill("Bake shop");
  await page.getByLabel("Client or business name").fill("Cakes");
  await page.getByLabel("Client email").fill(`cakes${Date.now()}@example.com`);
  await page
    .getByLabel("Original request")
    .fill("A website for a bakery with cakes");
  await page.getByText("Save and open project").click();
  await expect(page.getByLabel("Client request")).toHaveValue(
    "A website for a bakery with cakes",
  );
  await page.getByText("Client questionnaire", { exact: false }).click();
  await page.getByText("Create private link").click();
  const url = await page.getByLabel("Private link").inputValue();
  const client = await page.context().browser()!.newPage();
  await client.goto(url);
  await client.getByText("Send verification code").click();
  await client.getByLabel("Verification code").waitFor();
  await client.getByLabel("Verification code").fill(code());
  await client.getByText("Verify", { exact: true }).click();
  await client.getByText(/Round 1 of/).waitFor();
  for (let i = 0; i < 3; i++) {
    for (const field of await client.locator("input").all())
      await field.fill("Yes");
    await client.getByText("Continue", { exact: true }).click();
  }
  await client.getByText("Favourite", { exact: true }).first().click();
  await client.getByText("Continue", { exact: true }).click();
  await client.getByText("Submit answers").click();
  await expect(client.getByText("Your answers were delivered.")).toBeVisible();
  await client.close();
  await page.getByText("Refresh", { exact: true }).click();
  await page.getByText("Conversations (1)").click();
  await expect(page.getByText("Client · Yes").first()).toBeVisible();
});
test("skip, login, logout and reduced motion on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByText("Skip").click();
  await page.getByText("Create Project Brief").click();
  await page.getByText("Log in", { exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByText("Continue as demo guest").click();
  await page.getByLabel("Workspace name").fill("Testing");
  await page.getByText("Create Workspace", { exact: true }).click();
  await expect(page.getByLabel("Client request")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.emulateMedia({ reducedMotion: "reduce" });
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Log out").click();
  await expect(page.getByText("Create Project Brief")).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
});
