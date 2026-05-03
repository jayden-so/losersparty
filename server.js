const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;

const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const membersFile = path.join(__dirname, 'data', 'members.json');
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(membersFile)) {
  fs.writeFileSync(membersFile, JSON.stringify([]));
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });
const adminToken = process.env.ADMIN_TOKEN || 'losersparty';

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.use('/api/admin', (req, res, next) => {
  if (req.headers['x-admin-token'] !== adminToken) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

app.get('/api/admin/status', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/members', (req, res) => {
  const members = JSON.parse(fs.readFileSync(membersFile));
  res.json(members);
});

app.post('/api/admin/members', upload.single('photo'), (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const members = JSON.parse(fs.readFileSync(membersFile));
  const member = {
    id: Date.now(),
    name: name.toUpperCase(),
    bio: req.body.bio || '',
    links: req.body.links || '',
    photo: req.file ? '/uploads/' + req.file.filename : null
  };
  members.push(member);
  fs.writeFileSync(membersFile, JSON.stringify(members));
  res.json(member);
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

const audioUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const audioDir = path.join(__dirname, 'public', 'audio');
      if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });
      cb(null, audioDir);
    },
    filename: (req, file, cb) => cb(null, 'party' + path.extname(file.originalname))
  }),
  limits: { fileSize: 20 * 1024 * 1024 }
});

app.post('/api/admin/music', audioUpload.single('music'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ success: true, path: '/audio/' + req.file.filename });
});

app.get('/api/music', (req, res) => {
  const audioDir = path.join(__dirname, 'public', 'audio');
  if (!fs.existsSync(audioDir)) return res.json({ exists: false });
  const files = fs.readdirSync(audioDir).filter(f => f.startsWith('party'));
  res.json({ exists: files.length > 0, file: files.length > 0 ? '/audio/' + files[0] : null });
});

app.delete('/api/admin/members/:id', (req, res) => {
  let members = JSON.parse(fs.readFileSync(membersFile));
  const id = parseInt(req.params.id);
  const member = members.find(m => m.id === id);
  if (member && member.photo) {
    const photoPath = path.join(__dirname, 'public', member.photo);
    if (fs.existsSync(photoPath)) fs.unlinkSync(photoPath);
  }
  members = members.filter(m => m.id !== id);
  fs.writeFileSync(membersFile, JSON.stringify(members));
  res.json({ success: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Losers Party running on port ' + PORT);
});
