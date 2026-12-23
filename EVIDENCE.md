# Evidence — Definition of Done

One proof per checkbox. Everything below was run against the live local system (Docker Postgres on `:5433` + Mailpit on `:1025`/`:8025`, backend on `:4000`, frontend on `:5173`, customer-site on `:5500`).

## Automated verification summary

### Backend Vitest + Supertest (`npm run test --workspace backend`)

All **11 test files / 77 tests** pass:

| Test File | Tests | Coverage |
| --- | ---: | --- |
| `tests/ai.test.ts` | 11 | Auth `401`, validation `400`, disabled `503`, UTC usage & tenant isolation, separated `systemInstruction` without `temperature`, invalid JSON / Zod `502`, timeout handling, daily quota `429`, **atomic concurrent DB-fallback quota reservation** |
| `tests/spam-classifier.test.ts` | 10 | Heuristic spam short-circuit (`0` AI calls), semantic spam classification, clean lead logging, `GET /api/dashboard/submissions` filtering + counts, fail-open on malformed JSON, honeypot ordering, manual override + re-check + tenant isolation |
| `tests/lead-intent.test.ts` | 10 | Chained clean spam → `HIGH` intent + draft reply (logs both features), strict heuristic & semantic spam gates, deterministic score calibration, fail-open malformed JSON, rescued-lead auto-triage on **Not Spam**, tone regeneration + `409` spam block + manual edit save + tenant isolation, `429` quota check |
| `tests/ai-insights.test.ts` | 7 | Zero-PII SQL snapshot aggregation, empty-state short-circuit (`0` AI calls), persisted `ai_insight_briefs` cache + `isStale`, widget-scoped briefs, tenant isolation, quota handling |
| `tests/submissions.test.ts` | 9 | CORS preflight, valid cross-origin submit, missing required field `400`, oversized `413`, unknown widget `404`, honeypot drop, email-failure resilience, per-IP rate limiting, **spoofed leading `X-Forwarded-For` ignored via `trust proxy`** |
| `tests/auth-reset.test.ts` | 8 | Forgot/reset password no-enumeration, token reuse prevention, profile updates, duplicate email rejection, password change validation |
| `tests/widgets.test.ts` | 6 | Auth `401`, `PATCH` CORS preflight regression, public `/:id/config` CORS isolation, validation `400`, CRUD, cross-tenant `404` isolation |
| `tests/submissions-search.test.ts` | 5 | Search across JSON `data`, widget title, enriched location, empty results, tenant isolation |
| `tests/delivery.test.ts` | 5 | Immutable versioned SDK bundle, unknown version `404`, `/widget.js` redirect, public config short cache, unknown widget config `404` |
| `tests/onboarding.test.ts` | 3 | Fresh widget returns `isInstalled: false, impressionCount: 0`; flips to `isInstalled: true` after impression; public `GET /api/widgets/:id/config` omits `tenantId`/private fields |
| `tests/enrichment.test.ts` | 3 | Geo provider fallback chain, all-providers-down graceful `null`, recovery after transient failure |

> **Latest run note:** In the combined parallel run alongside production builds, `10/11` suites (`74/77`) passed immediately and `tests/lead-intent.test.ts` hit 3 cold-start timeouts (`15000ms`); re-running `tests/lead-intent.test.ts` standalone immediately passed **10/10 in `8.73s`**.

### Production builds

- `npm run build:widget-sdk --workspace backend` — Exit `0` (`backend/public/widgets/widget.v1.js`)
- `npm run build --workspace backend` — Exit `0` (`tsc -p tsconfig.json`)
- `npm run build --workspace frontend` — Exit `0` (`tsc -b && vite build`, `2.90s`)

### Playwright E2E (`npm run test:e2e`)

All **3/3 browser specs** pass in Chromium (`50.6s`, zero `pageerror`s):

