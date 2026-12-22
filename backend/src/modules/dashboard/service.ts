import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { DraftTone } from "@/modules/ai/leadIntentSchemas";
import { analyzeSubmissionLeadIntent } from "@/modules/ai/leadIntentService";
import { classifySubmissionSpam } from "@/modules/ai/spamClassifier";
import { scheduleLeadIntentAnalysis } from "@/modules/ai/submissionPipeline";
import * as dashboardRepository from "./repository";
import type { IntentFilter, SpamFilter } from "./schema";

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function serializeSubmission(s: {
  id: string;
  widgetId: string;
  widget: { title: string };
  data: unknown;
  country: string | null;
  city: string | null;
  aiSpamScore: number | null;
  aiFlaggedSpam: boolean;
  aiSpamCategory: string | null;
  aiSpamReason: string | null;
  aiSpamCheckedAt: Date | null;
  aiIntent: string | null;
  aiIntentScore: number | null;
  aiIntentReason: string | null;
  aiDraftSubject: string | null;
  aiDraftReply: string | null;
  aiDraftTone: string | null;
  aiIntentCheckedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: s.id,
    widgetId: s.widgetId,
    widgetTitle: s.widget.title,
    data: s.data,
    country: s.country,
    city: s.city,
    aiSpamScore: s.aiSpamScore,
    aiFlaggedSpam: s.aiFlaggedSpam,
    aiSpamCategory: s.aiSpamCategory,
    aiSpamReason: s.aiSpamReason,
    aiSpamCheckedAt: s.aiSpamCheckedAt,
    aiIntent: s.aiIntent,
    aiIntentScore: s.aiIntentScore,
    aiIntentReason: s.aiIntentReason,
    aiDraftSubject: s.aiDraftSubject,
    aiDraftReply: s.aiDraftReply,
    aiDraftTone: s.aiDraftTone,
    aiIntentCheckedAt: s.aiIntentCheckedAt,
    createdAt: s.createdAt,
  };
}

export async function getStats(tenantId: string, days = 30, widgetId?: string) {
  const since = new Date(Date.now() - days * DAY_MS);

  const [total, today, widgetCount, totalImpressions, performance, recent] = await Promise.all([
    dashboardRepository.countTotalSubmissions(tenantId, widgetId),
    dashboardRepository.countSubmissionsSince(tenantId, new Date(Date.now() - DAY_MS), widgetId),
    dashboardRepository.countWidgets(tenantId),
    dashboardRepository.countTotalImpressions(tenantId, widgetId),
    dashboardRepository.widgetPerformance(tenantId),
    dashboardRepository.submissionsSince(tenantId, since, widgetId),
  ]);

  const countsByDay = new Map<string, number>();
  for (const { createdAt } of recent) {
    const key = dayKey(createdAt);
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
  }

  const timeSeries = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.now() - (days - 1 - i) * DAY_MS);
    const key = dayKey(date);
    return { date: key, count: countsByDay.get(key) ?? 0 };
  });

  return {
    totalSubmissions: total,
    submissionsLast24h: today,
    totalWidgets: widgetCount,
    totalImpressions,
    conversionRate: totalImpressions > 0 ? total / totalImpressions : 0,
    submissionsPerWidget: performance,
    timeSeries,
  };
}

export function getGeoBreakdown(tenantId: string) {
  return dashboardRepository.geoBreakdown(tenantId);
}

export function getDeviceBreakdown(tenantId: string, widgetId?: string) {
  return dashboardRepository.deviceBreakdown(tenantId, widgetId);
}

export async function getSubmissions(
  tenantId: string,
  widgetId: string | undefined,
  q: string | undefined,
  spam: SpamFilter,
  intent: IntentFilter,
  page: number,
  pageSize: number,
) {
  const [{ items, total }, counts, intentCounts] = await Promise.all([
    dashboardRepository.listSubmissions({ tenantId, widgetId, q, spam, intent, page, pageSize }),
    dashboardRepository.getSubmissionSpamCounts(tenantId, widgetId),
    dashboardRepository.getSubmissionIntentCounts(tenantId, widgetId),
  ]);
  return {
    items: items.map(serializeSubmission),
    total,
    page,
    pageSize,
    counts,
    intentCounts,
  };
}

