import { readFileSync } from "node:fs";
const code = () =>
  readFileSync("../backend/.local/e2e/latest-code.txt", "utf8");
import { test, expect } from "@playwright/test";
test("galaxy documents orbit and rotate then signup and workspace lead to the client request", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".orbitPaper")).toHaveCount(12);
  const sheet = page.locator(".orbitPaper").first();
  const pose = () => sheet.evaluate((el) => getComputedStyle(el).transform);
  const firstPose = await pose();
  await expect.poll(pose).not.toBe(firstPose);
  await expect(page.locator("video")).toHaveCount(0);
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
  const screen = await page.locator(".cinema").boundingBox();
  expect(screen).toMatchObject({ x: 0, y: 0, width: 360, height: 800 });
  await page.getByText("Skip").click();
  await page.getByText("Create Project Brief").click();
  await page.getByText("Log in", { exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByText("Continue as guest").click();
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
test("intro and signup fit after phone rotation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".orbitPaper")).toHaveCount(12);
    await expect(page.locator(".orbitPaper").last()).toBeInViewport({
      ratio: 1,
    });
    expect(await page.locator(".cinema").boundingBox()).toMatchObject({
      x: 0,
      y: 0,
      width,
      height,
    });
    await expect(page.locator("#create")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".brand")).toBeInViewport({ ratio: 1 });
  }
  await page.locator("#create").click();
  await page.getByText("Create an account").click();
  for (const [width, height] of [
    [568, 320],
    [320, 568],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});
