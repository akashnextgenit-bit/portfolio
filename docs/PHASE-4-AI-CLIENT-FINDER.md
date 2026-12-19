# Phase 4 – AI Client Finder

## Implemented
- Authenticated discovery API under `/api/v1/admin/discovery`.
- AI Client Finder admin page at `/admin/discovery`.
- Google Places API (New) Text Search integration using a server-side API key.
- Search by city and industry, with a configurable result limit.
- MongoDB persistence for discovered businesses, source URLs, research date, website availability, public phone, address and provider types.
- Evidence-aware opportunity notes and service suggestions; the app does not claim that a business has buying intent.
- Duplicate handling by provider place ID and business/city fallback.
- Promotion into the existing Lead CRM with a duplicate check.
- Discovery statistics and history.

## Required configuration
Add `GOOGLE_PLACES_API_KEY` to the backend environment (Render Environment or local `.env`). Enable Places API (New) and billing in the Google Cloud project. Restrict the key to the Places API and server usage. Never place this key in browser JavaScript.

## Important data limitations
Google Places results can provide business names, addresses, map links, website URLs and phone numbers when available. It does not reliably provide business email, WhatsApp, LinkedIn or Instagram. These fields are intentionally left blank rather than guessed. "No website returned" means the provider did not return a website field; it is not conclusive proof that no website exists. Every prospect should be manually reviewed before outreach.

## Run
From `backend`:

```powershell
npm install
npm run dev
```

Open `http://localhost:5000/admin/discovery` and sign in using the existing admin login. If the key is missing, the page displays a configuration message and the API returns HTTP 503; it does not fabricate results.

## Verification
- `node --check` passed for server, discovery controller, route and model.
- Full automated tests could not run because dependencies are not installed in this environment; `npm ci` timed out. Run `npm ci` and `npm test` locally before deployment.
- Live Google Places and MongoDB integration remain unverified until valid credentials and database access are configured.
