import { z } from "zod";

export const spamCategorySchema = z.enum([
  "clean",
  "gibberish",
  "promotional",
  "phishing",
  "bot_abuse",
  "abusive",
]);

export type SpamCategory = z.infer<typeof spamCategorySchema>;

export const spamClassificationResultSchema = z.object({
  spamScore: z.number().min(0).max(1),
  isSpam: z.boolean(),
  category: spamCategorySchema,
  reason: z.string().trim().min(3).max(160),
});

export type SpamClassificationResult = z.infer<typeof spamClassificationResultSchema>;
