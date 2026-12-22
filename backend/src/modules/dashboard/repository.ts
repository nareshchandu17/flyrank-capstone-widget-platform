import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { IntentFilter, SpamFilter } from "./schema";

export function countTotalSubmissions(tenantId: string, widgetId?: string) {
  return prisma.submission.count({ where: { tenantId, ...(widgetId ? { widgetId } : {}) } });
}

export function countSubmissionsSince(tenantId: string, since: Date, widgetId?: string) {
  return prisma.submission.count({ where: { tenantId, createdAt: { gte: since }, ...(widgetId ? { widgetId } : {}) } });
}

export function countWidgets(tenantId: string) {
  return prisma.widget.count({ where: { tenantId } });
}

export function countTotalImpressions(tenantId: string, widgetId?: string) {
  return prisma.impression.count({ where: { tenantId, ...(widgetId ? { widgetId } : {}) } });
}

export async function widgetPerformance(tenantId: string) {
  const [submissionGroups, impressionGroups, widgets] = await Promise.all([
    prisma.submission.groupBy({ by: ["widgetId"], where: { tenantId }, _count: { _all: true } }),
    prisma.impression.groupBy({ by: ["widgetId"], where: { tenantId }, _count: { _all: true } }),
    prisma.widget.findMany({ where: { tenantId }, select: { id: true, title: true } }),
  ]);

  const submissionsById = new Map(submissionGroups.map((g) => [g.widgetId, g._count._all]));
  const impressionsById = new Map(impressionGroups.map((g) => [g.widgetId, g._count._all]));

  return widgets
    .map((w) => {
      const submissions = submissionsById.get(w.id) ?? 0;
      const impressions = impressionsById.get(w.id) ?? 0;
      return {
        widgetId: w.id,
        title: w.title,
        submissions,
        impressions,
        conversionRate: impressions > 0 ? submissions / impressions : 0,
      };
    })
    .filter((w) => w.submissions > 0 || w.impressions > 0)
    .sort((a, b) => b.submissions - a.submissions);
}

export async function deviceBreakdown(tenantId: string, widgetId?: string) {
  const grouped = await prisma.impression.groupBy({
    by: ["device"],
    where: { tenantId, ...(widgetId ? { widgetId } : {}) },
    _count: { _all: true },
  });
  return grouped
    .map((g) => ({ device: g.device, count: g._count._all }))
    .sort((a, b) => b.count - a.count);
}

export function submissionsSince(tenantId: string, since: Date, widgetId?: string) {
  return prisma.submission.findMany({
    where: { tenantId, createdAt: { gte: since }, ...(widgetId ? { widgetId } : {}) },
    select: { createdAt: true },
  });
}

export async function geoBreakdown(tenantId: string) {
  const grouped = await prisma.submission.groupBy({
    by: ["country"],
    where: { tenantId, country: { not: null } },
    _count: { _all: true },
  });
  return grouped
    .map((g) => ({ country: g.country as string, count: g._count._all }))
    .sort((a, b) => b.count - a.count);
}

export async function getSubmissionSpamCounts(tenantId: string, widgetId?: string) {
  const baseWhere = {
    tenantId,
    ...(widgetId ? { widgetId } : {}),
  };

  const [cleanCount, spamCount] = await Promise.all([
    prisma.submission.count({ where: { ...baseWhere, aiFlaggedSpam: false } }),
    prisma.submission.count({ where: { ...baseWhere, aiFlaggedSpam: true } }),
  ]);

  return {
    all: cleanCount + spamCount,
    clean: cleanCount,
    spam: spamCount,
  };
}

export async function getSubmissionIntentCounts(tenantId: string, widgetId?: string) {
  const baseWhere = {
    tenantId,
    aiFlaggedSpam: false,
    ...(widgetId ? { widgetId } : {}),
  };

  const [high, medium, low, unscored] = await Promise.all([
    prisma.submission.count({ where: { ...baseWhere, aiIntent: "HIGH" } }),
    prisma.submission.count({ where: { ...baseWhere, aiIntent: "MEDIUM" } }),
    prisma.submission.count({ where: { ...baseWhere, aiIntent: "LOW" } }),
    prisma.submission.count({ where: { ...baseWhere, aiIntent: null } }),
  ]);

  return {
    HIGH: high,
    MEDIUM: medium,
    LOW: low,
    unscored,
  };
}

