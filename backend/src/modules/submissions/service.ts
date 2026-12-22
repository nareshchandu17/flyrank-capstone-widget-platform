import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { enrichIp } from "@/modules/enrichment/enrich";
import { notifySubmissionSafely } from "@/modules/notifications/service";
import { scheduleSubmissionTriage } from "@/modules/ai/submissionPipeline";
import { findActiveWidgetWithTenantById } from "@/modules/widgets/repository";
import type { WidgetField } from "@/modules/widgets/schema";
import * as submissionRepository from "./repository";
import type { CreateSubmissionInput } from "./schema";

export type SubmitResult = { spam: true } | { spam: false; id: string; createdAt: Date };

function validateAgainstWidgetFields(fields: WidgetField[], data: Record<string, string>) {
  const allowedNames = new Set(fields.map((f) => f.name));
  const unknown = Object.keys(data).filter((key) => !allowedNames.has(key));
  if (unknown.length > 0) {
    throw AppError.badRequest("Submission contains unknown fields", { unknown });
  }

  const missing = fields
    .filter((field) => field.required)
    .filter((field) => !data[field.name] || data[field.name]!.trim().length === 0)
    .map((field) => field.name);
  if (missing.length > 0) {
    throw AppError.badRequest("Missing required fields", { missing });
  }
}

export async function submitToWidget(input: CreateSubmissionInput, ip: string): Promise<SubmitResult> {
  const widget = await findActiveWidgetWithTenantById(input.widgetId);
  if (!widget) {
    throw AppError.notFound("Widget not found or inactive");
  }

  // Honeypot: a hidden field real visitors never see or fill (styled off-screen
  // by the widget SDK). A bot that blindly fills every input trips it. We
  // report success without touching the DB so the bot has no signal to adapt to.
  if (input.website.trim().length > 0) {
    logger.warn("Dropped honeypot-triggered submission", { widgetId: widget.id, ip });
    return { spam: true };
  }

  validateAgainstWidgetFields(widget.fields as unknown as WidgetField[], input.data);

  // Enrichment degrades gracefully (see enrichIp) — it never throws, so a
  // dead geo provider can never turn into a failed submission.
  const geo = await enrichIp(ip);

  const submission = await submissionRepository.createSubmission({
    widgetId: widget.id,
    tenantId: widget.tenantId,
    data: input.data,
    ip,
    country: geo.country,
    city: geo.city,
  });

  // Unified non-blocking post-submission triage pipeline:
  // 1. Two-stage spam check (heuristics -> Gemini Flash-Lite)
  // 2. Strict spam gate (never scores or drafts replies for spam)
  // 3. Lead-intent scoring + personalized reply auto-drafting
  scheduleSubmissionTriage({
    submissionId: submission.id,
    tenantId: widget.tenantId,
    tenantName: widget.tenant.name,
    widgetTitle: widget.title,
    widgetType: widget.type,
    data: input.data,
  });

  // Safe side effect: notifySubmissionSafely swallows its own errors, so a
  // dead SMTP server can never turn this already-stored submission into a
  // failed response.
  await notifySubmissionSafely(widget.tenant.email, widget.title, submission.id);

  return { spam: false, id: submission.id, createdAt: submission.createdAt };
}
