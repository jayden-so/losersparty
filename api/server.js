const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

// Simple in-memory storage
const users = {};

const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Register endpoint
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { username, email, password } = JSON.parse(body);

        // Validation
        if (!username || !email || !password) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Missing required fields' }));
          return;
        }

        if (username.length < 3) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Username must be at least 3 characters' }));
          return;
        }

        if (users[username]) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Username already exists' }));
          return;
        }

        // Create user
        users[username] = { username, email, password };
        const token = Buffer.from(`${username}:${Date.now()}`).toString('base64');

        res.writeHead(200);
        res.end(JSON.stringify({
          token,
          user: { username, email }
        }));
      } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
  }
  // Login endpoint
  else if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { login, password } = JSON.parse(body);

        if (!login || !password) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Missing required fields' }));
          return;
        }

        const user = Object.values(users).find(u => u.username === login || u.email === login);

        if (!user || user.password !== password) {
          res.writeHead(401);
          res.end(JSON.stringify({ error: 'Invalid credentials' }));
          return;
        }

        const token = Buffer.from(`${user.username}:${Date.now()}`).toString('base64');

        res.writeHead(200);
        res.end(JSON.stringify({
          token,
          user: { username: user.username, email: user.email }
        }));
      } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Server error' }));
      }
    });
  }
  else {
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
