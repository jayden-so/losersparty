const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ================= STORAGE =================

let users = {};
let profiles = [];

let badgeMap = {
  owner: {
    icon: 'https://cdn.discordapp.com/emojis/1491679949852119050.webp?size=32',
    title: 'Owner',
    desc: 'Founder & Owner',
    class: 'badge-owner'
  }
};

// ================= PATHS =================

const dataDir = path.join(__dirname, 'data');
const publicDir = path.join(__dirname, 'public');
const uploadsDir = path.join(publicDir, 'uploads');

[dataDir, publicDir, uploadsDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// ================= LOAD DATA =================

try {

  const usersPath =
    path.join(dataDir, 'users.json');

  const profilesPath =
    path.join(dataDir, 'profiles.json');

  if (fs.existsSync(usersPath)) {
    users = JSON.parse(
      fs.readFileSync(usersPath, 'utf8')
    );
  }

  if (fs.existsSync(profilesPath)) {
    profiles = JSON.parse(
      fs.readFileSync(profilesPath, 'utf8')
    );
  }

} catch (err) {
  console.error(err);
}

// ================= MIME TYPES =================

const mimeTypes = {

  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',

  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',

  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',

  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4'
};

// ================= SERVER =================

const server = http.createServer((req, res) => {

  // ================= CORS =================

  res.setHeader(
    'Access-Control-Allow-Origin',
    '*'
  );

  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, DELETE, OPTIONS'
  );

  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization'
  );

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // ================= HELPERS =================

  const parsedUrl =
    url.parse(req.url, true);

  const pathname =
    parsedUrl.pathname;

  const sendJSON = (
    data,
    status = 200
  ) => {

    res.writeHead(status, {
      'Content-Type': 'application/json'
    });

    res.end(JSON.stringify(data));
  };

  const getAuthUser = () => {

    try {

      const auth =
        req.headers['authorization'];

      if (
        auth &&
        auth.startsWith('Bearer ')
      ) {

        const token =
          auth.split(' ')[1];

        const decoded =
          Buffer
            .from(token, 'base64')
            .toString();

        const username =
          decoded
            .split(':')[0]
            .toLowerCase();

        if (users[username]) {
          return username;
        }
      }

    } catch (err) {}

    return null;
  };

  // =====================================================
  // UPLOAD ENDPOINT
  // =====================================================

  if (
    pathname === '/api/upload' &&
    req.method === 'POST'
  ) {

    const username =
      getAuthUser();

    if (!username) {

      return sendJSON(
        { error: 'Unauthorized' },
        401
      );
    }

    let body = '';

    req.on('data', chunk => {

      body += chunk;

      // 15MB limit
      if (
        body.length >
        15 * 1024 * 1024
      ) {

        req.destroy();

        return sendJSON({
          error: 'File too large'
        }, 413);
      }
    });

    req.on('end', () => {

      try {

        const parsed =
          JSON.parse(body);

        const file =
          parsed.file;

        const name =
          parsed.name;

        if (
          !file ||
          !file.includes('base64,')
        ) {

          return sendJSON({
            error: 'Invalid file'
          }, 400);
        }

        // ================= EXTENSION =================

        const ext =
          path
            .extname(
              name || 'upload.png'
            )
            .toLowerCase();

        const allowed = [

          '.png',
          '.jpg',
          '.jpeg',
          '.gif',
          '.webp',

          '.mp4',
          '.webm',
          '.mov',

          '.mp3',
          '.wav',
          '.ogg',
          '.m4a'
        ];

        if (
          !allowed.includes(ext)
        ) {

          return sendJSON({
            error:
              'Unsupported file type'
          }, 400);
        }

        // ================= BUFFER =================

        const base64 =
          file.split('base64,')[1];

        const buffer =
          Buffer.from(
            base64,
            'base64'
          );

        const filename =
          `${crypto.randomUUID()}${ext}`;

        const savePath =
          path.join(
            uploadsDir,
            filename
          );

        // ================= SAVE =================

        fs.writeFileSync(
          savePath,
          buffer
        );

        return sendJSON({
          success: true,
          url: `/uploads/${filename}`
        });

      } catch (err) {

        console.error(
          'UPLOAD ERROR:',
          err
        );

        return sendJSON({
          error: 'Upload failed'
        }, 500);
      }
    });

    return;
  }

  // =====================================================
  // PROFILE GET
  // =====================================================

  if (
    pathname.startsWith('/api/profile/') &&
    req.method === 'GET'
  ) {

    let user =
      pathname
        .split('/')
        .pop()
        .toLowerCase();

    if (user === 'me') {
      user = getAuthUser();
    }

    if (!user) {

      return sendJSON(
        { error: 'Unauthorized' },
        401
      );
    }

    const profile =
      profiles.find(
        p =>
          p.username.toLowerCase() ===
          user
      );

    if (!profile) {

      return sendJSON(
        { error: 'Not found' },
        404
      );
    }

    return sendJSON(profile);
  }

  // =====================================================
  // PROFILE UPDATE
  // =====================================================

  if (
    pathname === '/api/profile/me' &&
    req.method === 'PUT'
  ) {

    const username =
      getAuthUser();

    if (!username) {

      return sendJSON(
        { error: 'Unauthorized' },
        401
      );
    }

    let body = '';

    req.on('data', chunk => {
      body += chunk;
    });

    req.on('end', () => {

      try {

        const updateData =
          JSON.parse(body);

        const index =
          profiles.findIndex(
            p =>
              p.username.toLowerCase() ===
              username
          );

        if (index === -1) {

          return sendJSON(
            { error: 'Profile not found' },
            404
          );
        }

        profiles[index] = {
          ...profiles[index],
          ...updateData
        };

        fs.writeFileSync(
          path.join(
            dataDir,
            'profiles.json'
          ),
          JSON.stringify(
            profiles,
            null,
            2
          )
        );

        return sendJSON({
          success: true,
          profile: profiles[index]
        });

      } catch (err) {

        return sendJSON({
          error: 'Invalid JSON'
        }, 400);
      }
    });

    return;
  }

  // =====================================================
  // REGISTER
  // =====================================================

  if (
    pathname === '/api/auth/register' &&
    req.method === 'POST'
  ) {

    let body = '';

    req.on('data', chunk => {
      body += chunk;
    });

    req.on('end', () => {

      try {

        const {
          username,
          email,
          password
        } = JSON.parse(body);

        const low =
          username.toLowerCase();

        if (users[low]) {

          return sendJSON({
            error: 'Username exists'
          }, 400);
        }

        users[low] = {
          username: low,
          email,
          password
        };

        const profile = {

          username: low,

          displayName: username,

          bio: 'Welcome ✨',

          avatar: '',

          backgroundImage: '',

          accentColor: '#a855f7',

          textColor: '#ffffff',

          badges: ['member']
        };

        profiles.push(profile);

        fs.writeFileSync(
          path.join(
            dataDir,
            'users.json'
          ),
          JSON.stringify(
            users,
            null,
            2
          )
        );

        fs.writeFileSync(
          path.join(
            dataDir,
            'profiles.json'
          ),
          JSON.stringify(
            profiles,
            null,
            2
          )
        );

        const token =
          Buffer
            .from(
              `${low}:${Date.now()}`
            )
            .toString('base64');

        return sendJSON({
          token,
          user: {
            username: low,
            email
          }
        });

      } catch (err) {

        return sendJSON({
          error: 'Registration failed'
        }, 500);
      }
    });

    return;
  }

  // =====================================================
  // LOGIN
  // =====================================================

  if (
    pathname === '/api/auth/login' &&
    req.method === 'POST'
  ) {

    let body = '';

    req.on('data', chunk => {
      body += chunk;
    });

    req.on('end', () => {

      try {

        const {
          login,
          password
        } = JSON.parse(body);

        const user =
          Object.values(users)
            .find(
              u =>
                u.username.toLowerCase() ===
                login.toLowerCase() ||

                u.email.toLowerCase() ===
                login.toLowerCase()
            );

        if (
          !user ||
          user.password !== password
        ) {

          return sendJSON({
            error: 'Invalid login'
          }, 401);
        }

        const token =
          Buffer
            .from(
              `${user.username}:${Date.now()}`
            )
            .toString('base64');

        return sendJSON({
          token,
          user: {
            username: user.username,
            email: user.email
          }
        });

      } catch (err) {

        return sendJSON({
          error: 'Login failed'
        }, 500);
      }
    });

    return;
  }

  // =====================================================
  // STATIC FILES
  // =====================================================

  let filePath =
    path.join(
      publicDir,
      pathname === '/'
        ? 'index.html'
        : pathname
    );

  if (!path.extname(filePath)) {

    const htmlPath =
      filePath + '.html';

    if (fs.existsSync(htmlPath)) {

      filePath = htmlPath;

    } else {

      filePath =
        path.join(
          publicDir,
          'profile.html'
        );
    }
  }

  fs.readFile(
    filePath,
    (err, data) => {

      if (err) {

        return sendJSON(
          { error: 'Not found' },
          404
        );
      }

      const ext =
        path.extname(filePath);

      const mime =
        mimeTypes[ext] ||
        'text/html';

      res.writeHead(200, {
        'Content-Type': mime
      });

      res.end(data);
    }
  );
});

// ================= START =================

const PORT =
  process.env.PORT || 3456;

server.listen(PORT, () => {

  console.log(
    `Server running on port ${PORT}`
  );
});