interface ListSubmissionsParams {
  tenantId: string;
  widgetId?: string;
  q?: string;
  spam: SpamFilter;
  intent: IntentFilter;
  page: number;
  pageSize: number;
}

interface RawSubmissionRow {
  id: string;
  widgetId: string;
  widgetTitle: string;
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
}

export async function listSubmissions({
  tenantId,
  widgetId,
  q,
  spam,
  intent,
  page,
  pageSize,
}: ListSubmissionsParams) {
  if (!q) {
    const where: Prisma.SubmissionWhereInput = {
      tenantId,
      ...(widgetId ? { widgetId } : {}),
      ...(spam === "clean" ? { aiFlaggedSpam: false } : {}),
      ...(spam === "spam" ? { aiFlaggedSpam: true } : {}),
      ...(intent === "HIGH" || intent === "MEDIUM" || intent === "LOW"
        ? { aiIntent: intent }
        : {}),
      ...(intent === "unscored" ? { aiIntent: null } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.submission.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { widget: { select: { title: true } } },
      }),
      prisma.submission.count({ where }),
    ]);
    return { items, total };
  }

  const pattern = `%${q}%`;
  const widgetFilter = widgetId ? Prisma.sql`AND s."widgetId" = ${widgetId}` : Prisma.empty;
  const spamFilter =
    spam === "clean"
      ? Prisma.sql`AND s."aiFlaggedSpam" = false`
      : spam === "spam"
        ? Prisma.sql`AND s."aiFlaggedSpam" = true`
        : Prisma.empty;
  const intentFilter =
    intent === "HIGH" || intent === "MEDIUM" || intent === "LOW"
      ? Prisma.sql`AND s."aiIntent" = ${intent}`
      : intent === "unscored"
        ? Prisma.sql`AND s."aiIntent" IS NULL`
        : Prisma.empty;

  const matchClause = Prisma.sql`(
    s.data::text ILIKE ${pattern}
    OR w.title ILIKE ${pattern}
    OR s.country ILIKE ${pattern}
    OR s.city ILIKE ${pattern}
  )`;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawSubmissionRow[]>`
      SELECT
        s.id, s."widgetId", w.title AS "widgetTitle", s.data, s.country, s.city,
        s."aiSpamScore", s."aiFlaggedSpam", s."aiSpamCategory", s."aiSpamReason", s."aiSpamCheckedAt",
        s."aiIntent", s."aiIntentScore", s."aiIntentReason", s."aiDraftSubject", s."aiDraftReply", s."aiDraftTone", s."aiIntentCheckedAt",
        s."createdAt"
      FROM "Submission" s
      JOIN "Widget" w ON w.id = s."widgetId"
      WHERE s."tenantId" = ${tenantId} ${widgetFilter} ${spamFilter} ${intentFilter} AND ${matchClause}
      ORDER BY s."createdAt" DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    `,
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count
      FROM "Submission" s
      JOIN "Widget" w ON w.id = s."widgetId"
      WHERE s."tenantId" = ${tenantId} ${widgetFilter} ${spamFilter} ${intentFilter} AND ${matchClause}
    `,
  ]);

  const items = rows.map((r) => ({
    id: r.id,
    widgetId: r.widgetId,
    data: r.data,
    country: r.country,
    city: r.city,
    aiSpamScore: r.aiSpamScore,
    aiFlaggedSpam: r.aiFlaggedSpam,
    aiSpamCategory: r.aiSpamCategory,
    aiSpamReason: r.aiSpamReason,
    aiSpamCheckedAt: r.aiSpamCheckedAt,
    aiIntent: r.aiIntent,
    aiIntentScore: r.aiIntentScore,
    aiIntentReason: r.aiIntentReason,
    aiDraftSubject: r.aiDraftSubject,
    aiDraftReply: r.aiDraftReply,
    aiDraftTone: r.aiDraftTone,
    aiIntentCheckedAt: r.aiIntentCheckedAt,
    createdAt: r.createdAt,
    widget: { title: r.widgetTitle },
  }));
  return { items, total: Number(countRows[0]?.count ?? 0) };
}
