import { z } from "zod";

export const spamFilterQuerySchema = z.enum(["all", "clean", "spam"]).default("all");

export type SpamFilter = z.infer<typeof spamFilterQuerySchema>;

export const updateSubmissionSpamSchema = z.object({
  isSpam: z.boolean(),
});

export const listSubmissionsQuerySchema = z.object({
  widgetId: z.string().uuid().optional(),
  q: z.string().trim().min(1).max(200).optional(),
  spam: spamFilterQuerySchema,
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
