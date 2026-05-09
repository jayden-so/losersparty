const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// --- DATA PERSISTENCE (Vercel is read-only, so we use memory + fallback) ---
let users = {};
let profiles = [];
let badgeMap = {
  'owner': { icon: '👑', title: 'Owner', desc: 'Founder & Owner of Reminiscent', class: 'badge-owner' },
  'admin': { icon: '🛡️', title: 'Admin', desc: 'Platform Administrator', class: 'badge-admin' },
  'verified': { icon: '✅', title: 'Verified', desc: 'Verified User', class: 'badge-verified' },
  'premium': { icon: '💎', title: 'Premium', desc: 'Premium Subscriber', class: 'badge-premium' },
  'developer': { icon: '👨‍💻', title: 'Developer', desc: 'Platform Developer', class: 'badge-dev' },
  'booster': { icon: '🚀', title: 'Server Booster', desc: 'Server Booster', class: 'badge-booster' },
  'member': { icon: '👤', title: 'Member', desc: 'Community Member', class: 'badge-member' },
  'popular': { icon: '🔥', title: 'Popular', desc: 'Highly Viewed Profile', class: 'badge-popular' },
  'og': { icon: '🌟', title: 'OG', desc: 'Original Member', class: 'badge-og' },
  'artist': { icon: '🎨', title: 'Artist', desc: 'Community Artist', class: 'badge-artist' },
  'donator': { icon: '💰', title: 'Donator', desc: 'Platform Supporter', class: 'badge-donator' }
};

// Try to load from data files if they exist (works locally, read-only on Vercel)
try {
  const usersPath = path.join(process.cwd(), 'data', 'users.json');
  const profilesPath = path.join(process.cwd(), 'data', 'profiles.json');
  if (fs.existsSync(usersPath)) users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
  if (fs.existsSync(profilesPath)) profiles = JSON.parse(fs.readFileSync(profilesPath, 'utf8'));
} catch (e) {}

module.exports = (req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  const sendJSON = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };

  const getAuthUser = () => {
    try {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        const decoded = Buffer.from(token, 'base64').toString();
        const username = decoded.split(':')[0].toLowerCase();
        return users[username] ? username : null;
      }
    } catch (e) {}
    return null;
  };

  // --- API ROUTES ---

  // 1. UPLOAD (JSON BASE64 METHOD - Bulletproof for Vercel)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const username = getAuthUser();
    if (!username) return sendJSON({ error: 'Unauthorized' }, 401);

    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { file, name } = JSON.parse(body);
        if (!file || !file.includes('base64,')) {
          return sendJSON({ error: 'Invalid file format. Use Base64.' }, 400);
        }
        
        // On Vercel, we can't reliably save to /public/uploads
        // So we return the data URL directly. This ensures it WORKS everywhere.
        return sendJSON({ url: file }); 
      } catch (e) {
        return sendJSON({ error: 'Upload failed: ' + e.message }, 400);
      }
    });
    return;
  }

  // 2. PROFILE UPDATE
  if (pathname === '/api/profile/me' && req.method === 'PUT') {
    const username = getAuthUser();
    if (!username) return sendJSON({ error: 'Unauthorized' }, 401);

    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const updateData = JSON.parse(body);
        const idx = profiles.findIndex(p => p.username.toLowerCase() === username);
        if (idx !== -1) {
          profiles[idx] = { ...profiles[idx], ...updateData, username: username };
          return sendJSON({ success: true, profile: profiles[idx] });
        }
        sendJSON({ error: 'Profile not found' }, 404);
      } catch (e) {
        sendJSON({ error: 'Invalid JSON' }, 400);
      }
    });
    return;
  }

  // 3. PROFILE GET
  if (pathname.startsWith('/api/profile/') && req.method === 'GET') {
    let user = pathname.split('/').pop().toLowerCase();
    if (user === 'me') user = getAuthUser();
    if (!user) return sendJSON({ error: 'Unauthorized' }, 401);
    
    const profile = profiles.find(p => p.username.toLowerCase() === user);
    if (profile) return sendJSON(profile);
    return sendJSON({ error: 'Not found' }, 404);
  }

  // 4. AUTH: REGISTER
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, email, password } = JSON.parse(body);
        const low = username.toLowerCase();
        if (users[low]) return sendJSON({ error: 'Username already exists' }, 400);
        
        users[low] = { username, email, password };
        const newProfile = {
          username: low, displayName: username, bio: 'Welcome ✨',
          badges: ['member'], createdAt: new Date().toISOString(),
          backgroundColor: '#050508', accentColor: '#a855f7', textColor: '#ffffff'
        };
        profiles.push(newProfile);
        
        const token = Buffer.from(`${low}:${Date.now()}`).toString('base64');
        return sendJSON({ token, user: { username: low, email } });
      } catch (e) {
        sendJSON({ error: 'Registration failed' }, 500);
      }
    });
    return;
  }

  // 5. AUTH: LOGIN
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { login, password } = JSON.parse(body);
        const user = Object.values(users).find(u => 
          u.username.toLowerCase() === login.toLowerCase() || 
          u.email.toLowerCase() === login.toLowerCase()
        );
        if (!user || user.password !== password) return sendJSON({ error: 'Invalid credentials' }, 401);
        
        const token = Buffer.from(`${user.username.toLowerCase()}:${Date.now()}`).toString('base64');
        return sendJSON({ token, user: { username: user.username, email: user.email } });
      } catch (e) {
        sendJSON({ error: 'Login failed' }, 500);
      }
    });
    return;
  }

  // 6. ADMIN ROUTES
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    return sendJSON(profiles.map(p => ({
      username: p.username,
      badges: p.badges || [],
      avatar: p.avatar
    })));
  }

  if (pathname === '/api/admin/badges' && req.method === 'GET') return sendJSON(badgeMap);

  // Default 404 for other API paths
  sendJSON({ error: 'API route not found' }, 404);
};
