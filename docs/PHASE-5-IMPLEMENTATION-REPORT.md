# Phase 5 – Lead Scoring & Outreach Center

## Delivered
- Explainable rules-based lead scoring (0–100) with reasons and High/Medium/Low priority.
- Single-lead scoring and bulk priority refresh endpoints.
- Personalized draft generation for email, WhatsApp, LinkedIn, follow-up and proposal introductions.
- Persisted outreach drafts and status history in MongoDB.
- Manual status tracking: draft, sent, replied, failed and cancelled.
- Syncs CRM status to `contacted` when marked sent and `reply_received` when marked replied.
- Dedicated responsive Outreach Center at `/admin/outreach`.
- Navigation link from Lead CRM.

## API
- `GET /api/v1/admin/outreach/:id/score`
- `POST /api/v1/admin/outreach/score-all`
- `GET /api/v1/admin/outreach/:id/drafts`
- `POST /api/v1/admin/outreach/:id/drafts`
- `GET /api/v1/admin/outreach/:id/history`
- `PATCH /api/v1/admin/outreach/:id/history/:messageId`

All routes require existing admin/editor authentication.

## Scoring transparency
Scoring is deterministic and rules-based, not a claim of LLM-generated intelligence. It uses recorded service fit, evidence, target industry, public contact availability, preferred Maharashtra cities, source/profile presence and recorded engagement. Missing data does not get fabricated. Review the score reasons before prioritizing a prospect.

## Outreach safety
Messages are drafts only. The application does not send email, WhatsApp or LinkedIn messages automatically. The operator must review, edit and send using the linked provider manually. Respect consent, platform rules and opt-out requests.

## Verification
Run from `backend`:

```powershell
npm install
npm test
npm run dev
```

Then sign in and open `http://localhost:5000/admin/outreach`. Live persistence requires a reachable MongoDB connection and valid existing environment variables. No live database or provider credentials were available during this build, so live integration is not claimed as verified.
