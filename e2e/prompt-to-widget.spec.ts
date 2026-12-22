import { expect, test } from "@playwright/test";

const API_BASE = "http://localhost:4000";
const TOKEN_KEY = "wp_token";

async function registerTenantApi() {
  const email = `e2e+p2w-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "E2E Prompt Tenant", email, password: "Password123!" }),
  });
  if (!res.ok) {
    throw new Error(`Failed to register tenant: ${res.status}`);
  }
  const body = (await res.json()) as {
    token: string;
    tenant: { id: string; name: string; email: string; createdAt: string };
  };
  return body;
}

test.describe("AI Feature 1 — Prompt-to-Widget Regression Smoke", () => {
  test("validates short prompt, hydrates generated config into builder, saves via POST /api/widgets, and handles 429 cleanly", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const session = await registerTenantApi();

    let usageCalled = false;
    await page.route("**/api/ai/usage", async (route) => {
      usageCalled = true;
      await route.continue();
    });

    await page.goto("/login");
    await page.evaluate(
      ([key, tokenValue, tenantJson]) => {
        window.localStorage.setItem(key!, tokenValue!);
        window.localStorage.setItem("wp_tenant", tenantJson!);
      },
      [TOKEN_KEY, session.token, JSON.stringify(session.tenant)],
    );

    await page.goto("/widgets/new");
    await expect(page.getByText("AI Prompt-to-Widget")).toBeVisible();
    await expect.poll(() => usageCalled).toBe(true);

    // 1. Short prompt validation
    const promptInput = page.getByPlaceholder(/Describe your widget/i);
    await promptInput.fill("hi");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.getByRole("alert")).toContainText("at least 5 characters");

    // 2. Stubbed 429 quota error keeps manual form usable
    await page.route("**/api/ai/generate-widget", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "AI_QUOTA_EXCEEDED", message: "Daily AI limit reached" },
        }),
      });
    });

    await promptInput.fill("Dark mode waitlist form with name and work email");
    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.getByRole("alert")).toContainText("Daily AI limit reached");
    await expect(page.getByLabel("Title")).toBeEnabled();

    // 3. Stubbed 200 valid dark-mode SIGNUP widget config hydrates builder and saves to Postgres
    await page.unroute("**/api/ai/generate-widget");
    await page.route("**/api/ai/generate-widget", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          config: {
            type: "SIGNUP",
            title: "Join the E2E Waitlist",
            description: "Early access for builders.",
            buttonText: "Request invite",
            fields: [
              { name: "fullName", label: "Full name", type: "text", required: true },
              { name: "workEmail", label: "Work email", type: "email", required: true },
            ],
            displayOptions: {
              position: "center",
              delaySeconds: 0,
              theme: "dark",
              primaryColor: "#10b981",
              fontFamily: "system",
              borderRadius: 10,
              shadow: "medium",
              animation: "fade",
            },
          },
        }),
      });
    });

    await page.getByRole("button", { name: "Generate" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Join the E2E Waitlist");
    await expect(page.getByLabel("Button text")).toHaveValue("Request invite");
    await expect(page.getByText(/Draft updated/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo AI draft" })).toBeVisible();

    const createWidgetPromise = page.waitForResponse(
      (res) => res.url().endsWith("/api/widgets") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Create widget" }).click();
    const createRes = await createWidgetPromise;
    expect(createRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/widgets\/.+\?tab=embed/);

    expect(pageErrors).toEqual([]);
  });
});
