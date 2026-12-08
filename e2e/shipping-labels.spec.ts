import { expect, test, type Locator, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("local-test-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Shipping labels" })).toBeVisible();
}

async function fillShipment(wizard: Locator, checkNavigation = false, recipientName = "Test Recipient") {
  const next = wizard.getByRole("button", { name: "Next" });
  const sender = wizard.getByRole("group", { name: "From", exact: true });
  if (checkNavigation) {
    await next.click();
    await expect(wizard.getByRole("heading", { name: "Sender" })).toBeVisible();
    await expect(sender.getByLabel("Full name")).toBeFocused();
  }
  await sender.getByLabel("Full name").fill("Test Sender");
  await sender.getByLabel("Street address").fill("417 Montgomery St");
  await sender.getByLabel("City").fill("San Francisco");
  await sender.getByLabel("State (2 letters)").fill("CA");
  await sender.getByLabel("ZIP code").fill("94104");

  await next.click();
  if (checkNavigation) {
    await wizard.getByRole("button", { name: "Back" }).click();
    await expect(sender.getByLabel("Full name")).toHaveValue("Test Sender");
    await next.click();
  }

  const recipient = wizard.getByRole("group", { name: "To", exact: true });
  await recipient.getByLabel("Full name").fill(recipientName);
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
  await expect(wizard.getByText(recipientName, { exact: true })).toBeVisible();
}

test("creates and reopens a label only for its owner", async ({ page, browser, baseURL, request }) => {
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

  await fillShipment(wizard, true);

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
  expect(issued.status()).toBe(202);
  await expect(wizard.getByRole("heading", { name: "Review" })).toBeHidden();
  const acceptedHistory = await page.request.get(new URL("/api/labels", issued.url()).href);
  expect(acceptedHistory.status()).toBe(200);
  const { data: [{ id }] } = await acceptedHistory.json();
  const labelUrl = new URL(`/api/labels/${id}`, issued.url()).href;

  const history = page.getByRole("region", { name: "Label history" });
  const checkStatus = history.getByRole("button", { name: "Check status" });
  await expect(history.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open label" })).toHaveCount(0);

  const pendingDownload = await page.request.get(labelUrl);
  expect(pendingDownload.status()).toBe(404);

  const firstCheck = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/labels" && response.request().method() === "GET",
  );
  await checkStatus.click();
  expect((await firstCheck).status()).toBe(200);

  const workerStarted = await request.post(new URL("/__e2e/start-worker", issued.url()).href);
  expect(workerStarted.status()).toBe(204);
  await expect(history.getByText("Ready", { exact: true })).toBeVisible({ timeout: 15_000 });
  const [download] = await Promise.all([
    page.waitForResponse((response) => response.url() === labelUrl && response.request().method() === "GET", { timeout: 10_000 }),
    history.getByRole("button", { name: "Open label" }).click(),
  ]);
  expect(download.status(), "Opening a ready label should return its file").toBe(200);
  expect(download.headers()["content-type"]).toContain("image/png");
  const previewDialog = page.getByRole("dialog", { name: "Label preview" });
  await expect(previewDialog).toBeVisible();
  const preview = previewDialog.getByRole("img", { name: `USPS shipping label ${id}` });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("complete", true);
  await expect(preview).toHaveJSProperty("naturalWidth", 1);
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-print-requested", "true");
  });
  await previewDialog.getByRole("button", { name: "Print label" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-print-requested", "true");
  const previewSource = await preview.getAttribute("src");
  expect(previewSource).toBeTruthy();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("main")).toBeHidden();
  await expect(previewDialog).toBeHidden();
  const printable = page.locator(".print-label img");
  await expect(printable).toBeVisible();
  await expect(printable).toHaveAttribute("src", previewSource ?? "");
  await page.emulateMedia({ media: "screen" });

  await page.keyboard.press("Escape");
  await expect(previewDialog).toBeHidden();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  expect((await page.request.get(labelUrl, { headers: { Accept: "application/json" } })).status()).toBe(401);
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

test("shows a failed request when EasyPost returns no USPS rate", async ({ page, request }) => {
  await page.goto("/");
  await signIn(page, "reviewer.one@example.com");
  await page.getByRole("button", { name: "Create label" }).click();
  const wizard = page.getByRole("dialog");
  await fillShipment(wizard, false, "Recipient Without USPS Rate");

  const submission = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/labels" && response.request().method() === "POST",
  );
  await wizard.getByRole("button", { name: "Generate test label" }).click();
  const accepted = await submission;
  expect(accepted.status()).toBe(202);

  const history = page.getByRole("region", { name: "Label history" });
  const pending = history.getByRole("row").filter({ has: page.getByText("Pending", { exact: true }) });
  await expect(pending).toHaveCount(1);
  await pending.getByRole("button", { name: "Check status" }).click();
  expect((await request.post(new URL("/__e2e/start-worker", accepted.url()).href)).status()).toBe(204);

  const failed = history.getByRole("row").filter({ has: page.getByText("Failed", { exact: true }) });
  await expect(failed.getByText(/EasyPost returned no USPS rate/)).toBeVisible({ timeout: 15_000 });
  await expect(failed.getByRole("button", { name: "Open label" })).toHaveCount(0);
  await expect(failed.getByRole("button", { name: "Check status" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Label preview" })).toHaveCount(0);
});

test("a lost submission response prompts a history refresh without another POST", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "reviewer.two@example.com");
  await page.getByRole("button", { name: "Create label" }).click();
  const wizard = page.getByRole("dialog");
  await fillShipment(wizard);

  let submissions = 0;
  let acceptedStatus = 0;
  await page.route("**/api/labels", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }

    submissions++;
    acceptedStatus = (await route.fetch()).status();
    await route.abort();
  });

  await wizard.getByRole("button", { name: "Generate test label" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Reload the page and check your history" })).toBeVisible();
  expect(acceptedStatus).toBe(202);
  expect(submissions).toBe(1);
  await page.reload();
  await expect(page.getByRole("region", { name: "Label history" }).getByText("Pending", { exact: true })).toBeVisible();
  expect(submissions).toBe(1);

  let releaseCheck!: () => void;
  const delayedResponse = new Promise<void>((resolve) => { releaseCheck = resolve; });
  await page.route("**/api/labels?page=1", async (route) => {
    await delayedResponse;
    await route.continue().catch(() => {});
  });

  const statusRequest = page.waitForRequest("**/api/labels?page=1");
  await page.getByRole("button", { name: "Check status" }).click();
  await statusRequest;
  try {
    const canceled = page.waitForEvent("requestfailed", {
      predicate: (req) => new URL(req.url()).pathname === "/api/labels",
    });
    await page.getByRole("button", { name: "Sign out" }).click();
    await canceled;
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Label history" })).toHaveCount(0);
  } finally {
    releaseCheck();
  }
});
