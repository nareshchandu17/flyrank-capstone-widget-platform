-- Additive non-destructive lead-intent scoring and auto-draft metadata on Submission
ALTER TABLE "Submission"
  ADD COLUMN "aiIntentScore" DOUBLE PRECISION,
  ADD COLUMN "aiIntentReason" TEXT,
  ADD COLUMN "aiDraftSubject" TEXT,
  ADD COLUMN "aiDraftTone" TEXT,
  ADD COLUMN "aiIntentCheckedAt" TIMESTAMP(3);

CREATE INDEX "Submission_tenantId_aiFlaggedSpam_aiIntent_createdAt_idx"
  ON "Submission"("tenantId", "aiFlaggedSpam", "aiIntent", "createdAt");
