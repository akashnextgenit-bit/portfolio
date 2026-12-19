# Stage 3 report
## Run locally
`python3 -m http.server 5500` in this folder, then open http://localhost:5500 (port 5500 is allowed by the API's CORS rules).
After editing `js/config.js`, run `node build.mjs`.

## Files
- **Rewritten:** index.html (generated), js/forms.js
- **Edited:** privacy.html, terms.html (stylesheet links only)
- **New:** build.mjs, css/tokens.css, css/motion.css, css/site.css, js/api.js, js/site.js, js/motion.js, assets/images, assets/brand, assets/fonts, assets/og-image.jpg
- **Unchanged:** js/config.js, js/runtime-config.js, js/academic-icons.js, robots.txt, sitemap.xml, original assets
- **No longer loaded by the home page, kept in place:** style.css, about.css, js/app.js, components.js, animations.js, tech-slider.js, utilities.js, about-extras.js
- **Backend:** not included in this copy and not touched. Keep using your original `backend/` folder.

## Tested (headless Chromium, API responses mocked)
- 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920px: no horizontal overflow, broken images, console errors or dead # links; one H1
- Mobile menu open and Escape close; FAQ opens
- Contact: empty blocked, request body matches the contract, success and 422 field error shown
- Newsletter body; job application sent as multipart with name, email, resume (coverLetter omitted when empty)
- Project and post detail open; HTML in content is shown as text
- API offline: jobs show retry, blog stays hidden; reduced motion stops the float; pricing visible without JavaScript

## Not tested
Live Render API, CORS, email delivery, real file storage, real devices, Safari, Firefox, screen reader, Lighthouse, external social and WhatsApp links.

## Incomplete or changed
- Single page (audit suggested multi-page); no separate detail URLs (projects and posts open in a dialog)
- No vercel.json, 404 page or web manifest
- No pause button for the looping hero motion (needed for WCAG 2.2.2); menu has no focus trap
- Process timeline is vertical at all widths; form loading state is text only
- Old statistics band and "Available for new projects" badge left out until you confirm them
- Technology strip is now a static list
- No authentication or admin screens: the original frontend had none
- Privacy page still mentions a Google Maps map; legal pages have only basic new styling
- Founder section has no biography (none supplied)
- Student photo origin still unverified

## Before launch
Render's disk is temporary, so uploaded resumes can be lost on redeploy. The application form appears once a job is published; arrange permanent storage before publishing one.
