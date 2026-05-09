const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

// Simple in-memory storage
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

// Load initial data if exists
try {
  const usersData = fs.readFileSync(path.join(__dirname, 'data', 'users.json'), 'utf8');
  users = JSON.parse(usersData);
} catch (e) {
  console.log('No initial users found');
}

try {
  const profilesData = fs.readFileSync(path.join(__dirname, 'data', 'profiles.json'), 'utf8');
  profiles = JSON.parse(profilesData);
} catch (e) {
  console.log('No initial profiles found');
}

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const publicDir = path.join(__dirname, 'public');

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // --- API Routes ---

  // Admin: Get all users
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const userList = profiles.map(p => {
      const user = Object.values(users).find(u => u.username.toLowerCase() === p.username.toLowerCase());
      return {
        username: p.username,
        email: user ? user.email : 'N/A',
        badges: p.badges || [],
        avatar: p.avatar
      };
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(userList));
    return;
  }

  // Admin: Get badge map
  if (pathname === '/api/admin/badges' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(badgeMap));
    return;
  }

  // Admin: Update badge icon
  if (pathname === '/api/admin/update-badge' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { key, icon } = JSON.parse(body);
        if (badgeMap[key]) {
          badgeMap[key].icon = icon;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        } else {
          res.writeHead(404); res.end(JSON.stringify({ error: 'Badge not found' }));
        }
      } catch (err) {
        res.writeHead(500); res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
    return;
  }

  // Admin: Update user badges
  if (pathname === '/api/admin/update-user' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { username, badges } = JSON.parse(body);
        const profile = profiles.find(p => p.username.toLowerCase() === username.toLowerCase());
        if (profile) {
          profile.badges = badges;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        } else {
          res.writeHead(404);
          res.end(JSON.stringify({ error: 'User not found' }));
        }
      } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
    return;
  }
  
  // Profile endpoint
  if (pathname.startsWith('/api/profile/') && req.method === 'GET') {
    let username = pathname.split('/').pop().toLowerCase();
    
    // Handle "me" endpoint for authenticated users
    if (username === 'me') {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
          const decoded = Buffer.from(token, 'base64').toString();
          username = decoded.split(':')[0].toLowerCase();
        } catch (e) {
          res.writeHead(401); res.end(JSON.stringify({ error: 'Invalid token' })); return;
        }
      } else {
        res.writeHead(401); res.end(JSON.stringify({ error: 'Unauthorized' })); return;
      }
    }

    const profile = profiles.find(p => p.username.toLowerCase() === username);
    
    if (profile) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(profile));
    } else {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Profile not found' }));
    }
    return;
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { username, email, password } = JSON.parse(body);
        if (!username || !email || !password) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Missing required fields' })); return;
        }
        if (username.length < 3) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Username must be at least 3 characters' })); return;
        }
        if (users[username]) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Username already exists' })); return;
        }
        users[username] = { username, email, password };
        const newProfile = {
          userId: require('crypto').randomUUID(),
          username: username,
          displayName: username,
          bio: 'Welcome to my page ✨',
          avatar: '',
          backgroundColor: '#050508',
          backgroundType: 'solid',
          accentColor: '#a855f7',
          textColor: '#ffffff',
          profileViews: 0,
          badges: ['member'],
          createdAt: new Date().toISOString(),
          settings: { showBadges: true, showViews: true, showLocation: true, autoplayMusic: true },
          glowSettings: { username: true, socials: true, badges: true },
          effects: { particles: false, glow: true, animation: 'fadeIn' }
        };
        profiles.push(newProfile);
        
        // Persist to disk
        try {
          if (!fs.existsSync(path.join(__dirname, 'data'))) fs.mkdirSync(path.join(__dirname, 'data'));
          fs.writeFileSync(path.join(__dirname, 'data', 'users.json'), JSON.stringify(users, null, 2));
          fs.writeFileSync(path.join(__dirname, 'data', 'profiles.json'), JSON.stringify(profiles, null, 2));
        } catch (e) {
          console.error('Failed to save data:', e);
        }

        const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ token, user: { username, email } }));
      } catch (err) {
        res.writeHead(500); res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
    return;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { login, password } = JSON.parse(body);
        if (!login || !password) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Missing required fields' })); return;
        }
        const user = Object.values(users).find(u => u.username === login || u.email === login);
        if (!user || user.password !== password) {
          res.writeHead(401); res.end(JSON.stringify({ error: 'Invalid credentials' })); return;
        }
        const token = Buffer.from(`${user.username}:${Date.now()}`).toString('base64');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ token, user: { username: user.username, email: user.email } }));
      } catch (err) {
        res.writeHead(500); res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
    return;
  }

  // --- Static File Serving ---
  let filePath = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);

  const isProfileRoute = pathname.split('/').length === 2 && pathname !== '/' && !pathname.includes('.');
  
  if (isProfileRoute) {
    filePath = path.join(publicDir, 'profile.html');
  } else if (!path.extname(filePath)) {
    filePath += '.html';
  }

  fs.access(filePath, fs.constants.F_OK, (err) => {
    if (err) {
      if (!pathname.startsWith('/api/') && !pathname.includes('.')) {
        filePath = path.join(publicDir, 'profile.html');
      } else {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
    }
    fs.readFile(filePath, (err2, data) => {
      if (err2) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath);
      const mime = mimeTypes[ext] || 'text/html';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(data);
    });
  });
});

const PORT = process.env.PORT || 3456;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
