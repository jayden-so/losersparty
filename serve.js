const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Simple in-memory storage
let users = {};
let profiles = [];
let badgeMap = {
  'owner': { icon: 'https://cdn.discordapp.com/emojis/1491679949852119050.webp?size=32', title: 'Owner', desc: 'Founder & Owner of Reminiscent', class: 'badge-owner' },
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

// Ensure directories exist
const dataDir = path.join(__dirname, 'data');
const publicDir = path.join(__dirname, 'public');
const uploadsDir = path.join(publicDir, 'uploads');

[dataDir, publicDir, uploadsDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Load initial data
try {
  if (fs.existsSync(path.join(dataDir, 'users.json'))) {
    users = JSON.parse(fs.readFileSync(path.join(dataDir, 'users.json'), 'utf8'));
  }
  if (fs.existsSync(path.join(dataDir, 'profiles.json'))) {
    profiles = JSON.parse(fs.readFileSync(path.join(dataDir, 'profiles.json'), 'utf8'));
  }
} catch (e) {}

const mimeTypes = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
};

const server = http.createServer((req, res) => {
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

  // --- API Routes ---

  // Upload Endpoint (REWRITTEN FOR BINARY SAFETY)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const username = getAuthUser();
    if (!username) return sendJSON({ error: 'Unauthorized' }, 401);

    const contentType = req.headers['content-type'] || '';
    
    // 1. JSON Base64 Upload (Most reliable for Vercel/Simple Servers)
    if (contentType.includes('application/json')) {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try {
          const { file, name } = JSON.parse(body);
          if (!file || !file.includes('base64,')) throw new Error('Invalid format');
          
          const parts = file.split('base64,');
          const buffer = Buffer.from(parts[1], 'base64');
          const ext = path.extname(name || 'upload.png').toLowerCase();
          const filename = `${crypto.randomUUID()}${ext}`;
          
          try {
            fs.writeFileSync(path.join(uploadsDir, filename), buffer);
            return sendJSON({ url: `/uploads/${filename}` });
          } catch (fsErr) {
            return sendJSON({ url: file }); // Fallback to data URL
          }
        } catch (e) { return sendJSON({ error: 'Upload failed' }, 400); }
      });
      return;
    }

    // 2. Multipart Upload (Binary Safe)
    if (contentType.includes('multipart/form-data')) {
      const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/);
      const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : null;
      if (!boundary) return sendJSON({ error: 'No boundary' }, 400);

      let chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        try {
          const buffer = Buffer.concat(chunks);
          const boundaryBuf = Buffer.from('--' + boundary);
          
          // Find start of file part
          let pos = buffer.indexOf(boundaryBuf);
          while (pos !== -1) {
            let endPos = buffer.indexOf(boundaryBuf, pos + boundaryBuf.length);
            if (endPos === -1) break;
            
            const part = buffer.slice(pos, endPos);
            const headerEnd = part.indexOf('\r\n\r\n');
            if (headerEnd !== -1) {
              const header = part.slice(0, headerEnd).toString();
              const filenameMatch = header.match(/filename="(.+?)"/);
              
              if (filenameMatch) {
                const ext = path.extname(filenameMatch[1]).toLowerCase();
                const filename = `${crypto.randomUUID()}${ext}`;
                const fileData = part.slice(headerEnd + 4, part.length - 2); // -2 for \r\n

                try {
                  fs.writeFileSync(path.join(uploadsDir, filename), fileData);
                  return sendJSON({ url: `/uploads/${filename}` });
                } catch (fsErr) {
                  const mime = mimeTypes[ext] || 'image/png';
                  return sendJSON({ url: `data:${mime};base64,${fileData.toString('base64')}` });
                }
              }
            }
            pos = endPos;
          }
          sendJSON({ error: 'No file found' }, 400);
        } catch (e) { sendJSON({ error: 'Parsing failed' }, 500); }
      });
      return;
    }
    
    return sendJSON({ error: 'Invalid type' }, 400);
  }

  // Profile PUT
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
          try { fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify(profiles, null, 2)); } catch(e) {}
          return sendJSON({ success: true, profile: profiles[idx] });
        }
        sendJSON({ error: 'Not found' }, 404);
      } catch (e) { sendJSON({ error: 'Invalid JSON' }, 400); }
    });
    return;
  }

  // Profile GET
  if (pathname.startsWith('/api/profile/') && req.method === 'GET') {
    let user = pathname.split('/').pop().toLowerCase();
    if (user === 'me') user = getAuthUser();
    if (!user) return sendJSON({ error: 'Unauthorized' }, 401);
    const profile = profiles.find(p => p.username.toLowerCase() === user);
    if (profile) return sendJSON(profile);
    sendJSON({ error: 'Not found' }, 404);
    return;
  }

  // Admin Routes
  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const list = profiles.map(p => ({
      username: p.username,
      email: users[p.username.toLowerCase()]?.email || 'N/A',
      badges: p.badges || [],
      avatar: p.avatar
    }));
    return sendJSON(list);
  }

  if (pathname === '/api/admin/badges' && req.method === 'GET') return sendJSON(badgeMap);

  if (pathname === '/api/admin/update-badge' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { key, icon } = JSON.parse(body);
        if (badgeMap[key]) {
          badgeMap[key].icon = icon;
          return sendJSON({ success: true });
        }
        sendJSON({ error: 'Badge not found' }, 404);
      } catch (e) { sendJSON({ error: 'Error' }, 500); }
    });
    return;
  }

  if (pathname === '/api/admin/update-user' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, badges } = JSON.parse(body);
        const p = profiles.find(pr => pr.username.toLowerCase() === username.toLowerCase());
        if (p) {
          p.badges = badges;
          try { fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify(profiles, null, 2)); } catch(e) {}
          return sendJSON({ success: true });
        }
        sendJSON({ error: 'Not found' }, 404);
      } catch (e) { sendJSON({ error: 'Error' }, 500); }
    });
    return;
  }

  // Auth Routes
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, email, password } = JSON.parse(body);
        const low = username.toLowerCase();
        if (users[low]) return sendJSON({ error: 'Username exists' }, 400);
        users[low] = { username, email, password };
        const prof = {
          userId: crypto.randomUUID(), username: low, displayName: username,
          bio: 'Welcome ✨', avatar: '', backgroundColor: '#050508',
          accentColor: '#a855f7', textColor: '#ffffff', profileViews: 0,
          badges: ['member'], createdAt: new Date().toISOString(),
          settings: { showBadges: true, showViews: true, showLocation: true, autoplayMusic: true },
          glowSettings: { username: true, socials: true, badges: true }
        };
        profiles.push(prof);
        try {
          fs.writeFileSync(path.join(dataDir, 'users.json'), JSON.stringify(users, null, 2));
          fs.writeFileSync(path.join(dataDir, 'profiles.json'), JSON.stringify(profiles, null, 2));
        } catch(e) {}
        const token = Buffer.from(`${low}:${Date.now()}`).toString('base64');
        return sendJSON({ token, user: { username: low, email } });
      } catch (e) { sendJSON({ error: 'Error' }, 500); }
    });
    return;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { login, password } = JSON.parse(body);
        const user = Object.values(users).find(u => u.username.toLowerCase() === login.toLowerCase() || u.email.toLowerCase() === login.toLowerCase());
        if (!user || user.password !== password) return sendJSON({ error: 'Invalid' }, 401);
        const token = Buffer.from(`${user.username.toLowerCase()}:${Date.now()}`).toString('base64');
        return sendJSON({ token, user: { username: user.username, email: user.email } });
      } catch (e) { sendJSON({ error: 'Error' }, 500); }
    });
    return;
  }

  // Static Serving
  let filePath = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);
  if (!path.extname(filePath)) {
    const htmlPath = filePath + '.html';
    if (fs.existsSync(htmlPath)) filePath = htmlPath;
    else if (!pathname.startsWith('/api/')) filePath = path.join(publicDir, 'profile.html');
  }

  fs.access(filePath, fs.constants.F_OK, (err) => {
    if (err) return sendJSON({ error: 'Not found' }, 404);
    fs.readFile(filePath, (err2, data) => {
      if (err2) return sendJSON({ error: 'Error' }, 500);
      const ext = path.extname(filePath);
      const mime = mimeTypes[ext] || 'text/html';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(data);
    });
  });
});

const PORT = process.env.PORT || 3456;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
