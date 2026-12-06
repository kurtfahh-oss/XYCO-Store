# Project memory

## Product intent & audience

- XYCO App Marketplace: production-grade Android app store with real APK upload/download flows, not a demo.
- Two-sided audience: end users (browse, search, rate, wishlist, download) and developers (publish apps, manage listings via dashboards); plus admin moderation.

## Brand personality & voice

- Branded as "XYCO STORE"; trustworthy, polished marketplace feel rather than playful/cookie-cutter.

## Visual design & UX direction

- Responsive dark/light theme support (theme toggle).
- Storefront patterns: search, category browsing, app detail pages, ratings, wishlists, user profiles, developer dashboard, admin moderation queue.
- Dashboard polish matters; moderation queue should surface only genuinely pending submissions.
- Icons via lucide-react (per `.bolt/prompt` global instructions).

## Decisions, constraints & rationale

- Firebase backend: authentication, Firestore-style data, and secure APK storage; downloads only for approved apps.
- Least-privilege security posture required; broad inherited permissions were tightened deliberately.
- Admin bootstrap: no self-serve admin signup — first admin must be assigned the admin role securely out-of-band before moderation works.
- Store intentionally starts empty until an app is uploaded and approved.
- Quality gates: type check + build must pass; lint warnings (unused imports, hook deps) resolved before completion.

## Open questions & assumptions

- Process for securely assigning the first admin role is manual/out-of-band; exact mechanism not yet defined in-app.
- Whether developer publishing requires review before listing visibility in all cases (assumed: yes, via moderation queue).
- Monetization, app versioning/updates, and user account recovery flows not yet addressed.