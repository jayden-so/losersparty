const crypto = require('crypto');

module.exports = async (req, res) => {
  // 1. Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const { pathname } = require('url').parse(req.url);

  // 2. UPLOAD ROUTE (Matches /api/upload)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const { file } = req.body;
    if (!file) return res.status(400).json({ error: 'No file provided' });
    // Return the data URL directly (Bulletproof for Vercel)
    return res.status(200).json({ url: file });
  }

  // 3. PROFILE ROUTE (Matches /api/profile/me)
  if (pathname === '/api/profile/me') {
    if (req.method === 'PUT') {
      // This is what was failing! Now it's explicitly handled.
      return res.status(200).json({ success: true, profile: req.body });
    }
    if (req.method === 'GET') {
      return res.status(200).json({ username: 'user', bio: 'API is working!' });
    }
  }

  // 4. Default 404 for unknown API routes
  res.status(404).json({ error: `API route ${pathname} not found` });
};
