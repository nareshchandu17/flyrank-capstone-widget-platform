# Design Doc — Embeddable Widget & Lead-Capture Platform

## Problem

Customers need to collect leads from web pages they don't want to build a backend for. They should be able to design a widget (signup form / CTA / popover), share a hosted link or paste a single `<script>` tag into any site, test it live without extra local setup, and manage triaged submissions in a dashboard — safely, even though visitor traffic comes from the open internet.

## Actors & request paths

1. **Widget owner** (authenticated tenant) — creates/manages widgets, uses AI helpers, reviews triaged leads, views dashboard.
2. **Customer website** (any origin) — loads `widget.v1.js`, fetches public widget config, renders the widget.
3. **Website visitor** (anonymous, any origin) — submits the form via embed or standalone hosted page (`/w/:widgetId`).

```text
Widget Owner (authenticated)
  └─► Widget Management API ─► Widget DB (tenant-isolated + Impression telemetry)
  └─► EmbedModal (HTML / Next.js / Hosted Link) · Live Sandbox (/sandbox/:id)

Customer Website (any origin) or Hosted Page (/w/:id)
  └─ <script src="/widget.v1.js?id=..." async>
      └─► GET /api/widgets/:id/config   (public · cached 60s · CORS * · records Impression)
          └─► render widget (SPA-safe via data-wp-widget-id & __wpUnmountWidget)

Website Visitor
  └─► POST /api/submissions   (public · CORS *)
        ├─► rate limit (trusted req.ip via TRUST_PROXY) — flood? → 429
        ├─► validation (Zod + 100KB limit) — bad payload? → 4xx, never 500
        ├─► honeypot ("website" filled) — bot? → silent 201 { id: null }, 0 DB/AI writes
        ├─► geo enrichment: provider A ─(fails)─► provider B ─(fails)─► store anyway
        ├─► store submission in Postgres (returns 201 Created immediately)
        ├─► email side effect (SMTP / Mailpit; failure logged, never blocks)
        └─► async AI triage pipeline (scheduleSubmissionTriage, fail-open):
              ├─► Stage 1: Deterministic spam heuristics (0ms, 0 tokens)
              │     └─► gibberish / phishing / promo? → flag spam, STOP
              ├─► Stage 2: Gemini semantic spam classifier (feature: spam_check)
              │     └─► score >= AI_SPAM_THRESHOLD? → flag spam, STOP
              └─► Stage 3: Gemini lead-intent + reply draft (feature: lead_intent)
                    └─► deterministic tier calibration (HIGH/MEDIUM/LOW) + plain-text draft
```

## AI Gateway & FinOps Guardrails (`backend/src/lib/ai.ts`)

All four AI features route through a single hardened gateway (`generateStructuredAi`):

- **Model & prompt hygiene:** Configurable `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `systemInstruction` separated from untrusted user input, no deprecated `temperature`/`topP`/`topK` parameters, untrusted submission fields truncated and fenced inside `<untrusted_submission_data>` tags.
- **Strict validation & timeout:** Raw JSON output parsed and validated with Zod schemas; hard `AbortController` timeout (`AI_TIMEOUT_MS`, default `12000ms`).
- **Concurrency-safe daily quota (`AI_DAILY_TENANT_LIMIT`):**
  1. Primary path: Upstash Redis atomic `INCR` + `EXPIRE` until next UTC midnight (`widget_platform:ai_daily:{tenantId}:{YYYY-MM-DD}`).
  2. Fallback path: PostgreSQL transaction with `pg_advisory_xact_lock(hashtext(...))` counting `status = 'success'` today plus recent `status = 'pending'` reservations (2-minute TTL) and inserting a `pending` row atomically before calling Gemini.
- **Metering & privacy:** Logs `tenantId`, `feature`, `model`, `promptTokens`, `outputTokens`, `latencyMs`, and `status` (`pending | success | failed | budget_exceeded`) to `ai_usage_logs`. Raw prompts and API keys are never logged.
- **Resilience:** Missing `GEMINI_API_KEY` fails open cleanly (`503 AI_DISABLED`); quota exhaustion returns `429 AI_QUOTA_EXCEEDED`; upstream/timeout/JSON/Zod failures return `502` on interactive endpoints or leave the submission intact (`aiFlaggedSpam: false`, `aiSpamCheckedAt: null`) on background triage.

## Data model

```text
Tenant
  id, name, email (unique), passwordHash, createdAt

Widget
  id, tenantId (FK, indexed), type (SIGNUP | CTA | POPOVER), title, description?,
  fields (json), buttonText, displayOptions (json), isActive, createdAt, updatedAt
  // Computed on read via Impression groupBy: impressionCount, lastImpressionAt, isInstalled

Impression
  id, widgetId (FK), tenantId (FK), device (DESKTOP | TABLET | MOBILE), createdAt

