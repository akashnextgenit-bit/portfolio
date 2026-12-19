# Chatbot testing report (Stage 5B)

Date: 16 December 2026. Environment: Node 22.23.5, Chromium 1243 via Playwright 1.63 (headless), Linux sandbox.

## Summary

| Suite | Result |
|---|---|
| Unit tests (`tests/chatbot.test.mjs`) | 38 of 38 passed |
| Browser tests (`tests/e2e/chatbot.e2e.mjs`) | 72 of 72 checks passed |
| Real backend route contract | Verified (see section 3) |

## What was tested against what

- **Site**: static site served from the project folder.
- **API**: a scratch copy of `backend/` run with `NODE_ENV=test`, so the real Express app, routes, express-validator rules, CORS, rate limiter, and error handler all run. Only the MongoDB model was replaced with an in-memory stand-in that follows the real schema's rules (trimming, lowercasing, required and maxlength checks, and dropping unknown fields as Mongoose strict mode does). The project's `backend/` folder was not changed.
- **Not tested**: the live Render API (not reachable from this sandbox); real MongoDB writes; real SMTP email (SMTP is not configured in the test, so the confirmation and admin emails were not sent); real phones and WhatsApp.

## 1. Quick replies

All eight quick replies were clicked in turn and each reply was checked against expected text. Every service reply offers a WhatsApp button. Labels and order match the brief exactly. Result: pass.

## 2. Automatic responses and keyword matching

Checked English and Hinglish inputs, including:

- "I need a website for my salon" → Website
- "mobile app banana hai" → Mobile apps
- "AI chatbot banwana hai" → AI & ML
- "ERP system chahiye" → ERP & CRM
- "final year project ke liye help chahiye" → Final year projects
- "kitna kharcha lagega" → Pricing
- "contact number do" → Contact
- "namaste" → greeting
- "pizza kaha milega" → the exact apology with a WhatsApp button

Mixed sentences go to the service they name: "website banwani hai, kitna kharcha lagega?" goes to Website, not Pricing. Result: pass.

Unrecognised input gets this exact text: "Sorry, I couldn't understand your question. Please contact our team on WhatsApp." It is followed by a WhatsApp button linked to the configured number.

Limitation: matching is keyword-based, so unusual phrasing can still fall through to the apology. Devanagari Hindi is not supported; Hinglish is supported in Roman script only.

## 3. Backend contract

Checked against the real route code:

- `POST /api/v1/enquiries` accepts JSON. `name` 2–100 characters, `email` valid, `subject` optional and at most 160, `message` 10–5000.
- Success returns `201 {message, id}`. The chatbot shows the last 8 characters of `id` as the reference.
- Validation failure returns `422` with `error.details[{field, message}]`. The chatbot returns the user to the field the server named.
- The model is strict. Fields outside `name`, `email`, `subject`, `message` are dropped silently. The WhatsApp number and service are therefore written into `subject` and `message`. The stored record was checked: it has only the four schema fields.
- CORS allows `http://localhost:5500` and the production origin. No new endpoints are used.

## 4. Enquiry form and validation

Checked in the browser, one step at a time:

- Name: rejects one letter and digits, accepts "Asha Verma".
- Email: rejects `asha@example` and accepts `Asha@Example.com` (stored lowercase).
- WhatsApp: rejects `12345`, accepts `98765 43210` (stored as `+919876543210`).
- Description: rejects under 10 characters, accepts longer text up to 1500.
- Service chosen from the enquiry's topic is skipped; otherwise it is asked for with buttons.
- Review card shows every detail; each one can be changed and the flow returns to review.

Result: pass.

## 5. Consent

The Send button stays disabled until the consent checkbox is ticked. Unticking disables it again. The checkbox state survives closing and reopening the chat. The consent line is stored in the message with a timestamp. Result: pass.

## 6. Submission and duplicates

- Successful submission: exactly one `POST` to `/api/v1/enquiries`; the stored record matches the entered data; the success message shows a reference; the review card is frozen afterwards.
- Double-click on Send: exactly one request.
- Concurrent calls to `send()` in unit tests: one request.
- A second send after success is refused.

Result: pass.

## 7. Failure handling

- **422 from server**: the chat returns to the email step with the server's message. Pass.
- **500 from server**: "We couldn't send your enquiry just now, so it has not been saved…" with a WhatsApp button whose link carries the name, email, WhatsApp number and project text, and an email button. A "Try sending again" button is offered. Pass.
- **Network failure** and **429**: handled in unit tests; the 429 message is specific. Pass.

Known limitation: if the server saved the enquiry but the response was lost (for example a timeout), "Try sending again" would create a second record. The server has no idempotency key. The fallback text tells the user the enquiry was not saved, which is what the server's 500 response indicates, but a timeout cannot be told apart from a failure on the client.

## 8. Cancel, back to menu, restart and clear

- Typing "cancel" ends the enquiry and states nothing was sent.
- Back to menu, Restart and Clear chat each end an enquiry in progress and send nothing.

Result: pass.

## 9. Mobile

Checked at 390 px wide: the full flow runs, the panel is full screen, there is no horizontal overflow with the review card on screen, and the send button is 40 px or taller. Screenshot: `e2e-mobile-review.png`.

Tablet (768 px) was checked for opening and layout in Stage 5A. The Stage 5B flow was not separately run at 768 px.

## 10. Existing website

- The home page loads with no page errors, and the hero heading and launcher are inside the viewport.
- The existing contact form still submits: the site form was filled in and submitted, and the success message appeared. Pass.

## Bugs found and fixed during testing

- Result messages were not wrapped as bot messages, so they were not aligned with the conversation. Fixed.
- New review-card styles were not in the built bundle until `build.mjs` was re-run. Fixed and rebuilt.
- The summary layout was cramped on narrow screens. Changed to a stacked label and value layout.
- Two test races were fixed in the test code itself: the suite did not wait for a new flow to start before it clicked the next control.

## Files produced by testing

Screenshots are in `screenshots/` in the outputs folder. The browser test writes its own screenshots when `SHOTS` is set.
