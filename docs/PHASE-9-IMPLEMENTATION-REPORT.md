# Phase 9 – Projects, Proposals and Agency Partnerships

## Delivered
- Added a separate `BusinessProject` model (kept the existing public portfolio `Project` model unchanged).
- Added project CRUD API with stages, priority, dates, budget, progress, task checklist and milestones fields.
- Added proposal/quotation CRUD API with client details, scope, deliverables, technology, timeline, price, advance percentage, terms, validity and status.
- Added agency partnership CRM with contact details, configurable referral percentage (15% default), projects received, commission due/paid and follow-up dates.
- Added a responsive admin page at `/admin/operations` with tabs for all three modules.
- Added print-to-PDF proposal output using the browser print dialog.
- Added dashboard navigation links.
- All APIs require authenticated admin/editor access and persist through Mongoose/MongoDB.

## API
- `/api/v1/admin/ops/projects`
- `/api/v1/admin/ops/proposals`
- `/api/v1/admin/ops/partnerships`

Each collection supports list, create, update and delete operations.

## Validation performed
- `node --check` passed for all new backend files and the updated server.
- Inline JavaScript syntax check passed for `views/business-ops.html`.
- Existing automated test suite could not run successfully in this environment because `node_modules` is incomplete (`dotenv/config` and `supertest` are missing). No live MongoDB or browser end-to-end test was performed.

## Setup
From `backend` run `npm ci`, configure the existing `.env` values and MongoDB connection, then `npm run dev`. Sign in and open `/admin/operations`.

## Notes
- Proposal PDF generation is browser print-to-PDF, not a server-generated PDF.
- The 15% agency referral commission is a default and remains editable per partner; confirm the terms in a written agreement.
- No sample clients, projects, proposals or agencies are seeded.