Submission
  id, widgetId (FK), tenantId (FK), data (json), ip, country?, city?, isSpam,
  // AI Feature 2 (Spam)
  aiSpamScore?, aiFlaggedSpam, aiSpamCategory?, aiSpamReason?, aiSpamCheckedAt?,
  // AI Feature 3 (Lead Intent & Reply Draft)
  aiIntent?, aiIntentScore?, aiIntentReason?, aiDraftSubject?, aiDraftReply?,
  aiDraftTone?, aiIntentCheckedAt?,
  createdAt
  indexes: (widgetId, createdAt), (tenantId, createdAt),
           (tenantId, aiFlaggedSpam, createdAt),
           (tenantId, aiFlaggedSpam, aiIntent, createdAt)

AiUsageLog (table: ai_usage_logs)
  id, tenantId, feature, model, promptTokens, outputTokens, latencyMs, status, createdAt
  index: (tenantId, createdAt)

AiInsightBrief (table: ai_insight_briefs)
  id, tenantId, widgetId?, rangeDays (7|30|90), snapshotJson, briefJson,
  model, submissionCount, impressionCount, createdAt
  indexes: (tenantId, rangeDays, createdAt), (tenantId, widgetId, rangeDays, createdAt)
```

Tenant isolation is enforced at the query layer (repository functions always filter by `tenantId` derived from the verified JWT — never trusted from client request bodies).

## Zero-PII Insights Brief (`POST /api/ai/insights`)

- Aggregates scalar SQL counts only (`impressions`, `cleanLeads`, `spamSubmissions`, spam categories, `HIGH`/`MEDIUM`/`LOW` intent counts, widget CVRs, countries, and period-over-period deltas).
- Never selects `Submission.data`, keeping raw lead PII out of LLM prompts.
- Short-circuits empty workspaces with a deterministic onboarding brief (`0` Gemini calls).
- Persists briefs in `ai_insight_briefs` so `GET /api/ai/insights/latest` loads instantly and reports `isStale` when new traffic arrives.

## Self-Serve Onboarding Architecture

- **`/w/:widgetId` (`HostedWidgetPage.tsx`):** Standalone public form outside the dashboard shell; fetches `/api/widgets/:id/config`, respects `displayOptions.theme`/`primaryColor`, submits to `POST /api/submissions` with honeypot and `429` countdown handling.
- **`/sandbox/:widgetId` (`SandboxPage.tsx`):** Split-screen mock customer site executing the real production `widget.v1.js` with `Dark Host`/`Light Host` toggle, **Reset Widget**, **1-Click Test Presets**, and a live **Triage Inspector** polling `/api/dashboard/submissions`.
- **`EmbedModal.tsx`:** Displays live `Impression`-backed installation status (`Waiting for first impression` vs `Live · N impressions`) plus copyable **HTML / Webflow / Framer**, **Next.js / React**, and **Hosted Link** tabs using dynamic `API_BASE` and `window.location.origin`.

## API contracts (summary)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/register`, `/login`, `/forgot-password`, `/reset-password` | none | Workspace auth & reset flows |
| PATCH/POST | `/api/auth/me`, `/api/auth/change-password` | JWT | Profile & password management |
| GET/POST | `/api/widgets` | JWT | Tenant-scoped list (with install telemetry) / create |
| GET/PATCH/DELETE | `/api/widgets/:id` | JWT | Tenant-scoped, `404` if not owned |
| GET | `/api/widgets/:id/embed` | JWT | Returns `<script>` snippet string |
| GET | `/widget.js`, `/widget.v1.js` | none | Stable redirect & immutable versioned bundle |
| GET | `/api/widgets/:id/config` | none | Public, CORS `*`, short cache, records `Impression` |
| POST | `/api/submissions` | none | Public, CORS `*`, hardened lead-capture path |
| GET | `/api/dashboard/stats`, `/geo-breakdown`, `/device-breakdown` | JWT | Tenant-scoped analytics |
| GET | `/api/dashboard/submissions` | JWT | Search, pagination, `spam`/`intent` filters + counts |
| PATCH/POST | `/api/dashboard/submissions/:id/spam`, `/recheck-spam` | JWT | Manual override (+ rescued-lead triage) & AI re-check |
| POST/PATCH | `/api/dashboard/submissions/:id/generate-draft`, `/draft` | JWT | Tone regeneration (`409` on spam) & editable draft save |
| POST | `/api/ai/generate-widget` | JWT | Prompt-to-Widget config generator |
| GET | `/api/ai/usage` | JWT | Daily UTC quota usage & enabled flag |
| POST/GET | `/api/ai/insights`, `/api/ai/insights/latest` | JWT | Zero-PII brief generation & cached read |

Zod schemas in `backend/src/modules/*/schema*.ts` are the source of truth for request/response contracts.