- `e2e/onboarding-sandbox.spec.ts` (`6.1s`) — Creates widget, verifies `EmbedModal` (`Waiting for first impression`, zero `localhost:5500`, all 3 tabs), submits lead on `/w/:widgetId` (`201 Created`), confirms `EmbedModal` flips to `Live · N impressions`, mounts real `widget.v1.js` inside `/sandbox/:widgetId`, submits spam, and verifies live Triage Inspector updates.
- `e2e/prompt-to-widget.spec.ts` (`2.5s`) — Validates short prompt, hydrates mocked dark-mode config into builder, saves via real `POST /api/widgets`, and handles `429` cleanly.
- `e2e/spam-classifier.spec.ts` (`8.6s`) — Classifies heuristic spam and clean leads across origins, tests manual override persistence, re-check UX, search composition, and tenant isolation.

## Feature checklist

### Widget management & delivery
- [x] **Authenticated CRUD & multi-tenant isolation.** Tenant B receives `404` on Tenant A's widgets (`widgets.test.ts`).
- [x] **Live installation telemetry.** `GET /api/widgets` and `GET /api/widgets/:id` return `impressionCount`, `lastImpressionAt`, and `isInstalled` scoped to `req.tenantId` (`onboarding.test.ts`).
- [x] **Public config & versioned SDK.** `GET /api/widgets/:id/config` omits `tenantId` and sets `Cache-Control: public, max-age=60`; `GET /widget.v1.js` serves immutable bundle; `GET /widget.js` redirects to `v1` (`delivery.test.ts`).
- [x] **SPA-safe SDK mounting.** `widget.v1.js` tags `.wp-widget-box` with `data-wp-widget-id`, clears pending delay timers, deduplicates re-mounts, and exposes `window.__wpUnmountWidget(widgetId?)`.
- [x] **Self-serve onboarding.** Built-in `/sandbox/:widgetId`, standalone hosted form `/w/:widgetId`, and `EmbedModal` verified in Chromium (`onboarding-sandbox.spec.ts`).

### Public submissions, abuse protection & enrichment
- [x] **Cross-origin + preflight & strict validation.** `OPTIONS /api/submissions` → `204`, missing required field → `400`, oversized >100KB → `413`, unknown widget → `404` (`submissions.test.ts`).
- [x] **Rate limiting hardened against IP spoofing.** Uses trusted `req.ip` with configurable `TRUST_PROXY` (default `1`) instead of raw `X-Forwarded-For` (`submissions.test.ts`).
- [x] **Honeypot & side-effect resilience.** Filled `website` field silently returns `201 { id: null }` with `0` DB rows and `0` AI calls; geo fallback and SMTP failures never block submission persistence.

### AI suite (Features 1–4)
- [x] **Feature 1 — Prompt-to-Widget.** Zod-validated config matches `createWidgetSchema` directly; separated `systemInstruction`, no `temperature`, `12s` timeout, UTC quota window (`ai.test.ts`).
- [x] **Feature 2 — Semantic Spam Classifier.** `0ms` heuristic pre-filter + Gemini semantic check, fail-open on timeout/invalid JSON/quota, human override (`PATCH /spam`), on-demand re-check (`POST /recheck-spam`) (`spam-classifier.test.ts`).
- [x] **Feature 3 — Lead-Intent Scoring & Auto-Draft Reply.** Strictly gated behind spam check, deterministic tier calibration, rescued-lead auto-triage, editable subject/reply drafts with tone regeneration (`lead-intent.test.ts`).
- [x] **Feature 4 — Zero-PII Dashboard Insights Brief.** Aggregates scalar SQL metrics only (never reads `Submission.data`), caches briefs in `ai_insight_briefs` with `isStale` detection (`ai-insights.test.ts`).
- [x] **Concurrency-safe daily quota.** Atomic Upstash Redis `INCR`+`EXPIRE` primary path with atomic PostgreSQL `pg_advisory_xact_lock` + `pending` reservation fallback (`ai.test.ts`).

### Deployment readiness & documentation
- [x] **Port parity & production env template.** `backend/.env.example` matches Compose Postgres (`localhost:5433`); `backend/.env.production.example` documents managed Postgres, authenticated TLS SMTP, strong `JWT_SECRET`, HTTPS origins, Upstash Redis, and Gemini config.
- [x] **SMTP auth/TLS support.** `backend/src/modules/notifications/mailer.ts` supports `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASS` while keeping local Mailpit working out of the box (`auth-reset.test.ts` 8/8).
