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

  await expect(page.getByLabel("Tracking number")).toBeDisabled();
  await expect(page.getByLabel("Created from")).toBeDisabled();
  await expect(page.getByLabel("Created to")).toBeDisabled();

  const createButton = page.getByRole("button", { name: "Create label" });
  const wizard = page.getByRole("dialog");
  await createButton.click();
  await expect(wizard).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(wizard).toBeHidden();
  await expect(createButton).toBeFocused();
  await page.setViewportSize({ width: 390, height: 700 });
  await createButton.click();
  await expect(wizard).toBeInViewport({ ratio: 1 });

  const next = wizard.getByRole("button", { name: "Next" });
  await next.click();
  await expect(wizard.getByRole("heading", { name: "Sender" })).toBeVisible();
  const sender = wizard.getByRole("group", { name: "From", exact: true });
  await expect(sender.getByLabel("Full name")).toBeFocused();
  await sender.getByLabel("Full name").fill("Test Sender");
  await sender.getByLabel("Street address").fill("417 Montgomery St");
  await sender.getByLabel("City").fill("San Francisco");
  await sender.getByLabel("State (2 letters)").fill("CA");
  await sender.getByLabel("ZIP code").fill("94104");

  await next.click();
  await wizard.getByRole("button", { name: "Back" }).click();
  await expect(sender.getByLabel("Full name")).toHaveValue("Test Sender");
  await next.click();

  const recipient = wizard.getByRole("group", { name: "To", exact: true });
  await recipient.getByLabel("Full name").fill("Test Recipient");
  await recipient.getByLabel("Street address").fill("179 N Harbor Dr");
  await recipient.getByLabel("City").fill("Redondo Beach");
  await recipient.getByLabel("State (2 letters)").fill("CA");
  await recipient.getByLabel("ZIP code").fill("90277");

  await next.click();
  await wizard.getByLabel("Weight (oz)").fill("8");
  await wizard.getByLabel("Length (in)").fill("8");
  await wizard.getByLabel("Width (in)").fill("6");
  await wizard.getByLabel("Height (in)").fill("2");

  await next.click();
  await expect(wizard.getByRole("heading", { name: "Review" })).toBeVisible();
  await expect(wizard.getByText("Test Sender", { exact: true })).toBeVisible();
  await expect(wizard.getByText("Test Recipient", { exact: true })).toBeVisible();

  await page.route("**/api/labels", (route) => route.fulfill({
    status: 422,
    json: { message: "Check the shipment details." },
    headers: { "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" },
  }), { times: 1 });
  const generate = wizard.getByRole("button", { name: "Generate test label" });
  await generate.click();
  await expect(wizard.getByRole("alert")).toHaveText("Check the shipment details.");
  await expect(wizard.getByText("Test Sender", { exact: true })).toBeVisible();

  const issuing = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/labels" && response.request().method() === "POST",
  );
  await generate.click();
  const issued = await issuing;
  expect(issued.status()).toBe(201);
  await expect(wizard.getByRole("heading", { name: "Review" })).toBeHidden();
  const { id } = await issued.json();
  const labelUrl = new URL(`/api/labels/${id}`, issued.url()).href;

  const previewDialog = page.getByRole("dialog", { name: "Label preview" });
  await expect(previewDialog).toBeVisible();
  const preview = previewDialog.getByRole("img", { name: `USPS shipping label ${id}` });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("complete", true);
  await expect(preview).toHaveJSProperty("naturalWidth", 1);

  await page.keyboard.press("Escape");
  await expect(previewDialog).toBeHidden();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page, "reviewer.one@example.com");
  const openLabel = page.getByRole("button", { name: "Open label" });
  await openLabel.click();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 1);

  await preview.click();
  await expect(previewDialog).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(previewDialog).toBeHidden();
  await expect(openLabel).toBeFocused();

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
