import { z } from "zod";
import { draftToneSchema } from "@/modules/ai/leadIntentSchemas";

export const spamFilterQuerySchema = z.enum(["all", "clean", "spam"]).default("all");

export type SpamFilter = z.infer<typeof spamFilterQuerySchema>;

export const intentFilterQuerySchema = z
  .enum(["all", "HIGH", "MEDIUM", "LOW", "unscored"])
  .default("all");

export type IntentFilter = z.infer<typeof intentFilterQuerySchema>;

export const updateSubmissionSpamSchema = z.object({
  isSpam: z.boolean(),
});

export const regenerateDraftBodySchema = z.object({
  tone: draftToneSchema.default("professional"),
});

export const updateDraftBodySchema = z.object({
  draftSubject: z
    .string()
    .trim()
    .min(1, "Subject is required")
    .max(120, "Subject must be 120 characters or fewer"),
  draftReply: z
    .string()
    .trim()
    .min(1, "Reply body is required")
    .max(4000, "Reply must be 4000 characters or fewer"),
});

export const listSubmissionsQuerySchema = z.object({
  widgetId: z.string().uuid().optional(),
  q: z.string().trim().min(1).max(200).optional(),
  spam: spamFilterQuerySchema,
  intent: intentFilterQuerySchema,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const statsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
  widgetId: z.string().uuid().optional(),
});

export const deviceBreakdownQuerySchema = z.object({
  widgetId: z.string().uuid().optional(),
});
