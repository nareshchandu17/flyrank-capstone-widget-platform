import { expect, test } from "@playwright/test";

const API_BASE = "http://localhost:4000";

test.describe("Self-Serve Onboarding: EmbedModal, Hosted Link & Live Sandbox", () => {
  test("creates widget, verifies EmbedModal, submits on /w/:id, and mounts real SDK on /sandbox/:id", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const email = `e2e+onboard-${Date.now()}@example.com`;
    const regRes = await request.post(`${API_BASE}/api/auth/register`, {
      data: { name: "Onboard E2E", email, password: "Password123!" },
    });
    expect(regRes.status()).toBe(201);
    const { token, tenant } = (await regRes.json()) as {
      token: string;
      tenant: { id: string; name: string; email: string; createdAt: string };
    };

    const widgetRes = await request.post(`${API_BASE}/api/widgets`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        type: "SIGNUP",
        title: "E2E Onboarding Waitlist",
        description: "Join our early access beta.",
        buttonText: "Join Beta",
        fields: [
          { name: "email", label: "Work email", type: "email", required: true },
          { name: "message", label: "Message", type: "textarea", required: false },
        ],
        displayOptions: {
          theme: "dark",
          primaryColor: "#10b981",
          position: "bottom-right",
          delaySeconds: 0,
        },
      },
    });
    expect(widgetRes.status()).toBe(201);
    const { widget } = (await widgetRes.json()) as { widget: { id: string; title: string } };

    // Authenticate browser session
    await page.goto("/login");
    await page.evaluate(
      ({ authToken, authTenant }) => {
        localStorage.setItem("wp_token", authToken);
        localStorage.setItem("wp_tenant", JSON.stringify(authTenant));
      },
      { authToken: token, authTenant: tenant },
    );

    // 1. Open Widgets page -> EmbedModal -> Waiting for first impression & zero localhost:5500
    await page.goto("/widgets");
    await expect(page.getByText("E2E Onboarding Waitlist")).toBeVisible();
    await page.getByRole("button", { name: /^Embed$/i }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Waiting for first impression/i)).toBeVisible();
    const modalText = await dialog.innerText();
    expect(modalText).not.toContain("localhost:5500");

    // Verify all 3 distribution tabs render
    await dialog.getByRole("button", { name: /Next\.js \/ React/i }).click();
    await expect(dialog.locator("pre").getByText(/next\/script/i)).toBeVisible();
    await dialog.getByRole("button", { name: /Hosted Link/i }).click();
    await expect(dialog.getByLabel(/Hosted widget link/i)).toHaveValue(
      new RegExp(`/w/${widget.id}$`),
    );

    // 2. Visit standalone Hosted Widget Link (/w/:widgetId) and submit a lead
    await page.goto(`/w/${widget.id}`);
    await expect(page.getByRole("heading", { name: "E2E Onboarding Waitlist" })).toBeVisible();
    await page.getByLabel(/Work email/i).fill("founder@acme.io");
    await page.getByLabel(/Message/i).fill("Interested in team plan for 25 seats.");

    const submitResponsePromise = page.waitForResponse(
      (res) => res.url().includes("/api/submissions") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Join Beta" }).click();
    const submitResponse = await submitResponsePromise;
    expect(submitResponse.status()).toBe(201);
    await expect(page.getByText(/Thanks — you're all set!/i)).toBeVisible();

    // 3. Re-check EmbedModal -> should now show Live status
    await page.goto("/widgets");
    await page.getByRole("button", { name: /^Embed$/i }).first().click();
    await expect(page.getByRole("dialog").getByText(/Live · \d+ impression/i)).toBeVisible();
    await page.keyboard.press("Escape");

    // 4. Open Built-In Live Sandbox (/sandbox/:widgetId) -> verify real widget.v1.js mounts & submits
    await page.goto(`/sandbox/${widget.id}`);
    await expect(page.getByText(/Triage Inspector/i)).toBeVisible();
    await expect(page.locator(`.wp-widget-box[data-wp-widget-id="${widget.id}"]`)).toBeVisible();

    await page
      .locator(`.wp-widget-box input[type="email"]`)
      .fill("bot@spam.test");
    await page
      .locator(`.wp-widget-box textarea`)
      .fill("asdfasdfasdf qwerqwerqwer zxcvzxcvzxcv");

    const sandboxSubmitPromise = page.waitForResponse(
      (res) => res.url().includes("/api/submissions") && res.request().method() === "POST",
    );
    await page.locator(`.wp-widget-box button[type="submit"]`).click();
    expect((await sandboxSubmitPromise).status()).toBe(201);

    await expect(page.getByText("201 Created")).toBeVisible();
    await expect
      .poll(async () => page.locator("aside").innerText(), { timeout: 15_000 })
      .toMatch(/Gibberish|Clean|Spam|Heuristic/i);

    expect(pageErrors).toEqual([]);
  });
});
