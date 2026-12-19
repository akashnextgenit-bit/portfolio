# Akash NextGen IT: Stage 2 design system
Direction: **Precision in Motion**. Navy structure, royal blue action, one gold path (the logo swoosh), pixel squares as a rare signature. Values live in `css/tokens.css` and `css/motion.css`.

## 1. Colour
| Role | Token | Light | Dark |
|---|---|---|---|
| Primary | ink / navy / royal | #07102A / #0E1F4D / #1257E0 | same |
| Secondary | sky (dark surfaces, diagrams) | #6FA8FF | same |
| Accent | gold / gold-300 / gold-800 (text) | #D9A21B / #F4CC50 / #8A6100 | same |
| Background / alternate | bg / bg-alt | #FFFFFF / #F4F6FB | #07102A / #0B1738 |
| Card | card-bg / border | #FFFFFF / #D8DEEC | #0E1F4D / #223564 |
| Text | text / 2 / muted | #07102A / #4A5578 / #68738F | #F4F6FB / #AAB6D6 / #8D9AC0 |

Changes from your proposal: #080D1C and #101A32 became logo-matched navies; #315BFF became the logo's royal blue; **violet and cyan are dropped** because neither is in the logo; gold is added. Logo colours were sampled from the raster, so confirm against a vector file.

Buttons: primary royal with white text (6.1:1), hover royal-700. Secondary: transparent with border-strong. Highlight (one per page at most): gold with ink text (8.2:1). Never put gold-500 text on white.
Gradients: `grad-ink` (dark sections), `grad-royal` (CTA band), `grad-gold` (lines only). At most one gradient surface per screen. No glassmorphism except an opaque-leaning sticky header.

## 2. Typography
Manrope for headings, Inter for everything else, both self-hosted (OFL). Space Grotesk and Plus Jakarta Sans are left out to keep two families.
| Style | Mobile → desktop | Weight / line height |
|---|---|---|
| Hero | 36 → 72px | 750 / 1.08 |
| Section | 28 → 48px | 700 / 1.15 |
| Subheading | 20 → 24px | 650 / 1.3 |
| Lead | 17 → 20px | 400 / 1.6 |
| Paragraph | 16px | 400 / 1.65 |
| Button | 15px | 600 / 1.2 |
| Label | 14px | 600 / 1.4 |
| Caption | 13px | 500 / 1.5 |
Sentence case throughout; no all-caps eyebrow labels.

## 3. Animation
| Effect | Duration / easing / delay | Hook |
|---|---|---|
| Hero entrance | 700ms, ease-out, 90ms steps | `.hero-enter` + `--i` |
| Text reveal (H1 only) | 800ms, 100ms per line | `.text-reveal` |
| Scroll reveal | 600ms, once | `[data-reveal]` |
| Card stagger | 80ms steps, cap `--i` at 5 | `--i` |
| Image hover | 600ms, scale 1.03 | `.media` |
| Floating object | 7s, 8px, hero only | `.float` |
| Background drift | 24s linear, dark hero only | `.grid-drift` |
| Nav underline | 240ms | `.nav-link` |
| Button | 150ms colour, 1px press | `.btn` |
| Process timeline | scroll progress 0–1 | `.timeline-line`, `--progress` (Stage 3 JS) |
| FAQ | 240ms, in-out | native `details` |
| Page transition | browser default cross-fade | `@view-transition`; no blocking loader |
Reduced motion: everything is static and visible. No GSAP: CSS and IntersectionObserver cover all of this. Loops running over 5s need a visible pause button (WCAG 2.2.2); toggle `.is-paused`.

## 4. Responsive
Design at 360, 768, 1024, 1280, 1536. Container 76rem; gutter 16–40px.
- Under 768: one column, menu drawer, text before image, cards stack, 44px targets, no float or drift.
- 768–1023: two-column cards; hero stays stacked.
- 1024+: 12-column grid, full navigation.
- Images: `<picture>` AVIF, then WebP; set width/height; `loading="lazy"` except the hero (`fetchpriority="high"`).
```html
<picture><source type="image/avif" srcset="…-480.avif 480w, …-800.avif 800w, …-1200.avif 1200w" sizes="(min-width:1024px) 50vw, 100vw">
<img src="…-800.webp" srcset="…-480.webp 480w, …-800.webp 800w, …-1200.webp 1200w" sizes="(min-width:1024px) 50vw, 100vw" width="1200" height="900" alt="…" loading="lazy"></picture>
```
Illustrations are 4:3; keep that ratio (no cropping). SVG masters are smallest and can be used directly.

## 5. Section blueprint
| Section | Layout and type | Imagery | Interaction |
|---|---|---|---|
| Header | 72px bar; mark + live-text name; 6 links + "Start a project" | brand/logo-mark | underline; border appears on scroll |
| Hero | Light white-to-grey wash with blue and violet accents; 6/6 split, left aligned; H1 (second line gradient), lead, two buttons; rounded illustration frame | hero/ai-neural-network | entrance, text reveal, one float |
| About | 5/7 split, short story | about/software-engineering | scroll reveal |
| Founder | Portrait 4:5 beside name, role, short bio (needed from you) | about/founder-portrait | none |
| Services | Two large features (web, software), then 3-up grid; the existing 8 services, each with plain outcome copy | services/* for matching topics; icon-only for Digital Consulting | stagger, image hover |
| Technology | Wrapped static logo grid with names; replaces moving strip | technology/*; AWS and OpenAI as text | none |
| Projects | Alternating rows with status badge (In development, Template, Student package) | projects/project-showcase, captioned "Illustration" | image hover |
| Why choose us | Four plain statements in a 2x2 list, no cards | none | reveal |
| Process | Five numbered steps, vertical on mobile, horizontal line on desktop | none | timeline progress |
| Pricing | Three columns, existing names, prices and "Starting from"; popular one gets a gold top rule | none | WhatsApp links as today |
| Academic | Lead with mentoring; categories, inclusions, domains as compact lists | project-development, student-programming, students-main | reveal |
| Careers | Single panel; live /jobs roles if any, else current text | none | hover |
| Blog | Hidden until a published post exists; then 3 text-led cards | post images from API | hover |
| Contact | 7/5 form and direct channels; labels above fields; field-level errors | contact/digital-communication | sending, waking-server, success and error states |
| Footer | Ink; four link columns, contact, legal; full name once | logo mark on white chip | link underline |

Services used only if you add them: mobile, AI, chatbot, automation, cloud, UI/UX and API art. Chatbot and API are not among the 8 showcased services, so place them on detail pages rather than adding offers.

## 6. Asset notes
- Stock sites (Unsplash, Pexels) could not be reached for download, so all 15 section visuals are original illustrations. No third-party photos.
- Full list: `image-manifest.csv`.
- Founder photo is your supplied file, resized and cropped only.
- Student images: I could not verify their origin and they look possibly AI-generated. Confirm, never caption them as your students, and avoid enlarging them (small sources).
- Logo mark and full logo had white removed; check edges. On dark backgrounds use a white chip until a reversed vector logo exists.
- Technology logos are trademarks; show them only for technology you really use, with no partnership implication.
