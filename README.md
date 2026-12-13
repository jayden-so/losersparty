# Reminiscent

A dark, mobile-friendly bio hosting platform concept for [reminiscent.pw](https://reminiscent.pw).

## Current branch

Work is being developed on `reminiscent-platform`. The existing `main` branch is left unchanged.

## Current frontend foundation

- `index.html` — responsive landing page and product introduction.
- `profile.html` — public profile layout prototype. It reads a username from the final URL path segment for visual preview.
- Existing image and audio assets are retained in the repository.

## Important: prototype status

The current pages are frontend prototypes. They do not yet provide real account registration, authentication, profile persistence, media uploads, moderation, or secure admin access. The profile page currently displays a username-derived preview only; it does not fetch a saved user profile.

## Planned platform architecture

1. Choose a backend and database for accounts and profile records.
2. Add secure registration, login, password reset, and session handling.
3. Store profile data (username, bio, avatar, banner, social links, theme, effects, and optional music).
4. Add a profile editor with server-side validation and safe media upload handling.
5. Route `reminiscent.pw/:username` to a profile lookup, with reserved paths for dashboard and administration.
6. Add private admin controls with authorization enforced on the server.
7. Configure production environment variables, database migrations, upload storage, and deployment.

Never put database credentials, API keys, or admin secrets in browser JavaScript or commit them to this repository.
