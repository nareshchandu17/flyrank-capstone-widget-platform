import { expect, test, type Page } from "@playwright/test";

const API_BASE = "http://localhost:4000";
const CUSTOMER_SITE = "http://localhost:5500";
const TOKEN_KEY = "wp_token";

interface TenantSession {
  token: string;
  tenant: { id: string; name: string; email: string; createdAt: string };
}

async function registerTenantApi(prefix: string): Promise<TenantSession> {
  const email = `e2e+${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}@example.com`;
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "E2E Tenant", email, password: "Password123!" }),
  });
  if (!res.ok) {
    throw new Error(`Failed to register test tenant: ${res.status} ${await res.text()}`);
  }
  const body = (await res.json()) as TenantSession;
  return body;
}

async function createWidgetApi(token: string): Promise<string> {
  const res = await fetch(`${API_BASE}/api/widgets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      type: "SIGNUP",
      title: "E2E Lead Capture",
      description: "Tell us about your team.",
      buttonText: "Send inquiry",
      fields: [
        { name: "email", label: "Work email", type: "email", required: true },
        { name: "message", label: "Message", type: "textarea", required: true },
      ],
      displayOptions: {
        position: "inline",
        theme: "dark",
        primaryColor: "#10b981",
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create test widget: ${res.status} ${await res.text()}`);
  }
  const body = (await res.json()) as { widget: { id: string } };
  return body.widget.id;
}

async function signInWithSession(page: Page, session: TenantSession) {
  await page.goto("/login");
  await page.evaluate(
    ([tokenKey, tokenValue, tenantJson]) => {
      window.localStorage.setItem(tokenKey!, tokenValue!);
      window.localStorage.setItem("wp_tenant", tenantJson!);
    },
    [TOKEN_KEY, session.token, JSON.stringify(session.tenant)],
  );
  await page.goto("/submissions");
  await expect(page.getByRole("heading", { name: "Submissions" })).toBeVisible();
}

