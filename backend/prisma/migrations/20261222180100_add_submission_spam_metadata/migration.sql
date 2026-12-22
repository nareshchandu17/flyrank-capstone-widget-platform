-- Additive non-destructive spam classification metadata on Submission
ALTER TABLE "Submission"
  ADD COLUMN "aiSpamCategory" TEXT,
  ADD COLUMN "aiSpamReason" TEXT,
  ADD COLUMN "aiSpamCheckedAt" TIMESTAMP(3);

CREATE INDEX "Submission_tenantId_aiFlaggedSpam_createdAt_idx"
  ON "Submission"("tenantId", "aiFlaggedSpam", "createdAt");
