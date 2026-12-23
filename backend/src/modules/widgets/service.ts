import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import type { Device } from "@/lib/device";
import * as widgetRepository from "./repository";
import type { CreateWidgetInput, UpdateWidgetInput } from "./schema";

export interface WidgetInstallTelemetry {
  impressionCount: number;
  lastImpressionAt: string | null;
  isInstalled: boolean;
}

async function attachInstallTelemetry<T extends { id: string }>(
  tenantId: string,
  widgets: T[],
): Promise<Array<T & WidgetInstallTelemetry>> {
  if (widgets.length === 0) return [];
  const stats = await widgetRepository.getImpressionStatsByWidgetIds(
    tenantId,
    widgets.map((w) => w.id),
  );
  const byId = new Map(stats.map((row) => [row.widgetId, row]));

  return widgets.map((widget) => {
    const stat = byId.get(widget.id);
    const impressionCount = stat?._count._all ?? 0;
    const lastImpressionAt = stat?._max.createdAt ? stat._max.createdAt.toISOString() : null;
    return {
      ...widget,
      impressionCount,
      lastImpressionAt,
      isInstalled: impressionCount > 0,
    };
  });
}

export async function getWidgets(tenantId: string) {
  const widgets = await widgetRepository.listWidgets(tenantId);
  return attachInstallTelemetry(tenantId, widgets);
}

export async function getWidget(id: string, tenantId: string) {
  const widget = await widgetRepository.findWidgetById(id, tenantId);
  if (!widget) throw AppError.notFound("Widget not found");
  const [enriched] = await attachInstallTelemetry(tenantId, [widget]);
  return enriched!;
}

export function createWidget(tenantId: string, input: CreateWidgetInput) {
  return widgetRepository.createWidget(tenantId, input);
}

export async function updateWidget(id: string, tenantId: string, input: UpdateWidgetInput) {
  const { count } = await widgetRepository.updateWidget(id, tenantId, input);
  if (count === 0) throw AppError.notFound("Widget not found");
  return widgetRepository.findWidgetById(id, tenantId);
}

export async function deleteWidget(id: string, tenantId: string) {
  const { count } = await widgetRepository.deleteWidget(id, tenantId);
  if (count === 0) throw AppError.notFound("Widget not found");
}

// Fire-and-forget: an impression is a metrics side effect, not part of the
// contract the widget SDK is waiting on. A slow or failing insert must never
// delay or break the config response every page load depends on.
export function recordImpressionSafely(widgetId: string, tenantId: string, device: Device) {
  widgetRepository.createImpression(widgetId, tenantId, device).catch((err: unknown) => {
    logger.warn("Failed to record widget impression", { widgetId, error: (err as Error)?.message });
  });
}
