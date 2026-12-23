import { Router } from "express";
import { asyncHandler } from "@/lib/asyncHandler";
import { createRateLimiter } from "@/lib/rateLimit";
import { createSubmissionSchema } from "./schema";
import { submitToWidget } from "./service";

export const submissionsRouter = Router();

const submissionRateLimiter = createRateLimiter({
  limit: 10,
  windowSeconds: 60,
  prefix: "submissions",
  keyGenerator: (req) => {
    const widgetId = req.params.widgetId || req.body?.widgetId || "global";
    // Rely strictly on Express's trusted req.ip (configured via `trust proxy`)
    // instead of parsing raw X-Forwarded-For, which clients can spoof.
    const ip = req.ip || "unknown";
    return `${widgetId}:${ip}`;
  },
});

submissionsRouter.post(
  "/",
  submissionRateLimiter,
  asyncHandler(async (req, res) => {
    const input = createSubmissionSchema.parse(req.body);
    const result = await submitToWidget(input, req.ip ?? "unknown");
    // Spam is dropped silently: same 201 shape, no real id, nothing stored —
    // a bot watching the response sees an ordinary "success".
    if (result.spam) {
      res.status(201).json({ id: null, createdAt: new Date().toISOString() });
      return;
    }
    res.status(201).json({ id: result.id, createdAt: result.createdAt });
  }),
);
