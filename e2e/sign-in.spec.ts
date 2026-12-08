import { expect, test } from "@playwright/test";

test("shows the responsive sign-in screen and reports rejected credentials", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1024 });
  await page.goto("/");

  const overview = page.getByRole("region", { name: "Project overview" });
  const authentication = page.getByRole("region", { name: "Welcome back" });
  await expect(authentication).toBeVisible();
  const desktopOverview = (await overview.boundingBox())!;
  const desktopForm = (await authentication.boundingBox())!;
  expect(desktopForm.x).toBe(desktopOverview.width);
  expect(desktopForm.y).toBe(desktopOverview.y);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverview = (await overview.boundingBox())!;
  const mobileForm = (await authentication.boundingBox())!;
  expect(mobileForm.x).toBe(mobileOverview.x);
  expect(mobileForm.y).toBe(mobileOverview.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  const password = page.getByLabel("Password", { exact: true });
  await page.getByLabel("Email address").fill("unknown@example.com");
  await password.fill("invalid-test-value");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(authentication.getByRole("alert")).toHaveText("The email or password is incorrect.");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
});