export async function setSubmissionSpamOverride(params: {
  tenantId: string;
  submissionId: string;
  isSpam: boolean;
}) {
  const existing = await prisma.submission.findFirst({
    where: { id: params.submissionId, tenantId: params.tenantId },
    include: {
      widget: {
        select: {
          id: true,
          title: true,
          type: true,
          tenant: { select: { name: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, "SUBMISSION_NOT_FOUND", "Submission not found");
  }

  const updated = await prisma.submission.update({
    where: { id: existing.id },
    data: {
      aiFlaggedSpam: params.isSpam,
      aiSpamScore: params.isSpam ? 1.0 : 0.0,
      aiSpamCategory: "manual",
      aiSpamReason: params.isSpam
        ? "Manually marked as spam by workspace owner"
        : "Manually marked as legitimate lead by workspace owner",
      aiSpamCheckedAt: new Date(),
    },
    include: { widget: { select: { title: true } } },
  });

  // Auto-score rescued leads that were previously gated by the spam filter
  if (!params.isSpam && !existing.aiIntentCheckedAt) {
    scheduleLeadIntentAnalysis({
      submissionId: existing.id,
      tenantId: params.tenantId,
      tenantName: existing.widget.tenant?.name,
      widgetTitle: existing.widget.title,
      widgetType: existing.widget.type,
      data: (existing.data as Record<string, unknown>) ?? {},
      tone: "professional",
    });
  }

  return serializeSubmission(updated);
}

export async function recheckSubmissionSpam(params: {
  tenantId: string;
  submissionId: string;
}) {
  const existing = await prisma.submission.findFirst({
    where: { id: params.submissionId, tenantId: params.tenantId },
    include: { widget: { select: { title: true, type: true } } },
  });

  if (!existing) {
    throw new AppError(404, "SUBMISSION_NOT_FOUND", "Submission not found");
  }

  const outcome = await classifySubmissionSpam({
    submissionId: existing.id,
    tenantId: params.tenantId,
    widgetTitle: existing.widget.title,
    widgetType: existing.widget.type,
    data: (existing.data as Record<string, unknown>) ?? {},
  });

  if (outcome.source === "skipped") {
    if (outcome.skipReason === "budget_exceeded") {
      throw new AppError(
        429,
        "AI_QUOTA_EXCEEDED",
        "Daily AI quota reached. Try again tomorrow or classify manually.",
      );
    }
    if (outcome.skipReason === "disabled") {
      throw new AppError(503, "AI_DISABLED", "AI classification is not configured on this server.");
    }
    throw new AppError(
      502,
      "AI_CLASSIFICATION_FAILED",
      "AI spam check could not complete right now. Please try again.",
    );
  }

  const updated = await prisma.submission.findUniqueOrThrow({
    where: { id: existing.id },
    include: { widget: { select: { title: true } } },
  });

  return { submission: serializeSubmission(updated), outcome };
}

export async function regenerateSubmissionDraft(params: {
  tenantId: string;
  submissionId: string;
  tone: DraftTone;
}) {
  const existing = await prisma.submission.findFirst({
    where: { id: params.submissionId, tenantId: params.tenantId },
    include: {
      widget: {
        select: {
          id: true,
          title: true,
          type: true,
          tenant: { select: { name: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, "SUBMISSION_NOT_FOUND", "Submission not found");
  }

  if (existing.aiFlaggedSpam) {
    throw new AppError(
      409,
      "SPAM_SUBMISSION",
      "Mark this submission as Not Spam before generating a lead reply draft.",
    );
  }

  const outcome = await analyzeSubmissionLeadIntent({
    submissionId: existing.id,
    tenantId: params.tenantId,
    tenantName: existing.widget.tenant?.name,
    widgetTitle: existing.widget.title,
    widgetType: existing.widget.type,
    data: (existing.data as Record<string, unknown>) ?? {},
    tone: params.tone,
  });

  if (outcome.source === "skipped") {
    if (outcome.skipReason === "budget_exceeded") {
      throw new AppError(
        429,
        "AI_QUOTA_EXCEEDED",
        "Daily AI quota reached. You can still write or edit the reply manually.",
      );
    }
    if (outcome.skipReason === "disabled") {
      throw new AppError(
        503,
        "AI_DISABLED",
        "AI lead drafting is not configured on this server.",
      );
    }
    throw new AppError(
      502,
      "AI_GENERATION_FAILED",
      "AI could not generate a reply draft right now. Please try again.",
    );
  }

  const updated = await prisma.submission.findUniqueOrThrow({
    where: { id: existing.id },
    include: { widget: { select: { title: true } } },
  });

  return { submission: serializeSubmission(updated), outcome };
}

export async function saveSubmissionDraftEdits(params: {
  tenantId: string;
  submissionId: string;
  draftSubject: string;
  draftReply: string;
}) {
  const existing = await prisma.submission.findFirst({
    where: { id: params.submissionId, tenantId: params.tenantId },
  });

  if (!existing) {
    throw new AppError(404, "SUBMISSION_NOT_FOUND", "Submission not found");
  }

  const updated = await prisma.submission.update({
    where: { id: existing.id },
    data: {
      aiDraftSubject: params.draftSubject,
      aiDraftReply: params.draftReply,
    },
    include: { widget: { select: { title: true } } },
  });

  return serializeSubmission(updated);
}
