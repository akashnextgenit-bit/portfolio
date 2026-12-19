# Phase 1 — Repository & Architecture Audit

Audit date: 19 December 2026  
Repository: `AkashNextGenIT/` from `AkashNextGenIT-updatedd.zip`

## Executive summary

The repository is an existing static business website with a separate Express/MongoDB API. It is **not** currently a React/Vite business operating system. The safest approach is to preserve the public website and extend the existing backend with authenticated CRM modules, then add a separate protected application interface without replacing the current site.

## 1. Existing architecture

| Area | Observed implementation |
|---|---|
| Public frontend | Static HTML, CSS and browser JavaScript (`index.html`, `css/`, `js/`) |
| Frontend build | Custom Node script `build.mjs`; no root `package.json` or Vite setup found |
| Backend | Node.js ES modules, Express 4 |
| Database | Mongoose 8 / MongoDB; connection configured in `backend/config/db.js` |
| Authentication | Admin login and role middleware; JWT access/refresh tokens; bcryptjs |
| Authorization | Admin routes require authenticated `admin` or `editor` role |
| Deployment | Vercel static frontend; Render backend (`backend/render.yaml`) |
| Existing backend tests | Node test runner and Supertest (`backend/test/api.test.js`) |
| Integrations | Nodemailer; optional Google Sheets webhook; no configured AI/business-search integration found in the inspected config |

## 2. Existing backend data models

Current models include: Admin, Application, Blog, Enquiry, Job, Newsletter, Project and Settings.

The requested operating-system collections (leads, clients, interactions, discovery jobs, outreach, reminders, social posts, proposals, projects/tasks, partnerships, transactions and documents) are not present in the inspected model inventory. They need to be added deliberately with indexes, validation and ownership/role rules.

## 3. Security and configuration observations

- Existing backend uses Helmet, CORS allowlisting, rate limiting, Mongo sanitization, HPP, input validation and protected admin routes.
- Secrets are represented in `backend/.env.example`; no real `.env` or credentials were inspected or changed.
- The current admin authentication is a useful base, but the new CRM should have explicit access-control rules and audit-friendly data ownership.
- Public discovery must use configured, permitted search/business data sources. No search API credentials were found in the supplied example configuration; the finder must show a setup state until configured.
- Email sending must remain owner-approved. WhatsApp and LinkedIn actions should open manual/official workflows unless authorized APIs are configured.

## 4. Issues to resolve before or during implementation

1. **Render health-check mismatch:** `backend/render.yaml` uses `/health`, while `backend/server.js` currently exposes `/api/health`. Render health checks may therefore fail until these are aligned.
2. **API hostname consistency:** `js/runtime-config.js` currently points to `https://portfolio-qty3.onrender.com/api/v1`. Confirm this is the intended live API before changing it; do not silently replace a working deployment URL.
3. **Frontend architecture:** The current public site is static HTML/CSS/JS. A React/Vite rewrite is not justified for Phase 1 and could break the deployed website.
4. **Database reachability:** MongoDB credentials/network access are environment-specific and cannot be verified from the ZIP. Live persistence remains unverified.
5. **Integration credentials:** Search API, AI provider, push notification service, WhatsApp Business Platform and social publishing credentials are not supplied. Build honest configuration/error states rather than simulated success.

## 5. Recommended implementation plan

| Phase | Work | Acceptance criteria |
|---|---|---|
| 1 — Audit (this phase) | Inventory stack, routes, models, auth, deployment and gaps | Audit document committed in project; no existing functionality replaced |
| 2 — Foundation | Protected app shell, navigation, role-aware API structure, database conventions | Login-protected shell; health checks and API configuration consistent |
| 3 — Lead CRM | Lead schema, CRUD, filters, dedupe, import/export | CRUD persists in MongoDB; duplicate checks tested |
| 4 — Client finder | Search-provider adapter, manual entry, CSV import, discovery history | No fabricated leads; source/evidence and provider status visible |
| 5 — Scoring & outreach | Explainable lead score, draft generation, message history | Drafts tied to leads; no automatic unauthorized sending |
| 6 — Follow-ups | Reminder/task models, calendar and notifications | Due/overdue reminders persist and are testable |
| 7 — Social manager | Planner, post calendar, manual publishing records | Posts and publication status persist |
| 8 — Operations | Clients, proposals, projects, agency partners, finance, documents | CRUD and role checks for each module |
| 9 — Reports | Excel/PDF exports and analytics | Reports computed from real records only |
| 10 — Hardening & deployment | API tests, security review, migration/backup guide, deployment checks | No secrets exposed; documented setup and verified test results |

## 6. Phase 1 completion status

- [x] Archive inspected and repository structure inventoried.
- [x] Frontend/backend stack identified.
- [x] Database models and authentication approach inspected.
- [x] Deployment configuration inspected.
- [x] Material integration gaps and deployment mismatch documented.
- [x] Implementation sequence and acceptance criteria documented.
- [ ] Live MongoDB, Render and third-party integrations verified — requires deployment credentials and network access.

**Scope note:** Phase 1 is an inspection and planning phase. It does not add mock leads, fake metrics, placeholder integrations, or a second competing frontend. The next safe implementation unit is Phase 2, followed by the Lead CRM.
