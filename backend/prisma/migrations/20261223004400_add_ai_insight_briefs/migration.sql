-- Additive non-destructive table for cached AI Dashboard Insights Briefs
CREATE TABLE "ai_insight_briefs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "widgetId" TEXT,
    "rangeDays" INTEGER NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "briefJson" JSONB NOT NULL,
    "model" TEXT NOT NULL,
    "submissionCount" INTEGER NOT NULL DEFAULT 0,
    "impressionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_insight_briefs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_insight_briefs_tenantId_rangeDays_createdAt_idx"
    ON "ai_insight_briefs"("tenantId", "rangeDays", "createdAt");

CREATE INDEX "ai_insight_briefs_tenantId_widgetId_rangeDays_createdAt_idx"
    ON "ai_insight_briefs"("tenantId", "widgetId", "rangeDays", "createdAt");
