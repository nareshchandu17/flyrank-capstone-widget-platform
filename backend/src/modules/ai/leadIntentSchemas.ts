import { z } from "zod";

export const leadIntentLevelSchema = z.enum(["HIGH", "MEDIUM", "LOW"]);
export type LeadIntentLevel = z.infer<typeof leadIntentLevelSchema>;

export const draftToneSchema = z.enum(["professional", "friendly", "concise"]);
export type DraftTone = z.infer<typeof draftToneSchema>;

export const leadIntentResultSchema = z.object({
  intent: leadIntentLevelSchema,
  intentScore: z.number().min(0).max(1),
  reason: z.string().trim().min(5).max(180),
  draftSubject: z.string().trim().min(3).max(120),
  draftReply: z.string().trim().min(20).max(2000),
});

export type LeadIntentResult = z.infer<typeof leadIntentResultSchema>;

/**
 * Calibrates the intent tier deterministically from intentScore so badge labels
 * and numeric confidence percentages can never contradict each other.
 */
export function calibrateLeadIntent(score: number): LeadIntentLevel {
  if (score >= 0.72) return "HIGH";
  if (score >= 0.38) return "MEDIUM";
  return "LOW";
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

export function extractLeadEmail(data: Record<string, unknown>): string | null {
  for (const [key, val] of Object.entries(data)) {
    if (typeof val === "string" && key.toLowerCase().includes("email")) {
      const match = val.trim().match(EMAIL_REGEX);
      if (match) return match[0];
    }
  }
  for (const val of Object.values(data)) {
    if (typeof val === "string") {
      const match = val.trim().match(EMAIL_REGEX);
      if (match) return match[0];
    }
  }
  return null;
}
