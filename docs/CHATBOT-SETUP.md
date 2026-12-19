# Chatbot setup (Stage 5B)

The chatbot is a rule-based widget written in plain JavaScript. It makes no AI or third-party chatbot calls and needs no API keys. Its only network call is the enquiry form submission to the existing API (`POST /api/v1/enquiries`), which the rest of the site already uses.

## Files

| File | Purpose |
|---|---|
| `js/chatbot/replies.js` | Keyword rules (English and Hinglish), topic replies, the "couldn't understand" fallback |
| `js/chatbot/lead.js` | Enquiry flow: validation, step order, consent, submission, WhatsApp and email fallbacks |
| `js/chatbot/chatbot.js` | Widget UI: open, close, minimize, messages, review card, toolbar |
| `css/chatbot.css` | Widget styles (bundled into `css/app.css` by `build.mjs`) |
| `js/config.js` | Company details, prices, FAQs. Edit here; the chatbot and the site both read it |
| `tests/chatbot.test.mjs` | Unit tests (Node, no dependencies) |
| `tests/e2e/chatbot.e2e.mjs` | Browser tests (Playwright, against the real site and API) |

## Requirements

- Node.js 20 or later (tested on Node 22)
- Python 3, to serve the static site locally
- For browser tests: Playwright with Chromium. Set `PLAYWRIGHT_PATH` to your Playwright `index.mjs` if it is not at the default path.

## Run the site locally

```
cd AkashNextGenIT
python3 -m http.server 5500
```

Open http://localhost:5500. The API the site calls is set in `js/runtime-config.js`. It points at the deployed API by default.

## Run the unit tests

```
node --test tests/chatbot.test.mjs
```

Expected: 38 tests, 0 failures.

## Run the browser tests

The enquiry tests post to the API. Run them against a local API, not the live one, so test enquiries are not saved to your real database.

1. Start a local API with the existing backend (see `backend/README.md`) on port 5000, using a `.env` that points at a test MongoDB database. Or use any API that accepts `POST /api/v1/enquiries` and allows the origin `http://localhost:5500`.
2. Serve the site on port 5500 (above).
3. Run:

```
API_URL=http://localhost:5000/api/v1 SITE_URL=http://localhost:5500/ node tests/e2e/chatbot.e2e.mjs
```

Optional variables: `SHOTS=<dir>` saves screenshots, `STORE_FILE=<path>` lets the test confirm the stored record, `PLAYWRIGHT_PATH=<path to playwright index.mjs>`.

Expected: all checks pass and the script exits with code 0.

## Changing the company details or WhatsApp number

Edit `js/config.js`:

- `company.whatsappUrl`: used for every WhatsApp button and fallback
- `company.email`: used for every email link
- `services`, `showcaseServices`, `packages`, `faqs`: used for the replies

Then run `node build.mjs` to regenerate `index.html` and `css/app.css`. The chatbot reads `js/config.js` directly, so it does not need a rebuild.

## Changing the keyword rules or replies

Edit the `RULES` table and the reply functions in `js/chatbot/replies.js`. Each rule is a pattern and a weight. A topic's score is the sum of the weights of the patterns that match. Add a test to `tests/chatbot.test.mjs` for every new keyword.

## How enquiries are stored

The chatbot submits to the existing endpoint with the existing fields only:

- `name`: full name
- `email`: email address
- `subject`: `Website enquiry: <service>`
- `message`: the WhatsApp number, required service, project description and a consent line

The backend's `Enquiry` model has no fields for WhatsApp number or service, so they are written into `subject` and `message`. They appear in the admin notification email and in the database `message` field. If you want them stored as separate fields, the backend model and controller must change. That change needs your explicit approval, and it has not been made.

## Before you deploy

Deployment has not been done. Before you approve it:

- The API host is already allowed by the Content-Security-Policy in `vercel.json` (`connect-src`). No CSP change is needed for the chatbot.
- The backend is not changed by this stage. Compare `backend/` with the original ZIP to confirm.
- Run the unit and browser tests against your staging API, then check one real enquiry end to end on the deployed site.
