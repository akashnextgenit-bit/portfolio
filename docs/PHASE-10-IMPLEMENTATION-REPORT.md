# Phase 10 – Finance, Documents & Reports

## Delivered

- Finance transaction ledger with income, expense, refund and agency commission categories.
- Paid, pending and cancelled transaction states; summary figures exclude pending/cancelled records from profit.
- Transaction create, edit, delete and CSV export.
- Private document library for PDF, JPG, PNG, DOCX, XLSX, CSV and TXT files (10 MB maximum).
- Authenticated document download and deletion. Files are stored in `backend/private-documents`, not the public `/uploads` directory.
- Reports overview with live lead, client, project and proposal counts, recorded revenue/outflow and a six-month financial summary.
- Print / Save as PDF through the browser.
- Dashboard navigation link and `/admin/finance` page.

## API

- `GET /api/v1/admin/finance`
- `POST /api/v1/admin/finance`
- `PATCH /api/v1/admin/finance/:id`
- `DELETE /api/v1/admin/finance/:id`
- `GET /api/v1/admin/documents`
- `POST /api/v1/admin/documents/upload` (multipart field: `file`)
- `GET /api/v1/admin/documents/:id/download`
- `DELETE /api/v1/admin/documents/:id`
- `GET /api/v1/admin/reports/overview`

All routes require an authenticated admin/editor session.

## Setup

No new third-party package or API key is required. Existing MongoDB connection and admin authentication are reused. Ensure the deployment account has persistent storage configured if uploaded files must survive Render restarts/redeployments; otherwise use a private object-storage provider for durable production document storage.

## Verification

Static syntax checks are performed for all new/modified JavaScript modules. Live MongoDB, authenticated browser workflows, file persistence across deployment restarts and production upload limits must still be verified in the target deployment environment. Financial reports reflect only transactions explicitly recorded in this module; they do not infer revenue from client contract values.
