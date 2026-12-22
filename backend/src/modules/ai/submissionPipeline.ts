import { logger } from "@/lib/logger";
import { classifySubmissionSpam } from "./spamClassifier";
import {
  analyzeSubmissionLeadIntent,
  type LeadIntentInput,
} from "./leadIntentService";

export interface SubmissionTriageInput {
  submissionId: string;
  tenantId: string;
  tenantName?: string;
  widgetTitle: string;
  widgetType?: string;
  data: Record<string, unknown>;
}

const pendingPipelineJobs = new Set<Promise<void>>();

function trackJob(promise: Promise<unknown>, label: string): void {
  const tracked = promise
    .then(() => undefined)
    .catch((err) => {
      logger.warn("Unhandled background submission pipeline error", {
        label,
        error: (err as Error)?.message,
      });
    })
    .finally(() => {
      pendingPipelineJobs.delete(tracked);
    });

  pendingPipelineJobs.add(tracked);
}

/**
 * Full async post-submission pipeline:
 * 1. Two-stage spam check (heuristics -> Gemini).
 * 2. Strict spam gate: if flagged as spam, stop immediately (0 intent tokens spent).
 * 3. Quota/disabled short-circuit: if spam check skipped due to disabled/budget_exceeded, stop cleanly.
 * 4. Run lead-intent scoring + personalized reply auto-drafting.
 */
export function scheduleSubmissionTriage(input: SubmissionTriageInput): void {
  trackJob(
    (async () => {
      const spamOutcome = await classifySubmissionSpam({
        submissionId: input.submissionId,
        tenantId: input.tenantId,
        widgetTitle: input.widgetTitle,
        widgetType: input.widgetType,
        data: input.data,
      });

      // Strict spam gate: never spend tokens scoring or drafting replies for spam
      if (spamOutcome.aiFlaggedSpam) {
        return;
      }

      // Avoid redundant DB/quota writes if AI is globally disabled or tenant already exhausted quota
      if (
        spamOutcome.source === "skipped" &&
        (spamOutcome.skipReason === "disabled" ||
          spamOutcome.skipReason === "budget_exceeded")
      ) {
        return;
      }

      await analyzeSubmissionLeadIntent({
        submissionId: input.submissionId,
        tenantId: input.tenantId,
        tenantName: input.tenantName,
        widgetTitle: input.widgetTitle,
        widgetType: input.widgetType,
        data: input.data,
        tone: "professional",
      });
    })(),
    "triage",
  );
}

/**
 * Standalone async trigger used when a workspace owner rescues a lead
 * by clicking "Not Spam" on a previously unscored submission.
 */
export function scheduleLeadIntentAnalysis(input: LeadIntentInput): void {
  trackJob(analyzeSubmissionLeadIntent(input), "lead_intent");
}

/**
 * Deterministic drain hook for Vitest integration tests.
 */
export async function waitForPendingSubmissionPipelines(): Promise<void> {
  while (pendingPipelineJobs.size > 0) {
    await Promise.allSettled(Array.from(pendingPipelineJobs));
  }
}
