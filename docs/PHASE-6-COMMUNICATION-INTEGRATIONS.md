# Phase 6 – Email & WhatsApp Communication Integrations

## Implemented
- Owner-approved, per-message send endpoint for email and WhatsApp.
- SMTP email sending through the existing Nodemailer service.
- WhatsApp Cloud API template-message adapter (Meta-approved template only).
- Explicit WhatsApp opt-in flag, timestamp and consent-source record on each lead.
- WhatsApp consent can be recorded or revoked from the Outreach Center.
- Every send attempt is recorded in outreach history with `sent` or `failed` status, timestamp, provider message ID (when returned), and failure reason.
- Successful provider acceptance updates the lead to `contacted`; this is not represented as guaranteed inbox delivery.
- Sending is blocked for leads marked `lost` or `not_interested`.
- Frontend requires a confirmation before sending. LinkedIn remains manual.

## Configuration

Keep credentials only in the backend environment (never in frontend JavaScript):

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-authorized-mailbox@gmail.com
SMTP_PASS=your-app-password-or-provider-secret
SMTP_FROM=Akash NextGen IT <your-authorized-mailbox@gmail.com>

WHATSAPP_ACCESS_TOKEN=your-meta-system-user-token
WHATSAPP_PHONE_NUMBER_ID=your-meta-phone-number-id
WHATSAPP_GRAPH_VERSION=v23.0
WHATSAPP_TEMPLATE_NAME=your_approved_template_name
WHATSAPP_TEMPLATE_LANGUAGE=en
```

Use a supported Graph API version and the exact approved template name/language from Meta WhatsApp Manager. SMTP credentials should be an app password or provider credential, not a normal account password.

## WhatsApp policy and operational notes
- Obtain and record explicit opt-in before sending. Record the actual source/evidence; do not mark a lead opted-in merely because a public phone number exists.
- Business-initiated messages use the configured approved template. The free-text WhatsApp draft is saved for reference but is not sent by the template endpoint.
- The optional `templateParams` values must match the approved template's body placeholders and order.
- Honor opt-outs immediately. Revoke consent in the Outreach Center when requested.
- Meta may reject a message for template, recipient, quality, account or policy reasons; such failures are logged.

## Email notes
- SMTP must be configured and authorized. Provider acceptance is logged, but SMTP acceptance does not prove inbox delivery or reading.
- Contact only relevant business recipients, identify Akash NextGen IT, use accurate subject/content, and honor unsubscribe/objection requests. Do not use this feature for indiscriminate bulk email.

## Routes
- `PATCH /api/v1/admin/outreach/:id/whatsapp-consent` – record/revoke consent (`optedIn`, `source`).
- `POST /api/v1/admin/outreach/:id/send` – owner-approved send (`channel`, `ownerApproved: true`, `subject`, `message`, optional `templateParams`).

Both routes require an authenticated admin/editor session. The send endpoint accepts only `email` and `whatsapp`.

## Verification
- Node syntax checks passed for changed backend modules and the Outreach Center inline JavaScript.
- `npm test` was attempted but could not execute because the supplied `node_modules` directory is incomplete (missing `dotenv/config` and `supertest`). Run `npm ci` in `backend` on the target machine, then `npm test`.
- Live SMTP, Meta WhatsApp Cloud API and MongoDB persistence were not verified because production credentials/account authorization are not present in this environment.
