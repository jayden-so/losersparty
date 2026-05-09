const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "../data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const PROFILES_FILE = path.join(DATA_DIR, "profiles.json");

// ── Ensure data dirs exist ────────────────────────────────────────────────────
[DATA_DIR, UPLOADS_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, "{}");
if (!fs.existsSync(PROFILES_FILE)) fs.writeFileSync(PROFILES_FILE, "{}");

// ── Token secret ──────────────────────────────────────────────────────────────
const DEV_SECRET = "reminiscent-dev-only-secret-do-not-use-in-production-32x";
function getSecret() {
  const s = process.env.TOKEN_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production")
      throw new Error("TOKEN_SECRET is required in production");
    console.warn("[WARN] TOKEN_SECRET not set — using insecure dev fallback.");
    return DEV_SECRET;
  }
  if (s.length < 32) throw new Error("TOKEN_SECRET must be >= 32 chars");
  return s;
}

// ── DB helpers ────────────────────────────────────────────────────────────────
function readJSON(file) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return {}; } }
function writeJSON(file, data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }

// ── Password helpers ──────────────────────────────────────────────────────────
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(plain, stored) {
  if (!stored.includes(":")) return plain === stored; // legacy plain-text
  const [salt, hash] = stored.split(":");
  const derived = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  try { return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex")); }
  catch { return false; }
}

// ── Token helpers ─────────────────────────────────────────────────────────────
const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days
function signToken(username) {
  const secret = getSecret();
  const payload = `${username}:${Date.now()}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}
function verifyToken(token) {
  try {
    const secret = getSecret();
    const decoded = Buffer.from(token, "base64url").toString();
    const parts = decoded.split(":");
    if (parts.length < 3) return null;
    const sig = parts.pop();
    const payload = parts.join(":");
    const [username, ts] = payload.split(":");
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) return null;
    if (Date.now() - parseInt(ts, 10) > TOKEN_TTL) return null;
    return username.toLowerCase();
  } catch { return null; }
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  const username = token ? verifyToken(token) : null;
  if (!username) return res.status(401).json({ error: "Unauthorized" });
  req.username = username;
  next();
}

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "../public")));
app.use("/uploads", express.static(UPLOADS_DIR));

// ── Auth routes ───────────────────────────────────────────────────────────────
app.post("/api/auth/register", (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) return res.status(400).json({ error: "All fields required" });
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Username: 3-20 chars, letters/numbers/_" });
  if (password.length < 6) return res.status(400).json({ error: "Password min 6 chars" });

  const users = readJSON(USERS_FILE);
  const profiles = readJSON(PROFILES_FILE);
  const lc = username.toLowerCase();
  if (users[lc]) return res.status(409).json({ error: "Username already taken" });
  if (Object.values(users).find(u => u.email === email.toLowerCase())) return res.status(409).json({ error: "Email already registered" });

  users[lc] = { username: lc, email: email.toLowerCase(), password: hashPassword(password), createdAt: new Date().toISOString() };
  profiles[lc] = { username: lc, displayName: username, bio: "", socialLinks: [], customLinks: [], badges: [], profileViews: 0 };
  writeJSON(USERS_FILE, users);
  writeJSON(PROFILES_FILE, profiles);

  res.json({ token: signToken(lc), user: { username: lc, email: users[lc].email } });
});

app.post("/api/auth/login", (req, res) => {
  const { login, password } = req.body || {};
  if (!login || !password) return res.status(400).json({ error: "Login and password required" });

  const users = readJSON(USERS_FILE);
  const lc = login.toLowerCase();
  const user = users[lc] || Object.values(users).find(u => u.email === lc);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  if (!verifyPassword(password, user.password)) return res.status(401).json({ error: "Invalid credentials" });

  // Upgrade legacy plain-text password
  if (!user.password.includes(":")) {
    user.password = hashPassword(password);
    users[user.username] = user;
    writeJSON(USERS_FILE, users);
  }

  res.json({ token: signToken(user.username), user: { username: user.username, email: user.email } });
});

// ── Profile routes ────────────────────────────────────────────────────────────
app.get("/api/profile/me", requireAuth, (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const users = readJSON(USERS_FILE);
  const p = profiles[req.username] || {};
  const u = users[req.username] || {};
  res.json({ ...p, email: u.email, createdAt: u.createdAt });
});

app.put("/api/profile/me", requireAuth, (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const allowed = ["displayName","bio","location","avatar","background","backgroundImage",
    "songTitle","songUrl","musicUrl","cursor","customCursor","usernameEffect","bgEffect",
    "accentColor","textColor","backgroundColor","iconColor","primaryColor","secondaryColor",
    "profileBlur","profileOpacity","glowSettings","socialLinks","customLinks","profileStyle","settings"];
  const update = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)));
  profiles[req.username] = { ...(profiles[req.username] || {}), ...update, username: req.username };
  writeJSON(PROFILES_FILE, profiles);
  res.json(profiles[req.username]);
});

app.get("/api/profile/:username", (req, res) => {
  const profiles = readJSON(PROFILES_FILE);
  const p = profiles[req.params.username.toLowerCase()];
  if (!p) return res.status(404).json({ error: "Profile not found" });
  p.profileViews = (p.profileViews || 0) + 1;
  writeJSON(PROFILES_FILE, profiles);
  res.json(p);
});

// ── Upload route (Cloudinary) ─────────────────────────────────────────────────
app.post("/api/upload", requireAuth, async (req, res) => {
  const { file, name } = req.body || {};
  if (!file || !name) return res.status(400).json({ error: "file and name required" });

  const match = file.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return res.status(400).json({ error: "Invalid base64 data" });

  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return res.status(500).json({ error: "Cloudinary env vars not set" });
  }

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "reminiscent";
    const sigString = `folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash("sha256").update(sigString).digest("hex");

    const form = new URLSearchParams();
    form.append("file", file);
    form.append("timestamp", timestamp);
    form.append("api_key", CLOUDINARY_API_KEY);
    form.append("signature", signature);
    form.append("folder", folder);

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
      { method: "POST", body: form }
    );
    const data = await uploadRes.json();
    if (!uploadRes.ok) return res.status(500).json({ error: data.error?.message || "Cloudinary upload failed" });

    res.json({ url: data.secure_url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Upload failed" });
  }
});

// ── Admin badges ──────────────────────────────────────────────────────────────
app.get("/api/admin/badges", (req, res) => {
  res.json({
    owner:   { icon: "👑", title: "Owner",        desc: "The creator of reminiscent." },
    admin:   { icon: "🛡️", title: "Staff",        desc: "Part of the reminiscent staff team." },
    verified:{ icon: "✅", title: "Verified",      desc: "A verified content creator." },
    premium: { icon: "💎", title: "Premium",       desc: "Purchased the Premium package." },
    og:      { icon: "⭐", title: "OG",            desc: "An early supporter of reminiscent." },
    donor:   { icon: "💛", title: "Donor",         desc: "Donated to reminiscent." },
    gifter:  { icon: "🎁", title: "Gifter",        desc: "Gifted a reminiscent product to another user." },
    imagehost:{ icon:"🖼️", title: "Image Host",   desc: "Purchased the Image Host." },
    booster: { icon: "🚀", title: "Server Booster",desc: "Boosted the reminiscent Discord server." },
    bughunter:{ icon:"🐛", title: "Bug Hunter",    desc: "Reported a bug to the team." },
  });
});

// ── Fallback → SPA ────────────────────────────────────────────────────────────
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.listen(PORT, () => console.log(`reminiscent running on port ${PORT}`));
