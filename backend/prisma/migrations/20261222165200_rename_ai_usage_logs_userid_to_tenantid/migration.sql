-- Non-destructive rename of userId -> tenantId to align with core tenantId convention
ALTER TABLE "ai_usage_logs" RENAME COLUMN "userId" TO "tenantId";

-- Rename index to match the renamed column
ALTER INDEX "ai_usage_logs_userId_createdAt_idx" RENAME TO "ai_usage_logs_tenantId_createdAt_idx";
