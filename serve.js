const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

try {
  const usersData = fs.readFileSync(path.join(dataDir, 'users.json'), 'utf8');
  users = JSON.parse(usersData);
} catch (e) {
  console.log('No initial users found');
}

try {
  const profilesData = fs.readFileSync(path.join(dataDir, 'profiles.json'), 'utf8');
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
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

const publicDir = path.join(__dirname, 'public');
const uploadsDir = path.join(publicDir, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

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

  // --- Helper: Get Auth User ---
  const getAuthUser = () => {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = Buffer.from(token, 'base64').toString();
        const username = decoded.split(':')[0].toLowerCase();
        return users[username] ? username : null;
      } catch (e) { return null; }
    }
    return null;
  };

  // --- API Routes ---
  
  // Upload Endpoint
  if (pathname === '/api/upload' && req.method === 'POST') {
    const username = getAuthUser();
    if (!username) {
      res.writeHead(401); res.end(JSON.stringify({ error: 'Unauthorized' })); return;
    }

    let body = [];
    req.on('data', chunk => body.push(chunk));
    req.on('end', () => {
      const buffer = Buffer.concat(body);
      const boundary = req.headers['content-type'].split('boundary=')[1];
      if (!boundary) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'No boundary found' })); return;
      }

      // Very simple multipart parser for this specific use case
      const parts = buffer.toString('binary').split('--' + boundary);
      for (let part of parts) {
        if (part.includes('filename=')) {
          const filenameMatch = part.match(/filename="(.+?)"/);
          const contentTypeMatch = part.match(/Content-Type: (.+?)\r\n/);
          
          if (filenameMatch) {
            const originalName = filenameMatch[1];
            const ext = path.extname(originalName).toLowerCase();
            const newFilename = `${crypto.randomUUID()}${ext}`;
            const filePath = path.join(uploadsDir, newFilename);
            
            // Extract the actual file data
            const headerEnd = part.indexOf('\r\n\r\n') + 4;
            const fileData = part.slice(headerEnd, part.lastIndexOf('\r\n'));
            
            fs.writeFileSync(filePath, fileData, 'binary');
            
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ url: `/uploads/${newFilename}` }));
            return;
          }
        }
      }
      res.writeHead(400); res.end(JSON.stringify({ error: 'No file uploaded' }));
    });
    return;
  }

  // Update Profile
  if (pathname === '/api/profile/me' && req.method === 'PUT') {
    const username = getAuthUser();
    if (!username) {
      res.writeHead(401); res.end(JSON.stringify({ error: 'Unauthorized' })); return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const updateData = JSON.parse(body);
        const profileIndex = profiles.findIndex(p => p.username.toLowerCase() === username);
        
        if (profileIndex !== -1) {
          // Merge existing profile with new data
          profiles[profileIndex] = { ...profiles[profileIndex], ...updateData, username: username }; // Ensure username doesn't change
          
          // Persist
          fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify(profiles, null, 2));
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, profile: profiles[profileIndex] }));
        } else {
          res.writeHead(404); res.end(JSON.stringify({ error: 'Profile not found' }));
        }
      } catch (err) {
        res.writeHead(500); res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
    return;
  }

  // Get Profile
  if (pathname.startsWith('/api/profile/') && req.method === 'GET') {
    let username = pathname.split('/').pop().toLowerCase();
    
    if (username === 'me') {
      username = getAuthUser();
      if (!username) {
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

  // Admin Routes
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

  if (pathname === '/api/admin/badges' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(badgeMap));
    return;
  }

  // Auth Routes
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { username, email, password } = JSON.parse(body);
        if (!username || !email || !password) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Missing required fields' })); return;
        }
        const lowerUsername = username.toLowerCase();
        if (users[lowerUsername]) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Username already exists' })); return;
        }
        users[lowerUsername] = { username, email, password };
        const newProfile = {
          userId: crypto.randomUUID(),
          username: lowerUsername,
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
        
        fs.writeFileSync(path.join(dataDir, 'users.json'), JSON.stringify(users, null, 2));
        fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify(profiles, null, 2));

        const token = Buffer.from(`${lowerUsername}:${Date.now()}`).toString('base64');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ token, user: { username: lowerUsername, email } }));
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
        const user = Object.values(users).find(u => u.username.toLowerCase() === login.toLowerCase() || u.email.toLowerCase() === login.toLowerCase());
        if (!user || user.password !== password) {
          res.writeHead(401); res.end(JSON.stringify({ error: 'Invalid credentials' })); return;
        }
        const token = Buffer.from(`${user.username.toLowerCase()}:${Date.now()}`).toString('base64');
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
  
  if (!path.extname(filePath)) {
    const htmlPath = filePath + '.html';
    if (fs.existsSync(htmlPath)) {
      filePath = htmlPath;
    } else if (!pathname.startsWith('/api/')) {
      filePath = path.join(publicDir, 'profile.html');
    }
  }

  fs.access(filePath, fs.constants.F_OK, (err) => {
    if (err) {
      res.writeHead(404); res.end('Not found'); return;
    }
    fs.readFile(filePath, (err2, data) => {
      if (err2) {
        res.writeHead(404); res.end('Not found'); return;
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
