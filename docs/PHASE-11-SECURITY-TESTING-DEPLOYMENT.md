# Phase 11 – Security, Testing & Deployment Readiness

## Scope completed

- Added `/health` as a Render-friendly health-check alias while retaining `/api/health`.
- Normalized the configured CORS client origin by removing a trailing slash before comparison.
- Added defensive response headers to publicly served image uploads (`nosniff` and a restrictive sandbox CSP); private business documents remain outside the public `/uploads` directory.
- Strengthened production environment validation: access and refresh JWT secrets must each be at least 32 characters, must differ, and `COOKIE_SECURE=true` is required.
- Hardened private document downloads by validating stored filenames, checking that the file exists, and setting `private, no-store` and `nosniff` response headers.
- Updated the health endpoint test to assert the actual health response contract.
- Preserved the existing authentication and role-protected API route structure.

## Validation performed

- `node --check` passed for every JavaScript file in `backend/`.
- Dependency installation (`npm ci --ignore-scripts --no-audit --no-fund`) timed out in this environment.
- Consequently, the automated Node test suite, MongoDB integration, browser end-to-end tests, and provider integrations were **not run**. Do not treat them as passed.

## Required production environment

Set these in Render's backend environment settings (never commit real values):

- `NODE_ENV=production`
- `PORT` (Render supplies this automatically)
- `MONGODB_URI`
- `JWT_ACCESS_SECRET` – random secret, at least 32 characters
- `JWT_REFRESH_SECRET` – a different random secret, at least 32 characters
- `COOKIE_SECURE=true`
- `CLIENT_URL` – exact frontend origin, e.g. `https://your-site.vercel.app` (no path)
- `ADMIN_URL` – admin/reset-password base URL

Configure optional integrations only when credentials and account approvals are ready: SMTP, Google Places, and Meta WhatsApp Business Platform.

## Deployment checklist

1. Keep `.env` out of Git; use `backend/.env.example` as the variable checklist.
2. Configure the environment variables above in Render.
3. Confirm MongoDB Atlas network access permits the Render service and the database user has least-privilege access.
4. Deploy the backend and configure Render health check path as `/health`.
5. Set the exact Vercel frontend origin in `CLIENT_URL` and verify browser requests include credentials only where required.
6. Deploy the frontend without embedding backend secrets or provider API keys.
7. Create the first admin using the documented `npm run create-admin` command after the database is reachable.
8. Verify `/health`, login, `/api/v1/auth/me`, and one create/read/update/delete workflow for each business module.
9. Verify private document upload/download while logged in and confirm unauthenticated download requests fail.
10. Configure persistent/private object storage for documents before production use. The current local private-document directory may be ephemeral on Render unless a persistent disk or private object store is configured.
11. Configure backups and test a restore before storing real client or financial records.

## Known limitations / outstanding verification

- No live API credentials were supplied, so Google Places, SMTP/Gmail, and WhatsApp sends are not live-verified.
- Social publishing remains planning/manual unless official platform authorization is configured and implemented.
- The application has not had a full browser QA pass or live MongoDB integration test in this environment.
- Run `npm ci` and `npm test` in the target environment before production release. Resolve any failures before importing real customer data.
