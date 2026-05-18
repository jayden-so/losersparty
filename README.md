# ✦ REMINISCENT

Elite bio hosting platform inspired by privateparty.sh. Dark aesthetic with glassmorphism, neon accents, particles, custom cursors, and full profile customization.

## Features

- **Landing Page**: privateparty.sh-style member grid with particles, custom cursor, anti-devtools overlay
- **User Profiles**: Custom avatar, banner (image/video), background music with visualizer, social links, badges, effects
- **User Dashboard**: Register/login, customize your own profile
- **Admin Panel**: Full control — add/edit/delete members, upload assets, manage badges/effects, ban users, view analytics
- **Profile Views**: Auto-tracked view counter
- **Audio Visualizer**: Animated bars on music playback
- **Anti-DevTools**: Aesthetic overlay when developer tools are detected

## Pages

| Route | Description |
|-------|-------------|
| `/` | Landing page with member grid |
| `/login` | User login |
| `/signup` | User registration |
| `/dashboard` | User profile editor |
| `/admin/login` | Admin authentication |
| `/admin` | Admin panel |
| `/:username` | Public profile page |

## Setup

```bash
cd reminiscent
npm install
npm start
# Open http://localhost:3000
```

## Admin Credentials

Default admin login (change via environment variables):
- **Username**: `admin`
- **Password**: `reminiscent_admin_2024`

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `JWT_SECRET` | (built-in) | JWT signing secret |
| `ADMIN_USER` | admin | Admin username |
| `ADMIN_PASS` | reminiscent_admin_2024 | Admin password |

## Deploy to Vercel

1. Push to GitHub
2. Import on vercel.com
3. Set environment variables: `JWT_SECRET`, `ADMIN_USER`, `ADMIN_PASS`
4. Deploy

## Domain

Configure `reminiscent.pw` in Vercel domain settings.

## Tech Stack

- Node.js + Express
- JSON file storage
- JWT authentication
- Multer file uploads
- Vanilla JS frontend
- CSS glassmorphism + animations
