# Phase 7 – Clients, Follow-ups and Notifications

## Delivered
- Client MongoDB model with lead linkage, services, contract value, advance/remaining payments and payment status.
- Authenticated client APIs for listing, creating, updating, statistics and converting a lead to a client.
- Lead conversion copies available business/contact data, changes the lead status to `won`, and is idempotent for an already-converted lead.
- Reminder MongoDB model and authenticated APIs for create/list/update/delete and due/overdue/upcoming counts.
- Client management page at `/admin/clients`.
- Follow-up/reminder page at `/admin/reminders` with complete/dismiss/delete actions.
- Browser notifications while the reminder page is open and permission is granted.
- Dashboard navigation links updated.

## API routes
- `GET /api/v1/admin/clients`
- `GET /api/v1/admin/clients/stats`
- `POST /api/v1/admin/clients`
- `PATCH /api/v1/admin/clients/:id`
- `POST /api/v1/admin/clients/from-lead/:id`
- `GET /api/v1/admin/reminders?status=pending|completed|all`
- `GET /api/v1/admin/reminders/stats`
- `POST /api/v1/admin/reminders`
- `PATCH /api/v1/admin/reminders/:id`
- `DELETE /api/v1/admin/reminders/:id`

All routes require the existing admin/editor authentication.

## Setup
No new npm dependency or API credential is required. Use the existing backend `.env` and MongoDB configuration, then run `npm ci` and `npm run dev` from `backend`.

## Limitations / verification
- Browser notifications require the reminder page to remain open and browser permission to be granted. Push notifications while the browser is closed require a push provider/service worker and are not claimed as implemented.
- No background scheduler, SMS, WhatsApp, or email reminders are sent automatically.
- Syntax checks are included in the phase verification; live MongoDB and browser verification require the user's configured environment.
