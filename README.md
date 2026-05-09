# reminiscent

A bio hosting platform — gold & black theme.

## Setup

```bash
npm install
```

## Required environment variables

| Variable | Description |
|---|---|
| `TOKEN_SECRET` | Secret key for signing auth tokens (min 32 chars). **Required in production.** |
| `PORT` | Port to listen on (default: 3000) |

## Run

```bash
# Development
node api/server.js

# Or with npm
npm start
```

## Deploy to Replit

1. Create a new Replit project and upload these files.
2. Set `TOKEN_SECRET` in Replit Secrets (a long random string).
3. Click Run.

## Structure

```
reminiscent/
├── api/
│   └── server.js          # Express backend (auth, profile, uploads)
├── public/
│   ├── css/style.css      # Main stylesheet (gold/black theme)
│   ├── js/
│   │   ├── auth.js        # Token helpers
│   │   ├── dashboard.js   # Dashboard / account settings
│   │   └── profile.js     # Public profile rendering
│   ├── index.html         # Landing page
│   ├── login.html
│   ├── signup.html
│   ├── dashboard.html
│   ├── customize.html
│   ├── links.html
│   ├── premium.html
│   ├── badges.html
│   ├── image-host.html
│   └── profile.html       # Public profile template
├── data/
│   ├── users.json         # Created automatically
│   ├── profiles.json      # Created automatically
│   └── uploads/           # Uploaded files
└── package.json
```
