# Phase 8 — Social Media Manager

## Included
- Authenticated MongoDB-backed social content CRUD API.
- Platforms: LinkedIn founder, LinkedIn company, Instagram, Facebook, YouTube and Google Business Profile.
- Idea/draft/scheduled/published/cancelled workflow.
- Scheduled date/time, hashtags, notes and published URL.
- Manual performance tracking (impressions, likes, comments, clicks).
- Dashboard counts and filters.
- Content prompt starters for Akash NextGen IT.

## Routes
- `GET /api/v1/admin/social/stats`
- `GET /api/v1/admin/social?platform=&status=`
- `POST /api/v1/admin/social`
- `PATCH /api/v1/admin/social/:id`
- `DELETE /api/v1/admin/social/:id`

All routes require an authenticated admin/editor session.

## Page
`/admin/social`

## Publishing limitations
This phase is a planner and tracker. It does not publish to social networks or claim to generate AI text. Publish manually using each platform's official interface, then record the live URL and metrics. Automatic publishing requires platform-specific app registration, permissions, token storage, review and API implementation. No passwords or platform tokens are requested by this module.

## Verification
Syntax checks were run for the new model, controller, routes and inline page JavaScript. Live MongoDB and browser/API integration tests require the project's configured environment and credentials.
