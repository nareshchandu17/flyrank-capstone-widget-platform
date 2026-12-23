# Widget Platform

An embeddable lead-capture platform for teams that need configurable signup, call-to-action, and popover widgets on websites they do not control. Workspace owners configure widgets in a dashboard, publish them with a single script tag, and manage incoming leads through a tenant-scoped inbox.

Built as a FlyRank Backend Track capstone. The repository includes the API, dashboard, browser SDK, a separate-origin customer-site sandbox, automated tests, and engineering notes.

> **Status:** This repository documents a capstone implementation and its local development workflow. It does not imply that a production deployment is already provisioned or security-certified. See [Operational notes](#operational-and-security-notes) before handling real user data.

## Contents

- [Product scope](#product-scope)
- [Capabilities](#capabilities)
- [Architecture](#architecture)
- [Core request flows](#core-request-flows)
- [Technology](#technology)
- [Repository map](#repository-map)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Development commands](#development-commands)
- [Testing and verification](#testing-and-verification)
- [API surface](#api-surface)
- [Embedding a widget](#embedding-a-widget)
- [AI workflows](#ai-workflows)
- [Operational and security notes](#operational-and-security-notes)
- [Known boundaries](#known-boundaries)
- [Engineering documentation](#engineering-documentation)
- [License](#license)

## Product scope

A team running a campaign or product website often needs a lead form without creating a bespoke backend and dashboard for every form. Widget Platform provides a reusable flow:

1. A workspace owner creates and configures a widget.
2. The platform generates a script snippet for that widget.
3. The customer website loads the browser SDK from the platform.
4. A visitor submits the widget form.
5. The API validates and stores the lead.
6. The workspace owner reviews submissions and performance in the dashboard.

The public visitor path is intentionally separate from authenticated workspace-management operations.

## Capabilities

### Widget lifecycle and delivery

- Tenant registration, login, profile updates, password changes, and password-reset flows.
- Tenant-scoped widget create, read, update, and delete operations.
- Signup, CTA, and popover widget types.
- Configurable form fields and display settings: position, delay, theme, primary color, font family, border radius, shadow, and animation.
- Per-widget embed snippet generation.
- Versioned browser SDK bundle with a stable widget.js entry point.
- Public widget configuration endpoint with short-lived cache headers.

### Lead capture and dashboard

- Public cross-origin submission endpoint with schema validation and request-size limits.
- Honeypot handling and rate limiting.
- IP geolocation enrichment with provider fallback.
- Submission persistence linked to both widget and tenant.
- Email notifications as a side effect, so notification failure does not invalidate an already stored submission.
- Dashboard inbox with search, pagination, spam filters, and intent filters.
- Manual spam overrides and editable lead-reply drafts.
- Analytics for submissions, impressions, conversion, geography, and device distribution.

### Optional AI-assisted operations

When Gemini is configured, the platform also supports:

- Prompt-to-widget generation, returning a schema-validated widget draft.
- Semantic spam classification with a score, category, and explanation.
- Lead-intent classification (HIGH / MEDIUM / LOW) and editable reply drafts.
- AI-generated analytics briefs with findings and prioritized recommendations.
- Daily AI usage visibility and configured tenant limits.

AI is an assistive workflow. Generated configuration is validated, and reply drafts remain editable by the workspace owner.

## Architecture

The application is a TypeScript monorepo. The Express API serves both the REST surface and the browser SDK bundle; the dashboard is a separate React/Vite application. PostgreSQL is the system of record.

```mermaid
flowchart LR
  Owner[Workspace owner] -->|JWT| Dashboard[React dashboard]
  Dashboard -->|Authenticated REST| API[Express API]
  API --> DB[(PostgreSQL / Prisma)]
  Visitor[Website visitor] --> Site[Customer website]
  Site -->|Embed script| SDK[Versioned widget SDK]
  SDK -->|Public config and submission| API
  API --> Geo[IP geolocation providers]
  API --> SMTP[SMTP / Mailpit]
  API --> Gemini[Gemini API - optional]
  API --> Redis[Upstash Redis - optional]
```

### Trust boundaries

| Surface | Authentication | Intended caller |
|---|---|---|
| Dashboard and workspace routes | Bearer JWT | Workspace owner |
| Widget CRUD and embed-snippet routes | Bearer JWT | Owning tenant |
| Public widget configuration | None | Browser SDK |
| Widget JavaScript bundle | None | Customer website |
| Lead submission | None | Website visitor |
| AI management routes | Bearer JWT | Workspace owner |

Authenticated tenant identity is derived from the request's verified JWT context. Tenant-scoped service and repository operations must not trust a tenant ID supplied by the browser.

## Core request flows

### Publish and render

1. The owner creates a widget in the dashboard.
2. The API persists it under the authenticated tenant.
3. The dashboard retrieves the generated embed snippet.
4. The owner installs the script on a customer page.
5. The browser loads the versioned SDK, requests public widget configuration, and renders the widget.

### Accept and process a lead

1. The SDK submits visitor data to the public submissions endpoint.
2. The API validates the payload and applies abuse controls.
3. The target widget is resolved and the submission is enriched where possible.
4. The lead is persisted in PostgreSQL.
5. Email notification and AI triage run as downstream side effects.
6. The dashboard reads the tenant-scoped lead and analytics endpoints.

The AI triage pipeline performs heuristic checks before semantic spam classification. Spam-flagged leads are short-circuited before lead-intent drafting. Eligible leads can receive an intent score and a suggested reply for human review.

## Technology

| Layer | Stack |
|---|---|
| Backend | Node.js, TypeScript, Express 4 |
| Validation | Zod |
| Persistence | PostgreSQL 16, Prisma ORM |
| Authentication | JWT, bcryptjs |
| Frontend | React 19, TypeScript, Vite 8 |
| UI | Tailwind CSS 4, Framer Motion, Lucide |
| Browser SDK | Vanilla JavaScript, bundled with esbuild |
| AI | Google GenAI SDK (Gemini, optional) |
| Rate limiting | express-rate-limit; optional Upstash Redis |
| Email | Nodemailer; Mailpit for local development |
| Tests | Vitest, Supertest, Testing Library, Playwright |
| Local services | Docker Compose |

The package manifests and lockfile are the source of truth for exact dependency versions.

## Repository map

    .
    ├── backend/
    │   ├── prisma/              # Prisma schema, migrations, seed
    │   ├── public/widgets/       # Generated SDK output location
    │   ├── src/
    │   │   ├── lib/              # Env, Prisma, AI gateway, logging
    │   │   ├── middleware/       # Auth, CORS, rate limits, errors
    │   │   ├── modules/
    │   │   │   ├── auth/         # Registration and password flows
    │   │   │   ├── widgets/      # Widget CRUD and embed snippets
    │   │   │   ├── delivery/     # Public SDK delivery
    │   │   │   ├── submissions/  # Public lead-capture pipeline
    │   │   │   ├── dashboard/    # Inbox and analytics
    │   │   │   ├── enrichment/   # IP geolocation providers
    │   │   │   ├── notifications/# Email delivery
    │   │   │   └── ai/           # Prompting, spam, intent, insights
    │   │   └── widget-sdk/       # Browser SDK source and build
    │   └── tests/                # Backend tests
    ├── frontend/
    │   └── src/
    │       ├── components/       # Builder, dashboard, charts, UI
    │       ├── context/          # Auth, theme, language
    │       ├── lib/              # API client, templates, i18n
    │       └── pages/            # Dashboard screens
    ├── customer-site/            # Separate-origin embed sandbox
    ├── e2e/                      # Playwright browser scenarios
    ├── docker-compose.yml
    ├── capstone.yaml
    ├── DESIGN.md
    ├── EVIDENCE.md
    └── BUILDLOG.md

## Local setup

### Prerequisites

- Node.js 20 or newer recommended.
- npm.
- Docker Engine/Desktop with Docker Compose.
- Chromium for Playwright end-to-end tests.

### 1. Install dependencies

Run from the repository root:

    npm install

### 2. Start PostgreSQL and Mailpit

    docker compose up -d

Local services:

| Service | Host address | Purpose |
|---|---|---|
| PostgreSQL | localhost:5433 | Application database |
| Mailpit SMTP | localhost:1025 | Captures development email |
| Mailpit UI | http://localhost:8025 | Inspect captured email |

**Port detail:** Compose maps host port 5433 to PostgreSQL's container port 5432. When connecting from your host machine, the backend DATABASE_URL must use localhost:5433.

### 3. Create environment files

    cp backend/.env.example backend/.env
    cp frontend/.env.example frontend/.env

Set at least the following in backend/.env:

    NODE_ENV=development
    PORT=4000
    DATABASE_URL=postgresql://widget_platform:widget_platform@localhost:5433/widget_platform
    JWT_SECRET=replace-with-a-long-random-secret
    JWT_EXPIRES_IN=7d
    FRONTEND_URL=http://localhost:5173
    PUBLIC_API_URL=http://localhost:4000
    SMTP_HOST=localhost
    SMTP_PORT=1025
    SMTP_FROM=no-reply@widget-platform.local

Set frontend/.env:

    VITE_API_BASE_URL=http://localhost:4000

The backend example file contains the remaining rate-limit, geolocation, Redis, and AI settings. The values above are for local development only. Never commit real credentials.

### 4. Apply migrations

For a fresh local database:

    npm run prisma:migrate --workspace backend

For an already provisioned database in a deployment workflow:

    npm run prisma:migrate:deploy --workspace backend

### 5. Optional seed data

    npm run seed --workspace backend

Only seed a development database where sample records are appropriate.

## Environment variables

Backend configuration is validated at startup in backend/src/lib/env.ts.

| Variable | Required | Description |
|---|---:|---|
| NODE_ENV | No | Runtime mode; defaults to development |
| PORT | No | API port; defaults to 4000 |
| DATABASE_URL | Yes | PostgreSQL connection string |
| JWT_SECRET | Yes | JWT signing secret; at least 16 characters |
| JWT_EXPIRES_IN | No | Token lifetime; defaults to 7d |
| FRONTEND_URL | No | Dashboard origin for authenticated CORS |
| PUBLIC_API_URL | No | Public API base used in embed snippets |
| PUBLIC_APP_URL | No | Public app origin for `/w/:id` hosted links and `/sandbox/:id` (defaults to `FRONTEND_URL`) |
| TRUST_PROXY | No | Number of trusted reverse-proxy hops for `req.ip` (defaults to `1`) |
| RATE_LIMIT_WINDOW_MS | No | Submission rate-limit window |
| RATE_LIMIT_MAX_PER_IP | No | Per-IP submission threshold |
| RATE_LIMIT_MAX_PER_WIDGET | No | Per-widget submission threshold |
| GEO_PROVIDER_TIMEOUT_MS | No | Geolocation provider timeout |
| SMTP_HOST / SMTP_PORT | No | SMTP connection (local default: Mailpit `localhost:1025`) |
| SMTP_SECURE / SMTP_USER / SMTP_PASS | No | Optional TLS and authentication for production SMTP providers |
| SMTP_FROM | No | Notification sender address |
| GEMINI_API_KEY | No | Enables Gemini-backed workflows |
| GEMINI_MODEL | No | Gemini model identifier (default: `gemini-3.5-flash-lite`) |
| AI_DAILY_TENANT_LIMIT | No | Configured daily tenant AI limit (default: `50`) |
| AI_TIMEOUT_MS | No | AI request timeout (default: `12000`) |
| AI_SPAM_THRESHOLD | No | Spam classification threshold (default: `0.7`) |
| UPSTASH_REDIS_REST_URL | No | Optional Upstash Redis endpoint |
| UPSTASH_REDIS_REST_TOKEN | No | Optional Upstash Redis credential |

See `backend/.env.production.example` for a production deployment template. AI is optional. Without a Gemini key, AI endpoints report that the feature is not configured; manual widget creation and non-AI workflows remain available. Keep Gemini and Redis credentials on the server—never expose them through Vite client variables.

## Development commands

Run all local processes:

    npm run dev

This starts:

| Process | URL |
|---|---|
| Backend API | http://localhost:4000 |
| Dashboard | http://localhost:5173 |
| Customer sandbox | http://localhost:5500 |

Health check:

    curl http://localhost:4000/health

Run processes independently:

    npm run dev:backend
    npm run dev:frontend
    npm run dev:customer-site

Build backend and frontend:

    npm run build

The backend build also builds the widget SDK through its package lifecycle script. Generated SDK output should not be edited by hand.

## Testing and verification

Run automated workspace tests:

    npm test

Run backend lint:

    npm run lint --workspace backend

Run frontend lint:

    npm run lint --workspace frontend

Run backend TypeScript checks:

    npm run typecheck --workspace backend

Run the production build:

    npm run build

Install Chromium and run browser tests:

    npx playwright install chromium
    npm run test:e2e

- The Playwright configuration starts the API, dashboard, and customer-site processes when they are not already running. Configure the local database and environment before running E2E tests. The browser scenarios cover prompt-to-widget UI behavior, a cross-origin widget submission / spam-triage journey, and the self-serve onboarding flow (`EmbedModal`, `/w/:widgetId`, and `/sandbox/:widgetId`).

See [EVIDENCE.md](./EVIDENCE.md) for the project's recorded verification evidence. It records what was run during development; a new environment should rerun the relevant commands rather than assume those results will reproduce automatically.

## API surface

All paths are relative to the backend origin (default http://localhost:4000). Authenticated routes require an Authorization: Bearer <token> header.

### Authentication

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /api/auth/register | Public | Create a workspace |
| POST | /api/auth/login | Public | Authenticate a workspace |
| POST | /api/auth/forgot-password | Public | Request a reset link |
| POST | /api/auth/reset-password | Public | Complete password reset |
| PATCH | /api/auth/me | JWT | Update workspace profile |
| POST | /api/auth/change-password | JWT | Change password |

### Widgets and delivery

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | /api/widgets | JWT | List current tenant's widgets |
| POST | /api/widgets | JWT | Create a widget |
| GET | /api/widgets/:id | JWT | Read an owned widget |
| PATCH | /api/widgets/:id | JWT | Update an owned widget |
| DELETE | /api/widgets/:id | JWT | Delete an owned widget |
| GET | /api/widgets/:id/embed | JWT | Generate embed snippet |
| GET | /api/widgets/:id/config | Public | Fetch active widget configuration |
| GET | /widget.js | Public | Stable SDK entry point |
| GET | /widget.v1.js | Public | Versioned SDK bundle |

### Submissions and dashboard

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /api/submissions | Public | Accept a widget submission |
| GET | /api/dashboard/stats | JWT | Dashboard metrics |
| GET | /api/dashboard/geo-breakdown | JWT | Submission geography |
| GET | /api/dashboard/device-breakdown | JWT | Device distribution |
| GET | /api/dashboard/submissions | JWT | Search and filter leads |
| PATCH | /api/dashboard/submissions/:id/spam | JWT | Override spam status |
| POST | /api/dashboard/submissions/:id/recheck-spam | JWT | Re-run spam classification |
| POST | /api/dashboard/submissions/:id/generate-draft | JWT | Generate intent and reply draft |
| PATCH | /api/dashboard/submissions/:id/draft | JWT | Save edited reply draft |

### AI

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /api/ai/generate-widget | JWT | Generate widget config from a prompt |
| GET | /api/ai/usage | JWT | Read daily AI usage |
| POST | /api/ai/insights | JWT | Generate analytics insights |
| GET | /api/ai/insights/latest | JWT | Read latest cached insights |

The route-adjacent Zod schemas are the source of truth for request and response validation. Consult them before building integrations or relying on optional fields.

## Embedding a widget

After creating a widget, copy the snippet generated by the dashboard. It follows this general shape:

    <script src="https://YOUR_API_HOST/widget.js?id=YOUR_WIDGET_ID" async></script>

Use the exact API host and widget ID returned by your deployment and dashboard. The SDK loads the versioned browser bundle, fetches public configuration, and renders the widget on the host page.

### Verify the cross-origin flow locally

1. Start the backend, dashboard, and customer-site processes.
2. Create a widget in the dashboard.
3. Open http://localhost:5500.
4. Enter the widget ID in the sandbox and load it.
5. Submit a test lead.
6. Confirm that the submission appears in the dashboard inbox.

The sandbox intentionally runs on a different origin from the API. This exercises browser CORS and rendering behavior that direct API calls alone cannot verify.

## AI workflows

The shared AI gateway lives in backend/src/lib/ai.ts. It centralizes Gemini requests, applies a timeout, requests structured JSON, validates model output with Zod, records usage metadata, and avoids logging raw prompts or API keys.

| Workflow | Input | Result |
|---|---|---|
| Prompt-to-widget | Natural-language widget brief | Validated widget draft |
| Spam classification | Submission fields and widget context | Spam score, category, reason |
| Lead intent | Lead details and widget context | Intent tier, score, suggested reply |
| Insights | Aggregated workspace/widget metrics | Summary, findings, recommendations |

The spam workflow combines deterministic heuristics with semantic classification. Spam-flagged submissions are short-circuited before lead-intent drafting. Owners can override a classification and request a re-check.

Review AI-generated content before using it to contact a lead or make a business decision. Provider availability, latency, quota behavior, and output quality depend on external configuration.

## Operational and security notes

Before handling real users or production data:

- Serve the dashboard, API, and embedded SDK over HTTPS.
- Use a strong, unique JWT secret and rotate it through a controlled deployment process.
- Use managed PostgreSQL, encrypted backups, and a tested restore procedure.
- Replace Mailpit with a real SMTP provider and verify the sender domain.
- Set FRONTEND_URL and PUBLIC_API_URL to the exact deployed origins.
- Configure trusted reverse-proxy hops deliberately; do not blindly trust client-supplied forwarding headers.
- Apply suitable rate limits at both the application and edge layers.
- Keep Gemini and Redis credentials server-side.
- Define data retention, consent, privacy notices, and applicable data-protection requirements before collecting personal information.
- Monitor API errors, database health, SMTP delivery, provider failures, and AI usage.
- Re-run migrations, tests, type checks, builds, and browser-level embed verification as part of each release.

This README is an engineering guide to the current repository. It is not a security audit or a claim that a production deployment has already been hardened.

## Known boundaries

- The repository includes a local customer-site sandbox; it does not provision customer hosting or a CDN.
- The versioned SDK is served by this API; a globally distributed asset pipeline is not included.
- Mailpit is a local email sink. Production email delivery requires a real SMTP provider.
- AI features require Gemini credentials and may be unavailable because of configuration, provider errors, timeouts, or usage limits.
- Submission AI triage is scheduled in the application process. There is no durable external job queue for those jobs in this repository; a process restart can interrupt in-flight background work.
- Redis is optional in local configuration. When Redis is unavailable, daily AI quota falls back to a PostgreSQL transaction using `pg_advisory_xact_lock` and a `pending` reservation row so concurrent requests cannot race past the daily cap.
- Geolocation depends on external providers and may return no location when those providers are unavailable.
- The capstone manifest and local scripts support evaluation and development workflows; they are not a complete infrastructure-as-code deployment specification.

These boundaries distinguish implemented application behavior from production infrastructure that a hosted SaaS deployment would still need.

## Engineering documentation

- [DESIGN.md](./DESIGN.md) — domain model, request paths, API design, and failure-handling decisions.
- [EVIDENCE.md](./EVIDENCE.md) — recorded definition-of-done evidence and verification results.
- [BUILDLOG.md](./BUILDLOG.md) — development phases, debugging notes, and AI-use disclosure.
- [capstone.yaml](./capstone.yaml) — capstone runner configuration and endpoint manifest.

## License

Released under the [MIT License](./LICENSE).
