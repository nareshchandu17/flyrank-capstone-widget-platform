export type WidgetType = "SIGNUP" | "CTA" | "POPOVER";

export interface WidgetField {
  name: string;
  label: string;
  type: "text" | "email" | "phone" | "textarea";
  required: boolean;
}

export interface DisplayOptions {
  position?: "bottom-right" | "bottom-left" | "center" | "inline";
  delaySeconds?: number;
  theme?: "light" | "dark";
  primaryColor?: string;
  fontFamily?: "system" | "serif" | "rounded" | "mono";
  borderRadius?: number;
  shadow?: "none" | "soft" | "medium" | "strong";
  animation?: "none" | "fade" | "slide-up" | "bounce";
}

export interface WidgetDraft {
  type: WidgetType;
  title: string;
  description: string;
  buttonText: string;
  fields: WidgetField[];
  displayOptions: Required<DisplayOptions>;
}

export interface Widget {
  id: string;
  tenantId: string;
  type: WidgetType;
  title: string;
  description: string | null;
  fields: WidgetField[];
  buttonText: string;
  displayOptions: DisplayOptions;
  isActive: boolean;
  impressionCount?: number;
  lastImpressionAt?: string | null;
  isInstalled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Tenant {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export type SpamFilter = "clean" | "spam" | "all";
export type LeadIntentLevel = "HIGH" | "MEDIUM" | "LOW";
export type IntentFilter = "all" | LeadIntentLevel | "unscored";
export type DraftTone = "professional" | "friendly" | "concise";

export type SpamCategory =
  | "clean"
  | "gibberish"
  | "promotional"
  | "phishing"
  | "bot_abuse"
  | "abusive"
  | "manual";

export interface SubmissionSpamCounts {
  all: number;
  clean: number;
  spam: number;
}

export interface SubmissionIntentCounts {
  HIGH: number;
  MEDIUM: number;
  LOW: number;
  unscored: number;
}

export interface Submission {
  id: string;
  widgetId: string;
  widgetTitle: string;
  data: Record<string, string>;
  country: string | null;
  city: string | null;
  aiSpamScore?: number | null;
  aiFlaggedSpam?: boolean;
  aiSpamCategory?: SpamCategory | null;
  aiSpamReason?: string | null;
  aiSpamCheckedAt?: string | null;
  aiIntent?: LeadIntentLevel | null;
  aiIntentScore?: number | null;
  aiIntentReason?: string | null;
  aiDraftSubject?: string | null;
  aiDraftReply?: string | null;
  aiDraftTone?: DraftTone | null;
  aiIntentCheckedAt?: string | null;
  createdAt: string;
}

export interface WidgetPerformance {
  widgetId: string;
  title: string;
  submissions: number;
  impressions: number;
  conversionRate: number;
}

export interface DashboardStats {
  totalSubmissions: number;
  submissionsLast24h: number;
  totalWidgets: number;
  totalImpressions: number;
  conversionRate: number;
  submissionsPerWidget: WidgetPerformance[];
  timeSeries: { date: string; count: number }[];
}

export interface GeoBreakdownEntry {
  country: string;
  count: number;
}

export type DeviceType = "DESKTOP" | "TABLET" | "MOBILE";

export interface DeviceBreakdownEntry {
  device: DeviceType;
  count: number;
}
