# reminiscent

A personalised bio-link profile platform built with Node.js + Express.

## Features

- Custom profile pages with full colour/background customisation
- Social media and custom link management
- Badge system with admin-controlled assignment
- Profile view analytics
- Dark/light mode
- Search overlay (Ctrl+K)
- Admin panel for user management
- Premium tier system
- JWT authentication with bcrypt password hashing
- File upload for avatars

## Quick Start

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env
# Edit .env and set JWT_SECRET

# Start server
npm start
```

Server runs on http://localhost:3000

## Vercel Deployment

1. Push to GitHub
2. Import project in Vercel
3. Add environment variable: `JWT_SECRET` = a long random string
4. Deploy

## Project Structure

```
├── serve.js          # Main Express server (all API routes)
├── package.json
├── vercel.json       # Vercel deployment config
├── .env.example      # Environment variable template
├── data/
│   ├── users.json    # Auth data (hashed passwords)
│   ├── profiles.json # Profile data
│   ├── premium_log.json
│   └── uploads/      # Avatar images
└── public/
    ├── index.html    # Landing page
    ├── login.html
    ├── signup.html
    ├── dashboard.html
    ├── customize.html
    ├── links.html
    ├── badges.html
    ├── premium.html
    ├── admin.html
    ├── profile.html  # Public profile (served for /:username)
    ├── css/
    │   ├── style.css     # Design system (variables, components, toast, search)
    │   ├── auth.css
    │   ├── dashboard.css
    │   ├── customize.css
    │   ├── links.css
    │   ├── badges.css
    │   ├── admin.css
    │   ├── landing.css
    │   └── layouts.css   # Public profile page
    └── js/
        ├── auth.js       # Shared: auth helpers, sidebar, toast, search, dark mode
        ├── dashboard.js
        ├── customize.js
        ├── links.js
        ├── profile.js    # Public profile renderer
        └── main.js       # Landing page
```

## API Routes

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | /api/auth/register | — | Register new user |
| POST | /api/auth/login | — | Login |
| GET | /api/profile/me | JWT | Get own profile |
| PUT | /api/profile/me | JWT | Update own profile |
| POST | /api/profile/avatar | JWT | Upload avatar |
| GET | /api/profile/:username | — | Get public profile |
| GET | /api/search?q= | — | Search profiles |
| GET | /api/badges | — | Get all badge definitions |
| GET | /api/admin/stats | Admin JWT | Platform stats |
| GET | /api/admin/users | Admin JWT | All users |
| GET | /api/admin/badges | Admin JWT | All badges |
| POST | /api/admin/update-user | Admin JWT | Update user (badges, premium, admin, password) |
| GET | /api/admin/premium-log | Admin JWT | Premium change log |

## Fixes Applied (v2.0.0)

1. **FUNCTION_INVOCATION_FAILED** — Fixed syntax error in serve.js (broken spread operator)
2. **Missing admin API routes** — Added `/api/admin/stats`, `/api/admin/users`, `/api/admin/badges`, `/api/admin/update-user`, `/api/admin/premium-log`
3. **Password security** — Migrated from plaintext to bcrypt hashing; auto-migrates on first login
4. **Data architecture** — Fixed `readUsers()` to handle both object-keyed and array formats
5. **CORS** — Added proper CORS headers for all routes
6. **Search API** — Fixed `users.filter is not a function` by using profiles array
7. **JWT auth** — Consistent JWT verification across all protected routes
8. **Avatar upload** — Fixed multer configuration; updates both users.json and profiles.json
9. **vercel.json** — Fixed routing to properly serve static files and API routes
10. **Dark/light mode** — Full CSS variable system with localStorage persistence
11. **Toast notifications** — Global toast system in auth.js
12. **Search overlay** — Ctrl+K search with live results
13. **Mobile sidebar** — Hamburger menu with overlay for mobile
14. **Accessibility** — ARIA labels, roles, keyboard navigation throughout
