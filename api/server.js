const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'reminiscent_secret_key_change_in_production';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files
app.use('/css', express.static(path.join(__dirname, '../public/css')));
app.use('/js', express.static(path.join(__dirname, '../public/js')));
app.use('/assets', express.static(path.join(__dirname, '../public/assets')));
app.use('/uploads', express.static(path.join(__dirname, '../data/uploads')));

// Data storage
const DATA_DIR = path.join(__dirname, '../data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
if (!fs.existsSync(PROFILES_FILE)) fs.writeFileSync(PROFILES_FILE, '[]');

// Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname)}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg','image/png','image/gif','image/webp','audio/mpeg','audio/mp3','audio/wav','audio/ogg','image/x-icon','image/vnd.microsoft.icon'];
    cb(null, allowed.includes(file.mimetype));
  }
});

// Helpers
function readJSON(fp) { try { return JSON.parse(fs.readFileSync(fp, 'utf8')); } catch(e) { return []; } }
function writeJSON(fp, data) { fs.writeFileSync(fp, JSON.stringify(data, null, 2)); }

// Auth middleware
function auth(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch(e) { res.status(403).json({ error: 'Invalid token' }); }
}

// ============ AUTH ============
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) return res.status(400).json({ error: 'All fields required' });
    if (username.length < 3 || username.length > 20) return res.status(400).json({ error: 'Username must be 3-20 characters' });
    if (!/^[a-zA-Z0-9_]+$/.test(username)) return res.status(400).json({ error: 'Username: letters, numbers, underscores only' });
    
    const users = readJSON(USERS_FILE);
    if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) return res.status(400).json({ error: 'Username taken' });
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase())) return res.status(400).json({ error: 'Email already registered' });
    
    const hashed = await bcrypt.hash(password, 10);
    const user = { id: uuidv4(), username, email, password: hashed, createdAt: new Date().toISOString() };
    users.push(user);
    writeJSON(USERS_FILE, users);
    
    // Default profile with all new fields
    const profiles = readJSON(PROFILES_FILE);
    profiles.push({
      userId: user.id,
      username: user.username,
      displayName: user.username,
      bio: '',
      avatar: '',
      backgroundImage: '',
      backgroundColor: '#000000',
      backgroundType: 'solid',
      backgroundGradient: '',
      accentColor: '#a855f7',
      textColor: '#ffffff',
      primaryColor: '#ffffff',
      secondaryColor: '#a0a0b0',
      iconColor: '#a855f7',
      musicUrl: '',
      musicTitle: '',
      audioVolume: 50,
      location: '',
      profileOpacity: 100,
      profileBlur: 0,
      bgEffect: 'none',
      usernameEffect: 'none',
      discordPresence: 'disabled',
      gradientEnabled: true,
      customCursor: '',
      socialLinks: [],
      customLinks: [],
      profileViews: 0,
      glowSettings: { username: true, socials: true, badges: false },
      settings: {
        monochromeIcons: false,
        animatedTitle: true,
        swapColors: false,
        volumeControl: true,
        useDiscordAvatar: false,
        discordDecoration: false,
        showBadges: true,
        showViews: true,
        showLocation: true,
        autoplayMusic: true,
        cursorTrail: false,
        profileBorder: false
      },
      effects: { particles: false, glow: true, animation: 'fadeIn' },
      createdAt: new Date().toISOString()
    });
    writeJSON(PROFILES_FILE, profiles);
    
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ message: 'Account created', token, user: { id: user.id, username: user.username, email: user.email } });
  } catch(e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { login, password } = req.body;
    if (!login || !password) return res.status(400).json({ error: 'All fields required' });
    
    const users = readJSON(USERS_FILE);
    const user = users.find(u => u.username.toLowerCase() === login.toLowerCase() || u.email.toLowerCase() === login.toLowerCase());
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: 'Invalid credentials' });
    
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ message: 'Login successful', token, user: { id: user.id, username: user.username, email: user.email } });
  } catch(e) { res.status(500).json({ error: 'Server error' }); }
});

// ============ PROFILE ============
app.get('/api/profile/me', auth, (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const profile = profiles.find(p => p.userId === req.user.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  res.json(profile);
});

app.put('/api/profile/me', auth, (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const idx = profiles.findIndex(p => p.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Profile not found' });
  
  // Allow updating any profile field except userId and username
  const protected_fields = ['userId', 'username', 'createdAt'];
  Object.keys(req.body).forEach(key => {
    if (!protected_fields.includes(key)) {
      profiles[idx][key] = req.body[key];
    }
  });
  
  profiles[idx].updatedAt = new Date().toISOString();
  writeJSON(PROFILES_FILE, profiles);
  res.json({ message: 'Profile updated', profile: profiles[idx] });
});

app.post('/api/upload', auth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename });
});

app.get('/api/profile/:username', (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const idx = profiles.findIndex(p => p.username.toLowerCase() === req.params.username.toLowerCase());
  if (idx === -1) return res.status(404).json({ error: 'Profile not found' });
  
  profiles[idx].profileViews = (profiles[idx].profileViews || 0) + 1;
  writeJSON(PROFILES_FILE, profiles);
  
  const { userId, ...pub } = profiles[idx];
  res.json(pub);
});

// ============ PAGES ============
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, '../public/login.html')));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, '../public/signup.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, '../public/dashboard.html')));
app.get('/customize', (req, res) => res.sendFile(path.join(__dirname, '../public/customize.html')));
app.get('/links', (req, res) => res.sendFile(path.join(__dirname, '../public/links.html')));

// Profile catch-all
app.get('/:username', (req, res) => {
  const skip = ['api','css','js','assets','uploads','favicon.ico'];
  if (skip.some(s => req.params.username.startsWith(s))) return res.status(404).send('Not found');
  res.sendFile(path.join(__dirname, '../public/profile.html'));
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => console.log(`🚀 Reminiscent running on http://localhost:${PORT}`));
}

module.exports = app;
