import { Router } from "express";
import { asyncHandler } from "@/lib/asyncHandler";
import { AppError } from "@/lib/errors";
import { createRateLimiter } from "@/lib/rateLimit";
import { requireAuth } from "@/middleware/auth";
import {
  deviceBreakdownQuerySchema,
  listSubmissionsQuerySchema,
  regenerateDraftBodySchema,
  statsQuerySchema,
  updateDraftBodySchema,
  updateSubmissionSpamSchema,
} from "./schema";
import * as dashboardService from "./service";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

const spamRecheckLimiter = createRateLimiter({
  limit: 10,
  windowSeconds: 60,
  prefix: "ai_spam_recheck",
  keyGenerator: (req) => req.tenantId || req.ip || "anonymous",
});

const draftGenerateLimiter = createRateLimiter({
  limit: 10,
  windowSeconds: 60,
  prefix: "ai_lead_draft",
  keyGenerator: (req) => req.tenantId || req.ip || "anonymous",
});

dashboardRouter.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const { days, widgetId } = statsQuerySchema.parse(req.query);
    const stats = await dashboardService.getStats(req.tenantId!, days, widgetId);
    res.json(stats);
  }),
);

dashboardRouter.get(
  "/geo-breakdown",
  asyncHandler(async (req, res) => {
    const breakdown = await dashboardService.getGeoBreakdown(req.tenantId!);
    res.json({ breakdown });
  }),
);

dashboardRouter.get(
  "/device-breakdown",
  asyncHandler(async (req, res) => {
    const { widgetId } = deviceBreakdownQuerySchema.parse(req.query);
    const breakdown = await dashboardService.getDeviceBreakdown(req.tenantId!, widgetId);
    res.json({ breakdown });
  }),
);

dashboardRouter.get(
  "/submissions",
  asyncHandler(async (req, res) => {
    const { widgetId, q, spam, intent, page, pageSize } = listSubmissionsQuerySchema.parse(req.query);
    const result = await dashboardService.getSubmissions(
      req.tenantId!,
      widgetId,
      q,
      spam,
      intent,
      page,
      pageSize,
    );
    res.json(result);
  }),
);

// PATCH /api/dashboard/submissions/:id/spam — Manual tenant override (auto-scores rescued leads)
dashboardRouter.patch(
  "/submissions/:id/spam",
  asyncHandler(async (req, res) => {
    const parsed = updateSubmissionSpamSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Body must include boolean isSpam",
        parsed.error.flatten().fieldErrors,
      );
    }

    const submission = await dashboardService.setSubmissionSpamOverride({
      tenantId: req.tenantId!,
      submissionId: req.params.id!,
      isSpam: parsed.data.isSpam,
    });

    res.status(200).json({ submission });
  }),
);

// POST /api/dashboard/submissions/:id/recheck-spam — On-demand AI re-classification
dashboardRouter.post(
  "/submissions/:id/recheck-spam",
  spamRecheckLimiter,
  asyncHandler(async (req, res) => {
    const result = await dashboardService.recheckSubmissionSpam({
      tenantId: req.tenantId!,
      submissionId: req.params.id!,
    });

    res.status(200).json(result);
  }),
);

// POST /api/dashboard/submissions/:id/generate-draft — On-demand intent score & reply draft generation
dashboardRouter.post(
  "/submissions/:id/generate-draft",
  draftGenerateLimiter,
  asyncHandler(async (req, res) => {
    const parsed = regenerateDraftBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Invalid tone. Choose professional, friendly, or concise.",
        parsed.error.flatten().fieldErrors,
      );
    }

    const result = await dashboardService.regenerateSubmissionDraft({
      tenantId: req.tenantId!,
      submissionId: req.params.id!,
      tone: parsed.data.tone,
    });

    res.status(200).json(result);
  }),
);

// PATCH /api/dashboard/submissions/:id/draft — Save owner edits to draft subject/body
dashboardRouter.patch(
  "/submissions/:id/draft",
  asyncHandler(async (req, res) => {
    const parsed = updateDraftBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Both draftSubject and draftReply are required.",
        parsed.error.flatten().fieldErrors,
      );
    }

    const submission = await dashboardService.saveSubmissionDraftEdits({
      tenantId: req.tenantId!,
      submissionId: req.params.id!,
      draftSubject: parsed.data.draftSubject,
      draftReply: parsed.data.draftReply,
    });

    res.status(200).json({ submission });
  }),
);
