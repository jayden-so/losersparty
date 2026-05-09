# ✦ Reminiscent

A modern bio hosting platform inspired by guns.lol. Create your personalized profile page with background music, social links, custom themes, and visual effects.

## Features

- **User Authentication** - Sign up & login with JWT-based auth
- **Customizable Profiles** - Each user gets `yoursite.com/username`
- **Background Music** - Upload or link MP3 files that play on your page
- **Social Links** - Discord, Twitter, Instagram, YouTube, TikTok, Spotify, GitHub, and more
- **Custom Themes** - Gradients, solid colors, or background images
- **Visual Effects** - Floating particles, glow effects, smooth animations
- **Profile Views** - Built-in view counter
- **Custom Links** - Add unlimited button links to your page
- **Live Preview** - See changes in real-time while editing
- **Dark Aesthetic** - Modern dark UI with glowing accents

## Tech Stack

- **Frontend**: Vanilla HTML/CSS/JS
- **Backend**: Node.js + Express
- **Auth**: JWT (JSON Web Tokens) + bcrypt
- **Storage**: JSON file-based (portable, no database needed)
- **Deployment**: Vercel-ready with `vercel.json`

## Project Structure

```
reminiscent/
├── api/
│   └── server.js          # Express backend (auth, profile, uploads)
├── public/
│   ├── css/
│   │   └── style.css      # Main stylesheet
│   ├── js/
│   │   ├── auth.js        # Auth utilities
│   │   ├── dashboard.js   # Dashboard logic
│   │   └── profile.js     # Public profile rendering
│   ├── assets/            # Static assets
│   ├── index.html         # Landing page
│   ├── login.html         # Login page
│   ├── signup.html        # Signup page
│   ├── dashboard.html     # Profile editor
│   └── profile.html       # Public profile template
├── data/                  # JSON storage & uploads
│   ├── users.json
│   ├── profiles.json
│   └── uploads/
├── package.json
├── vercel.json            # Vercel deployment config
└── README.md
```

## Local Development

### Prerequisites
- Node.js 18+
- npm

### Setup

```bash
# Clone or extract the project
cd reminiscent

# Install dependencies
npm install

# Start the server
npm start
```

The app will be running at `http://localhost:3000`

### Environment Variables (Optional)

```env
PORT=3000
JWT_SECRET=your-secret-key-here
```

## Deploy to Vercel

### Option 1: Vercel CLI

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel
```

### Option 2: GitHub Integration

1. Push this project to a GitHub repository
2. Go to [vercel.com](https://vercel.com)
3. Import the repository
4. Set environment variable: `JWT_SECRET=your-secret-key`
5. Deploy

### Important Notes for Vercel

- The JSON file storage works for demos but resets on each deployment
- For production, consider using Vercel KV, MongoDB Atlas, or another database
- Set `JWT_SECRET` in your Vercel environment variables for security
- File uploads will not persist on Vercel's serverless functions (use Cloudinary, S3, etc. for production)

## API Endpoints

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/auth/register` | Create account | No |
| POST | `/api/auth/login` | Login | No |
| GET | `/api/profile/me` | Get own profile | Yes |
| PUT | `/api/profile/me` | Update profile | Yes |
| POST | `/api/upload` | Upload file | Yes |
| GET | `/api/profile/:username` | Get public profile | No |

## Usage

1. Visit the homepage and click "Get Started"
2. Create an account with a username
3. You'll be redirected to the dashboard
4. Customize your profile:
   - Add a display name and bio
   - Upload an avatar
   - Choose a background theme
   - Add social media links
   - Upload background music
   - Add custom link buttons
5. Click "Save Changes"
6. Visit `yoursite.com/yourusername` to see your live page

## License

MIT
