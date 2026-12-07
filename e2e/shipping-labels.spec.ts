import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("local-test-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Shipping labels" })).toBeVisible();
}

test("creates and reopens a label only for its owner", async ({ page, browser, baseURL }) => {
  await page.goto("/");
  await signIn(page, "reviewer.one@example.com");

  const sender = page.getByRole("group", { name: "From", exact: true });
  await sender.getByLabel("Full name").fill("Test Sender");
  await sender.getByLabel("Street address").fill("417 Montgomery St");
  await sender.getByLabel("City").fill("San Francisco");
  await sender.getByLabel("State (2 letters)").fill("CA");
  await sender.getByLabel("ZIP code").fill("94104");

  const recipient = page.getByRole("group", { name: "To", exact: true });
  await recipient.getByLabel("Full name").fill("Test Recipient");
  await recipient.getByLabel("Street address").fill("179 N Harbor Dr");
  await recipient.getByLabel("City").fill("Redondo Beach");
  await recipient.getByLabel("State (2 letters)").fill("CA");
  await recipient.getByLabel("ZIP code").fill("90277");

  await page.getByLabel("Weight (oz)").fill("8");
  await page.getByLabel("Length (in)").fill("8");
  await page.getByLabel("Width (in)").fill("6");
  await page.getByLabel("Height (in)").fill("2");

  const issuing = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/labels" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Generate test label" }).click();
  const issued = await issuing;
  expect(issued.status()).toBe(201);
  const { id } = await issued.json();
  const labelUrl = new URL(`/api/labels/${id}`, issued.url()).href;

  const preview = page.getByRole("img", { name: `USPS shipping label ${id}` });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("complete", true);
  await expect(preview).toHaveJSProperty("naturalWidth", 1);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page, "reviewer.one@example.com");
  await page.getByRole("button", { name: "Open label" }).click();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 1);

  const secondAccount = await browser.newContext({ baseURL });
  try {
    const secondPage = await secondAccount.newPage();
    await secondPage.goto("/");
    await signIn(secondPage, "reviewer.two@example.com");
    await expect(secondPage.getByText("Your generated labels will appear here.")).toBeVisible();
    const directAccess = await secondPage.goto(labelUrl);
    expect(directAccess?.status()).toBe(404);
  } finally {
    await secondAccount.close();
  }
});
