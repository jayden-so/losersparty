# Reminiscent

Dark, mobile-friendly bio hosting platform for [reminiscent.pw](https://reminiscent.pw).

## Hosting architecture

- Render: Node.js web service (free tier sleeps after inactivity).
- Neon: PostgreSQL database for accounts, profiles and sessions.
- Cloudinary: persistent image, GIF, video and audio media storage.

## Run locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env
npm run dev
```

Fill in `.env` with a Neon Postgres connection string, a random session secret, and Cloudinary credentials. The server creates its tables on startup.

## Included

- `index.html` — landing page.
- `login.html` — account registration and login.
- `editor.html` — profile studio; saves profile data and uploads selected media through the API.
- `profile.html` — public profile data loaded from the API.
- `server.js` — Express API, PostgreSQL accounts/profiles/sessions, password hashing, rate-limited authentication, CSRF checks, Cloudinary media uploads and admin-only user listing.
- `GET /api/health`, `/api/auth/me`, `/api/profile/:username`.
- `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/media`.
- `PUT /api/profile/me`.
- `GET /api/admin/users`.

## Deploy on Render

Create a Web Service from this GitHub repository and select branch `reminiscent-platform`. Use build command `npm install` and start command `npm start`. Add the environment variables from `.env.example` in Render's Environment settings. Set `NODE_ENV=production`, `DATABASE_URL`, `SESSION_SECRET`, and the three Cloudinary credentials. Connect the custom domain after the Render service is healthy and follow Render's DNS instructions.

Use a Neon pooled or direct Postgres connection string with SSL enabled. Cloudinary credentials must remain server-side and must never be placed in browser JavaScript.

## Important free-tier notes

Render's free web service sleeps after 15 minutes without traffic and its filesystem is ephemeral. This app stores database data in Neon and media in Cloudinary so profile data and uploads are not kept on Render's local disk. Neon and Cloudinary have usage limits; check their current dashboards. Free hosting is suitable for testing and a small hobby launch, not guaranteed production uptime.

## Admin setup

New registrations are regular users. To promote your own account to admin after creating it, run this SQL in the Neon SQL Editor, replacing the username with your exact account name:

```sql
UPDATE users SET is_admin = TRUE WHERE username = 'YOUR_USERNAME';
```

Do not give admin status based only on a publicly claimable username.

## Not implemented yet

Password reset, email verification, moderation actions, profile deletion, admin management UI, custom domains per profile, and robust media cleanup are future work. Test authentication, uploads, database persistence, and custom-domain routing before inviting users.
