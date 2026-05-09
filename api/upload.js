const crypto = require('crypto');

module.exports = async (req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    // Basic auth check (Vercel serverless functions are stateless, so we check token here)
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Process the JSON body
    // Vercel automatically parses JSON bodies for us
    const { file, name } = req.body;
    
    if (!file || !file.includes('base64,')) {
      res.status(400).json({ error: 'Invalid file format. Please use Base64.' });
      return;
    }

    // Return the data URL directly (Bulletproof for Vercel's read-only filesystem)
    res.status(200).json({ 
      url: file,
      name: name || 'upload.png'
    });

  } catch (error) {
    console.error('Upload Error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
