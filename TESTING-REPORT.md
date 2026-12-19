# Testing report: Akash NextGen IT, Stage 4

Date: 15 December 2026. Tester: Claude (automated, headless Chromium 1243 via Playwright 1.63; Lighthouse 12).

## How the tests were run (read this first)

- **The live Render API could not be reached from the test environment** (network allow-list). Instead, the **real backend code** (routes, express-validator rules, multer upload middleware, CORS, helmet, error handler) was run locally from a *throwaway copy* of `backend/`, with only the MongoDB models replaced by in-memory stubs. Request/response contracts below are therefore the backend's real contracts, but **database writes, email (SMTP) and Render hosting itself were not exercised**.
- The site was served from `http://localhost:5500` (an origin the backend's CORS list allows). Results are lab measurements on localhost, not field data.
- The original `backend/` folder was never modified; see BACKEND-INTEGRITY-REPORT.md.

## 1. Functional tests (49 checks, final package: 49 pass, 0 fail)

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Header: logo link href | PASS | #hero |
| 2 | Header: sticky + scrolled state | PASS | top=False afterScroll=True position=sticky |
| 3 | Header: nav links | PASS | [['Home', '#hero'], ['About', '#about'], ['Services', '#services'], ['Careers', '#careers'], ['Contact', '#contact'], ['Start a Project', '#contact']] |
| 4 | Nav "Home" scrolls to #hero without header covering heading | PASS | sectionTop=73 headerH=73 |
| 5 | Nav "About" scrolls to #about without header covering heading | PASS | sectionTop=84 headerH=73 |
| 6 | Nav "Services" scrolls to #services without header covering heading | PASS | sectionTop=85 headerH=73 |
| 7 | Nav "Careers" scrolls to #careers without header covering heading | PASS | sectionTop=1565 headerH=73 |
| 8 | Nav "Contact" scrolls to #contact without header covering heading | PASS | sectionTop=205 headerH=73 |
| 9 | Nav "Start a Project" scrolls to #contact without header covering heading | PASS | sectionTop=606 headerH=73 |
| 10 | CTA buttons have targets | PASS | ['Start a Project→#contact', 'Start a Project→#contact', 'Explore Our Solutions→#services', 'Get in touch→#contact', "Enquire on WhatsApp (opens in a new tab)→https://wa. |
| 11 | Service "Discuss" link prefills subject | PASS | Mobile App Development |
| 12 | External links use noopener noreferrer | PASS | [['https://wa.me/918530393791?text=Hi%20Akash%20NextGen%20IT%2C%20I%27m%20interested%20in%20the%20Starter%20Website%20(%E2%82%B96%2C999).', 'noopener noreferrer'], ['http |
| 13 | WhatsApp links number | PASS | ['https://wa.me/918530393791?text=Hi%20Akash%20NextGen%20IT%2C%20I%27m%20interested%20in%20the%20Starter%20Website%20(%E2%82%B96%2C999).', 'https://wa.me/918530393791?tex |
| 14 | FAQ: opens and closes | PASS | items=6 |
| 15 | No console errors on load/interaction | PASS | [] |
| 16 | Mobile: menu closed initially | PASS |  |
| 17 | Mobile: menu opens (aria-expanded=true) | PASS |  |
| 18 | Mobile: Escape closes and returns focus | PASS | menu |
| 19 | Mobile: link click closes menu and navigates | PASS | 84 |
| 20 | Mobile: focus stays in open menu (trap) | PASS | tab sequence=['Home', 'About', 'Services', 'Careers', 'Contact', 'Start a Project', 'Menu', 'Home', 'About'] |
| 21 | Contact: empty submit blocked, field errors shown, no request | PASS | This field is required. |
| 22 | Contact: invalid email + short message blocked client-side | PASS | Enter a valid email address. / Enter at least 10 characters. |
| 23 | Contact: success only after backend 201; stored body matches contract | PASS | Thank you. Your enquiry has been received and we will reply within one business day. \| stored=[{"name": "Test User", "email": "t@example.com", "subject": "Website", "mes |
| 24 | Contact: form reset after success | PASS |  |
| 25 | Contact: 422 shows a HUMAN message, not "Invalid value" | PASS | field="Enter at least 10 characters." status="Please correct the highlighted fields." |
| 26 | Contact: 500 is NOT reported as success; WhatsApp fallback offered | PASS | The server had a problem, so this was not sent.Send it on WhatsApp instead |
| 27 | Contact: network failure is NOT reported as success | PASS | We could not reach the server, so we cannot confirm this was sent.Send it on WhatsApp instead |
| 28 | Contact: input retained after failure (no data loss) | PASS | Hello, I would like a quote please. |
| 29 | Contact: slow server shows waking message, button disabled, no double send | PASS | 'The server is waking up. This can take a few seconds.' disabled=True label='Sending…' requests=1 |
| 30 | Newsletter: invalid email blocked | PASS | Enter a valid email address. |
| 31 | Newsletter: success message comes from backend | PASS | Subscription confirmed. |
| 32 | Careers: live job rendered from /jobs | PASS | Junior Web Developer  Nagpur (Remote), internship  Build <b>React</b> UIs. Line  |
| 33 | Careers: job HTML shown as text (no injection) | PASS | b tags in job list: 0 |
| 34 | Careers: apply form hidden until Apply clicked | PASS |  |
| 35 | Careers: Apply reveals form + focus | PASS | Apply: Junior Web Developer |
| 36 | Application: empty blocked | PASS | Please attach your resume. |
| 37 | Application: wrong file type blocked client-side | PASS | Use a PDF, JPG, PNG or WebP file. |
| 38 | Application: >5MB blocked client-side (backend would return 500) | PASS | The file is larger than 5 MB. |
| 39 | Application: multipart accepted by real upload middleware (201), resume stored, coverLetter omitted | PASS | [{"name": "Test User", "email": "t@example.com", "job": "64b7f0c2a1b2c3d4e5f60718", "resume": {"url": "/uploads/20dfdfe2-58c8-4656-a1d4-42a264893b67.pdf", "filename": "cv |
| 40 | Projects: API project appended to static list | PASS |  |
| 41 | Projects: XSS payload in title rendered as text | PASS | img[onerror] nodes=0 |
| 42 | Blog: section visible only when posts exist | PASS |  |
| 43 | Project detail dialog: opens, content as text, javascript: URL rejected, https link has noopener | PASS | [["Live site", "https://example.com/", "noopener noreferrer"]] |
| 44 | Detail dialog: Escape closes | PASS |  |
| 45 | API offline: blog hidden, jobs show retry, static projects remain | PASS | Open roles could not be loaded. Try again |
| 46 | prefers-reduced-motion: animations disabled | PASS | ['none/0s', 'none/0s', 'none/0s', 'none/0s', 'none/0s'] |
| 47 | prefers-reduced-motion: reveal content visible | PASS | hidden reveals=0 |
| 48 | No-JS: content (pricing, services, FAQ) present in HTML | PASS | chars=6786 |
| 49 | No-JS: reveal elements not left invisible | PASS | invisible=0 |

## 2. Responsive tests (9 widths)

Checked at 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px: horizontal overflow, elements wider than the viewport, broken images, dead `#` links, H1 count, console errors, tap targets under 24 px.

| Width | Horizontal overflow | Wide elements | Broken local images | Dead # links | H1 | Console errors | Targets < 24px |
|---|---|---|---|---|---|---|---|
| 360 | none | none | 0 | none | 1 | 0 | 0 |
| 375 | none | none | 0 | none | 1 | 0 | 0 |
| 390 | none | none | 0 | none | 1 | 0 | 0 |
| 430 | none | none | 0 | none | 1 | 0 | 0 |
| 768 | none | none | 0 | none | 1 | 0 | 0 |
| 1024 | none | none | 0 | none | 1 | 0 | 0 |
| 1280 | none | none | 0 | none | 1 | 0 | 0 |
| 1440 | none | none | 0 | none | 1 | 0 | 0 |
| 1920 | none | none | 0 | none | 1 | 0 | 0 |

Before the fixes, 14 inline links were 20 px tall at every width (see Issues). Visual review of full-page screenshots at 360, 768 and 1440 px found no overlap, distortion or missing content. Legal pages (`privacy.html`, `terms.html`) were also checked at 390 and 1280 px: no overflow, one H1.

## 3. Lighthouse (lab, localhost, simulated throttling)

| Page / form factor | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT | FCP |
|---|---|---|---|---|---|---|---|---|
| index.html/mobile | 97 (was 94) | 100 (was 96) | 96 | 100 | 2.4 s | 0 (was 0.1) | 0 ms | 1.5 s |
| index.html/desktop | 100 (was 100) | 100 (was 96) | 96 | 100 | 0.5 s | 0 (was 0) | 0 ms | 0.4 s |
| privacy.html/mobile | 99 (was 100) | 100 (was 100) | 100 | 100 | 1.6 s | 0 (was 0.003) | 0 ms | 1.4 s |
| privacy.html/desktop | 100 (was 100) | 100 (was 100) | 100 | 100 | 0.5 s | 0 (was 0.002) | 0 ms | 0.4 s |

- Best Practices 96 on the home page is caused by `ERR_NAME_NOT_RESOLVED` console errors: the sandbox cannot resolve the Render API host. It is expected to be 100 where the API is reachable, but this was **not measured**.
- **INP was not measured** (it needs real user interaction/field data). TBT is 0 ms in the lab, which suggests low risk but is not INP.
- Lighthouse was run on a plain Python static server, so Vercel's compression and CDN caching are not reflected. No scores were estimated or invented.

## 4. Animation and performance checks

- Scroll through the whole page at 390 px with 4x CPU throttling: 234 frames, median 17 ms, 95th percentile 33 ms, worst 50 ms, one 190 ms long task at startup.
- Layout shift: **0.0998 (before) to 0 (after)** under 4x CPU throttle. Cause: navigation links were visible until a deferred script added the `js` class, then collapsed. Fixed by a tiny synchronous `js/early.js`.
- `prefers-reduced-motion: reduce`: all animations and transitions disabled, reveal content visible (tested).
- No-JS: pricing, services and FAQ are in the HTML; no reveal element is left invisible (tested).
- Hero loops now have a visible Pause/Play control (WCAG 2.2.2); verified it toggles `animation-play-state`.
- Not tested: real phones, thermal/battery behaviour, Safari or Firefox rendering of `details::details-content` animation and `@view-transition` (these degrade to no animation in browsers without support).

## 5. Image quality control

- 32 `<img>` elements on the home page at both 390 px (2x) and 1440 px: all load, all have an `alt` attribute (decorative illustrations use empty alt), no external image URLs, explicit width/height, hero uses `fetchpriority="high"`, 13 of 16 images at 1440 px are lazy-loaded (the rest are the hero and the two small logos).
- Asset manifest (`docs/image-manifest.csv`): 131 files listed, 131 on disk, no orphans either way. 107 are original illustrations made for the project, 8 are simple-icons logos (CC0 files; names and logos remain trademarks), 10 founder rows are client-supplied, 2 are derived from the logo, and **4 student-photo rows are "origin unverified"**.
- **Student photo** (`assets/images/academic/students-main-415.*`): 415 px source, soft on 2x screens. It also had a white strip along the bottom edge and clipped interface chips at the top, so the bottom strip is now cropped with CSS. The image looks possibly AI-generated and its origin is unverified: **confirm rights, or replace it, before launch.** It is captioned only with an "illustrative" alt text and never as your students.
- Eight technology SVGs and several intermediate image sizes (e.g. `api-development-*`, `chatbot-development-*`, 1920 px hero) are on disk but not referenced by the current page; they are kept for future pages.

## 6. SEO verification

| Check | Result |
|---|---|
| Title and meta description (home, privacy, terms) | Present, unique |
| Canonical | Present on all pages: https://akashnextgenit.vercel.app/... |
| Open Graph / Twitter | og:title, description, url, image, site_name, locale; twitter:card summary_large_image, title, description, image. `assets/og-image.jpg` 1200x630 exists |
| robots.txt | Allows all; points to the sitemap |
| sitemap.xml | 3 URLs, now with lastmod 2026-12-15 |
| Structured data | ProfessionalService (with founder, logo, sameAs) and FAQPage; FAQ text matches visible FAQ. Not validated with Google's Rich Results tool |
| Headings | One H1 per page |
| Internal links | No dead # anchors; no missing local files (scripted check of every href/src/srcset) |
| Lighthouse SEO | 100 on all four runs |
| 404 page | Added (`404.html`, noindex) |
| Production domain | The repository value is https://akashnextgenit.vercel.app/. **Whether this is your live domain could not be verified from here.** |
| External links (LinkedIn, Instagram, WhatsApp) | Format checked (noopener, correct number); whether the pages exist was **not** tested |

No ranking or traffic claims are made anywhere on the site.

## 7. Security review (frontend)

- No secrets, API keys, credentials, `.env` files or tokens in the frontend (grep of all HTML/JS/JSON). `localStorage`, `sessionStorage`, `eval`, `document.write` and `innerHTML` are not used by the active code.
- API data is inserted with `textContent`; a seeded project title containing `<img onerror>` and `<script>` was rendered as plain text and fired no dialog. A `javascript:` URL from the API was rejected; `https` links get `rel="noopener noreferrer"`.
- All `target=_blank` links have `rel="noopener noreferrer"`.
- Client-side validation matches the backend rules; the 5 MB and file-type limits are checked before upload.
- A Content-Security-Policy and other headers are now set in `vercel.json` and the site was run under that CSP with no violations (form submit, API image, inline stagger styles all work).
- The site never reports success unless the backend returned 2xx (tests 23, 25, 26 and 27 above).
- Admin: the site contains no admin UI, credentials or admin API calls. The only admin-related request tested was unauthenticated, which returned 401.
- Accidental backend changes: none (hash comparison).

## 8. Issues found and fixes applied

| # | Issue (verified) | Severity | Fix |
|---|---|---|---|
| 1 | Backend returns the generic text "Invalid value" for every 422 field error; the form showed it under the field | High (UX/API compat) | `js/forms.js` maps each field to a clear message; status line says "Please correct the highlighted fields." |
| 2 | A 500 from the server showed the text "Internal server error" | Medium | Shows "The server had a problem, so this was not sent." and still offers the WhatsApp fallback |
| 3 | Mobile menu had no focus trap (Tab moved to the page behind the open menu) | Medium (a11y) | Tab and Shift+Tab are trapped between the menu button and the menu links while open |
| 4 | Legal pages were unstyled (no margins, old header) and still referenced the removed Google Fonts preconnects | High (visual) | Pages rebuilt on the new header and stylesheet |
| 5 | Privacy policy said the page loads Google Fonts, a Google Maps map and Unsplash images; none are true now | High (accuracy) | Text corrected; "Last updated" set to December 2026. **Please have the policy reviewed by whoever is responsible for it.** |
| 6 | Layout shift 0.1 on slow mobile (nav list flashed before JS) | Medium (CLS) | `js/early.js` sets the `js` class before first paint; CLS 0 |
| 7 | Contrast 4.37:1 on captions (muted text on the alternate background) | Medium (a11y) | Muted text colour darkened to #5A6685 (5.3:1); Lighthouse accessibility 96 to 100 |
| 8 | 14 inline links were 20 px tall | Low-Medium | Padding added; no targets under 24 px |
| 9 | Three render-blocking stylesheets | Low (perf) | `build.mjs` concatenates them into `css/app.css`; fonts preloaded; metric-matched fallback fonts added |
| 10 | Hero loops (7 s float, 24 s drift) had no pause control (WCAG 2.2.2) | Medium (a11y) | Pause/Play animation button in the hero |
| 11 | Broken-image icon if an API image fails to load | Low | Broken API images are removed |
| 12 | Student photo has a white strip and clipped elements | Low | Cropped with CSS; provenance still needs your confirmation |
| 13 | No 404 page, web manifest, security headers, caching rules or sitemap lastmod | Medium | Added `404.html`, `site.webmanifest`, `vercel.json`, lastmod |
| 14 | `backend/` and `build.mjs` would be publicly served as static files by Vercel when the repo root is deployed (pre-existing: the original repository had the same layout) | Medium (info exposure; no secrets found in the files) | `.vercelignore` added. **Effect on Git-triggered deploys is not verified: after deploying, open `/backend/server.js`; if it downloads, set the Vercel project Root Directory instead.** |

## 9. Backend issues found (reported only, not changed)

| Finding | Evidence | Where it bites |
|---|---|---|
| `render.yaml` health check path `/health` returns 404; only `/api/health` exists | curl: `/health` 404, `/api/health` 200 | If the Render dashboard uses `/health`, deploy health checks fail. Check the dashboard setting. |
| Uploading a resume over 5 MB returns 500 "Internal server error" instead of a clear 413/422 | curl with a 6 MB PDF | Mitigated: the frontend blocks files over 5 MB before sending. |
| All validation errors say "Invalid value" | curl on `/enquiries`, `/newsletter`, `/auth/login` | Mitigated in the frontend for the public forms. |
| A request from a non-allowed origin (Vercel preview URL, trailing-slash origin) is a 500, not a clear CORS error | Preflight tests: preview URL and `https://akashnextgenit.vercel.app/` both returned 500 | `CLIENT_URL` on Render must be exactly `https://akashnextgenit.vercel.app` (no trailing slash). Preview deployments cannot submit forms. |
| Public create endpoints pass `req.body` straight to the model (mass assignment); uploads go to Render's temporary disk; SMTP not verified (enquiries are stored but no email is sent if SMTP vars are missing) | Source reading (Stage 1) plus server log: "Email not sent; SMTP is not configured" in the harness | Confirm SMTP on Render. Do not publish a job (which reveals the application form) before permanent file storage is arranged. |

## 10. Tests not performed

- Anything against the live Render API or live Vercel site (unreachable from the test environment): live CORS from the production origin, cold-start behaviour, real email delivery, real file storage, real MongoDB writes.
- Admin login, refresh, dashboard and CRUD flows (need a database and an admin account; only unauthenticated 401 and empty-login 422 were checked). The site does not use them.
- Real phones, Safari, Firefox, screen readers, high-contrast mode.
- INP / field Core Web Vitals; Lighthouse against the production URL.
- Whether LinkedIn, Instagram and WhatsApp links resolve.
- `npm test` in `backend/` (by source reading it expects `/health`, so it would fail its first test; not run because the original backend was not to be touched or installed).
- HTML validator and axe-core beyond Lighthouse's accessibility audit.
