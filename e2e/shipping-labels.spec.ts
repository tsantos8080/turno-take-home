import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("local-test-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Shipping labels" })).toBeVisible();
}

async function fillShipment(page: Page) {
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

}

test("creates and reopens a label only for its owner", async ({ page, browser, baseURL, request }) => {
  await page.goto("/");
  await signIn(page, "reviewer.one@example.com");

  await fillShipment(page);

  const issuing = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/labels" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Generate test label" }).click();
  const issued = await issuing;
  expect(issued.status()).toBe(202);
  const acceptedHistory = await page.request.get(new URL("/api/labels", issued.url()).href);
  const { data: [{ id }] } = await acceptedHistory.json();
  const labelUrl = new URL(`/api/labels/${id}`, issued.url()).href;

  const history = page.getByRole("region", { name: "Label history" });
  const checkStatus = history.getByRole("button", { name: "Check status" });
  await expect(history.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open label" })).toHaveCount(0);

  const historyRequests: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/labels" && req.method() === "GET") historyRequests.push(req.url());
  });
  await page.waitForTimeout(2_200);
  expect(historyRequests).toHaveLength(0);

  await checkStatus.click();
  await expect(history.getByRole("button", { name: "Checking…" })).toBeDisabled();
  await expect(checkStatus).toBeEnabled({ timeout: 15_000 });
  await expect(history.getByText("Pending", { exact: true })).toBeVisible();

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
  const preview = page.getByRole("img", { name: `USPS shipping label ${id}` });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("complete", true);
  await expect(preview).toHaveJSProperty("naturalWidth", 1);
  await expect(page.getByRole("button", { name: "Print label" })).toBeEnabled();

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

test("a lost submission response prompts a history refresh without another POST", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "reviewer.two@example.com");
  await fillShipment(page);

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

  await page.getByRole("button", { name: "Generate test label" }).click();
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
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Label history" })).toHaveCount(0);
  } finally {
    releaseCheck();
  }
});