test.describe("AI Feature 2 — Semantic Spam Classifier E2E", () => {
  test("classifies heuristic spam & clean leads across origins, supports override, re-check, search, and tenant isolation", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const unexpectedServerErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500 && !res.url().includes("recheck-spam")) {
        unexpectedServerErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Provision isolated Tenant A + SIGNUP widget with email + message
    const tenantA = await registerTenantApi("spam-a");
    const widgetId = await createWidgetApi(tenantA.token);

    // 2. Open customer-site (cross-origin :5500), load widget.v1.js, submit obvious gibberish
    await page.goto(CUSTOMER_SITE);
    await page.locator("#widget-id").fill(widgetId);
    await page.locator("#load-btn").click();
    await expect(page.getByLabel(/Work email/i)).toBeVisible();

    const spamSubmitPromise = page.waitForResponse(
      (res) => res.url().includes("/api/submissions") && res.request().method() === "POST",
    );
    await page.getByLabel(/Work email/i).fill("spammer@example.com");
    await page.getByLabel(/Message/i).fill("asdfasdfasdf qwerqwerqwer zxcvzxcvzxcv");
    await page.getByRole("button", { name: "Send inquiry" }).click();

    const spamSubmitRes = await spamSubmitPromise;
    expect(spamSubmitRes.status()).toBe(201);
    expect(spamSubmitRes.headers()["x-ratelimit-limit"]).toBeTruthy();
    const spamSubmitBody = (await spamSubmitRes.json()) as { id: string };
    expect(spamSubmitBody.id).toBeTruthy();

    // 3. Open Dashboard /submissions and verify heuristic spam short-circuit
    await signInWithSession(page, tenantA);

    const inboxTab = page.getByRole("tab", { name: /Inbox/i });
    const spamTab = page.getByRole("tab", { name: /Spam/i });
    const allTab = page.getByRole("tab", { name: /All/i });

    await expect
      .poll(async () => (await spamTab.innerText()).replace(/\s+/g, " ").trim(), {
        timeout: 15_000,
      })
      .toContain("1");
    await expect(inboxTab).toContainText("0");
    await expect(allTab).toContainText("1");

    await spamTab.click();
    await expect(page.getByText("spammer@example.com")).toBeVisible();
    await expect(page.getByText(/Gibberish/i)).toBeVisible();
    await expect(page.getByText(/Heuristic:/i)).toBeVisible();

    // 4. Submit legitimate B2B lead on customer-site
    await page.goto(CUSTOMER_SITE);
    await page.locator("#widget-id").fill(widgetId);
    await page.locator("#load-btn").click();
    await expect(page.getByLabel(/Work email/i)).toBeVisible();

    const cleanSubmitPromise = page.waitForResponse(
      (res) => res.url().includes("/api/submissions") && res.request().method() === "POST",
    );
    await page.getByLabel(/Work email/i).fill("vp@acme.io");
    await page.getByLabel(/Message/i).fill("Interested in annual enterprise pricing for 40 seats.");
    await page.getByRole("button", { name: "Send inquiry" }).click();
    expect((await cleanSubmitPromise).status()).toBe(201);

    // Return to dashboard and verify { clean: 1, spam: 1, all: 2 }
    await page.goto("/submissions");
    await expect
      .poll(
        async () => {
          const allText = (await allTab.innerText()).replace(/\s+/g, " ").trim();
          const cleanText = (await inboxTab.innerText()).replace(/\s+/g, " ").trim();
          const spamText = (await spamTab.innerText()).replace(/\s+/g, " ").trim();
          return { allText, cleanText, spamText };
        },
        { timeout: 15_000 },
      )
      .toEqual({
        allText: expect.stringContaining("2"),
        cleanText: expect.stringContaining("1"),
        spamText: expect.stringContaining("1"),
      });

    await expect(page.getByText("vp@acme.io")).toBeVisible();

    // 5. Human-in-the-loop override: Not Spam -> Mark Spam -> reload persists
    await spamTab.click();
    await expect(page.getByText("spammer@example.com")).toBeVisible();

    const markNotSpamPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/dashboard/submissions/${spamSubmitBody.id}/spam`) &&
        res.request().method() === "PATCH",
    );
    await page.getByRole("button", { name: "Not Spam" }).click();
    expect((await markNotSpamPromise).status()).toBe(200);

    await expect(page.getByText("spammer@example.com")).toBeHidden();
    await expect(inboxTab).toContainText("2");
    await expect(spamTab).toContainText("0");

    // Flip it back to Spam from Inbox
    await inboxTab.click();
    const spammerRow = page.locator("tr", { hasText: "spammer@example.com" });
    await expect(spammerRow).toBeVisible();
    await expect(spammerRow.getByText(/Clean/i)).toBeVisible();

    const markSpamPromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/dashboard/submissions/${spamSubmitBody.id}/spam`) &&
        res.request().method() === "PATCH",
    );
    await spammerRow.getByRole("button", { name: "Mark Spam" }).click();
    expect((await markSpamPromise).status()).toBe(200);

    await expect(inboxTab).toContainText("1");
    await expect(spamTab).toContainText("1");

    // Reload and verify PostgreSQL persistence
    await page.reload();
    await expect(inboxTab).toContainText("1");
    await expect(spamTab).toContainText("1");
    await spamTab.click();
    await expect(page.getByText("spammer@example.com")).toBeVisible();
    await expect(page.getByText("Manual", { exact: true })).toBeVisible();

    // 6. Search filtering stays scoped to active tab
    const searchInput = page.getByPlaceholder("Search name, email, location...");
    await searchInput.fill("vp@acme.io");
    await expect(page.getByText("No submissions match your search.")).toBeVisible();
    await inboxTab.click();
    await expect(page.getByText("vp@acme.io")).toBeVisible();
    await searchInput.fill("");

    // 7. On-demand Re-check button: disabled "Checking..." state + 429 & 503 error handling
    await spamTab.click();
    await expect(page.getByText("spammer@example.com")).toBeVisible();

    await page.route("**/api/dashboard/submissions/*/recheck-spam", async (route) => {
      await new Promise((r) => setTimeout(r, 350));
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "AI_QUOTA_EXCEEDED", message: "Daily AI quota reached." },
        }),
      });
    });

    const recheckBtn = page.getByRole("button", { name: "Re-check" }).first();
    await recheckBtn.click();
    await expect(page.getByRole("button", { name: "Checking..." })).toBeDisabled();
    await expect(page.getByText("Daily AI quota reached.")).toBeVisible();

    await page.unroute("**/api/dashboard/submissions/*/recheck-spam");
    await page.route("**/api/dashboard/submissions/*/recheck-spam", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "AI_DISABLED", message: "AI classification is not configured on this server." },
        }),
      });
    });
    await page.getByRole("button", { name: "Re-check" }).first().click();
    await expect(page.getByText("AI classification is not configured on this server.")).toBeVisible();

    // 8. Tenant isolation: Tenant B sees 0 submissions and gets 404 on PATCH override
    const tenantB = await registerTenantApi("spam-b");
    const forbiddenRes = await fetch(
      `${API_BASE}/api/dashboard/submissions/${spamSubmitBody.id}/spam`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tenantB.token}`,
        },
        body: JSON.stringify({ isSpam: false }),
      },
    );
    expect(forbiddenRes.status).toBe(404);

    await signInWithSession(page, tenantB);
    await expect(page.getByText("No submissions found")).toBeVisible();
    await expect(page.getByRole("tab", { name: /All/i })).toContainText("0");

    expect(pageErrors).toEqual([]);
    expect(unexpectedServerErrors).toEqual([]);
  });
});
