import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "@/app";
import { prisma } from "@/lib/prisma";
import { registerTenantWithWidget } from "./helpers";

const app = createApp();

describe("self-serve onboarding telemetry & public widget config", () => {
  it("reports isInstalled: false and impressionCount: 0 for a new widget", async () => {
    const { token, widget } = await registerTenantWithWidget(app, "onboarding-fresh");

    const listRes = await request(app)
      .get("/api/widgets")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.widgets[0]).toMatchObject({
      id: widget.id,
      isInstalled: false,
      impressionCount: 0,
      lastImpressionAt: null,
    });

    const detailRes = await request(app)
      .get(`/api/widgets/${widget.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.widget).toMatchObject({
      id: widget.id,
      isInstalled: false,
      impressionCount: 0,
      lastImpressionAt: null,
    });
  });

  it("flips isInstalled to true with count and timestamp after an impression is recorded", async () => {
    const { token, tenantId, widget } = await registerTenantWithWidget(app, "onboarding-installed");

    await prisma.impression.create({
      data: {
        widgetId: widget.id,
        tenantId,
        device: "DESKTOP",
      },
    });

    const listRes = await request(app)
      .get("/api/widgets")
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.widgets[0].isInstalled).toBe(true);
    expect(listRes.body.widgets[0].impressionCount).toBe(1);
    expect(typeof listRes.body.widgets[0].lastImpressionAt).toBe("string");

    const detailRes = await request(app)
      .get(`/api/widgets/${widget.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.widget.isInstalled).toBe(true);
    expect(detailRes.body.widget.impressionCount).toBe(1);
    expect(detailRes.body.widget.lastImpressionAt).toBeTruthy();
  });

  it("returns only safe public fields from GET /api/widgets/:id/config and 404 for unknown IDs", async () => {
    const { widget } = await registerTenantWithWidget(app, "onboarding-public-config");

    const okRes = await request(app).get(`/api/widgets/${widget.id}/config`);
    expect(okRes.status).toBe(200);
    expect(okRes.body).toHaveProperty("id", widget.id);
    expect(okRes.body).toHaveProperty("title");
    expect(okRes.body).toHaveProperty("fields");
    expect(okRes.body).toHaveProperty("buttonText");
    expect(okRes.body).toHaveProperty("displayOptions");
    expect(okRes.body).not.toHaveProperty("tenantId");
    expect(okRes.body).not.toHaveProperty("email");

    const missingRes = await request(app).get(
      "/api/widgets/00000000-0000-0000-0000-000000000000/config",
    );
    expect(missingRes.status).toBe(404);
  });
});
