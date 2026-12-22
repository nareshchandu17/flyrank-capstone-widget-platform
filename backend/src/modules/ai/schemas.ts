import { z } from "zod";
import { createWidgetSchema } from "@/modules/widgets/schema";

export const promptToWidgetRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(5, "Describe your widget in at least 5 characters")
    .max(500, "Prompt must be under 500 characters"),
});

// Single source of truth: directly derived from POST /api/widgets schema so
// every AI-generated config is guaranteed valid for widget creation with zero
// translation hacks or silently dropped fields.
export const generatedWidgetConfigSchema = createWidgetSchema.omit({ isActive: true });

export type GeneratedWidgetConfig = z.infer<typeof generatedWidgetConfigSchema>;
