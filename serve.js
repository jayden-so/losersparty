const express = require("express");
const crypto  = require("crypto");
const path    = require("path");
const fs      = require("fs");
const { MongoClient } = require("mongodb");

const app  = express();
const PORT = process.env.PORT || 3000;

// ── DB ────────────────────────────────────────────────────────────────────────
let _client = null, _db = null;
async function getDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI env var is not set");
  if (_db) {
    try { await _client.db("admin").command({ ping: 1 }); return _db; }
    catch { _client = null; _db = null; }
  }
  _client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await _client.connect();
  _db = _client.db("reminiscent");
  return _db;
}

// ── Secrets ───────────────────────────────────────────────────────────────────
const DEV_SECRET = "reminiscent-dev-only-secret-do-not-use-in-production-32x";
function getSecret() {
  const s = process.env.TOKEN_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("TOKEN_SECRET required");
    return DEV_SECRET;
  }
  if (s.length < 32) throw new Error("TOKEN_SECRET must be ≥ 32 chars");
  return s;
}

// ── Passwords ─────────────────────────────────────────────────────────────────
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(":")) return plain === stored;
  // Split only on the FIRST colon — salt is 32 hex chars, rest is the hash
  const idx  = stored.indexOf(":");
  const salt = stored.slice(0, idx);
  const hash = stored.slice(idx + 1);
  const derived = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  try { return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex")); }
  catch { return false; }
}

// ── Tokens ────────────────────────────────────────────────────────────────────
const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;
function signToken(username) {
  const payload = `${username.toLowerCase()}:${Date.now()}`;
  const sig     = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}
function verifyToken(raw) {
  try {
    const token   = (raw || "").trim();
    if (!token) return null;
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    // Format: username:timestamp:sig — parse right-to-left to be safe
    const lastColon   = decoded.lastIndexOf(":");
    if (lastColon < 0) return null;
    const sig         = decoded.slice(lastColon + 1);
    const payload     = decoded.slice(0, lastColon);
    const secondColon = payload.lastIndexOf(":");
    if (secondColon < 0) return null;
    const username = payload.slice(0, secondColon);
    const ts       = payload.slice(secondColon + 1);
    if (!username || !/^\d+$/.test(ts)) return null;
    const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) return null;
    if (Date.now() - parseInt(ts, 10) > TOKEN_TTL) return null;
    return username.toLowerCase();
  } catch { return null; }
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const h     = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : null;
  const user  = token ? verifyToken(token) : null;
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  req.username = user;
  next();
}

// ── Static ────────────────────────────────────────────────────────────────────
app.use(express.json({ limit: "25mb" }));
const PUBLIC_DIR = [
  path.join(__dirname, "public"),
  path.join(process.cwd(), "public"),
].find(p => fs.existsSync(p)) || path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, fp) {
    if (fp.endsWith(".css"))  res.setHeader("Content-Type", "text/css; charset=utf-8");
    if (fp.endsWith(".js"))   res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    if (fp.endsWith(".html")) res.setHeader("Content-Type", "text/html; charset=utf-8");
  }
}));

// ── Register ──────────────────────────────────────────────────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body || {};

    // Structured validation — return code + field so client can highlight
    if (!username || !email || !password)
      return res.status(400).json({ code: "MISSING_FIELDS", error: "All fields are required", fields: [...(!username?["username"]:[],...(!email?["email"]:[],...(!password?["password"]:[]))] });
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username))
      return res.status(400).json({ code: "INVALID_USERNAME", error: "Username must be 3–20 chars (letters, numbers, _ only)", field: "username" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ code: "INVALID_EMAIL", error: "Enter a valid email address", field: "email" });
    if (password.length < 6)
      return res.status(400).json({ code: "WEAK_PASSWORD", error: "Password must be at least 6 characters", field: "password" });

    const db  = await getDB();
    const lc  = username.toLowerCase();
    const lem = email.toLowerCase();
    const existing = await db.collection("users").findOne({ $or: [{ username: lc }, { email: lem }] });
    if (existing) {
      const isUser = existing.username === lc;
      return res.status(409).json({
        code:  isUser ? "USERNAME_TAKEN" : "EMAIL_EXISTS",
        error: isUser ? "Username already taken" : "Email already registered",
        field: isUser ? "username" : "email"
      });
    }

    await db.collection("users").insertOne({ username: lc, email: lem, password: hashPassword(password), createdAt: new Date().toISOString() });
    await db.collection("profiles").updateOne(
      { username: lc },
      { $setOnInsert: { username: lc, displayName: username, bio: "", socialLinks: [], customLinks: [], badges: [], profileViews: 0, createdAt: new Date().toISOString() } },
      { upsert: true }
    );
    res.json({ token: signToken(lc), user: { username: lc, email: lem } });
  } catch (err) {
    console.error("[register]", err.message);
    res.status(500).json({ code: "SERVER_ERROR", error: "Registration failed — please try again" });
  }
});

// ── Login ─────────────────────────────────────────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  try {
    const { login, password } = req.body || {};
    if (!login || !password)
      return res.status(400).json({ error: "Username/email and password required" });
    const db   = await getDB();
    const lc   = login.toLowerCase().trim();
    const user = await db.collection("users").findOne({ $or: [{ username: lc }, { email: lc }] });
    if (!user || !verifyPassword(password, user.password))
      return res.status(401).json({ error: "Invalid username or password" });
    res.json({ token: signToken(user.username), user: { username: user.username, email: user.email } });
  } catch (err) {
    console.error("[login]", err.message);
    res.status(500).json({ error: "Login failed — please try again" });
  }
});

// ── Profile GET /me ───────────────────────────────────────────────────────────
app.get("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const db = await getDB();
    const p  = await db.collection("profiles").findOne({ username: req.username }) || {};
    const u  = await db.collection("users").findOne({ username: req.username })    || {};
    const { _id, ...profile } = p;
    res.json({ ...profile, email: u.email, createdAt: u.createdAt });
  } catch (err) { console.error("[profile/me]", err.message); res.status(500).json({ error: "Server error" }); }
});

// ── Profile PUT /me ───────────────────────────────────────────────────────────
app.put("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const db      = await getDB();
    const allowed = ["displayName","bio","location","avatar","background","backgroundImage",
      "songTitle","songUrl","musicUrl","cursor","customCursor","usernameEffect","bgEffect",
      "accentColor","textColor","backgroundColor","iconColor","primaryColor","secondaryColor",
      "profileBlur","profileOpacity","glowSettings","socialLinks","customLinks","profileStyle","settings"];
    const update = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)));
    await db.collection("profiles").updateOne({ username: req.username }, { $set: update }, { upsert: true });
    const p = await db.collection("profiles").findOne({ username: req.username });
    const { _id, ...profile } = p;
    res.json(profile);
  } catch (err) { console.error("[profile/me PUT]", err.message); res.status(500).json({ error: "Server error" }); }
});

// ── Profile GET /:username ────────────────────────────────────────────────────
app.get("/api/profile/:username", async (req, res) => {
  try {
    const db = await getDB();
    const p  = await db.collection("profiles").findOne({ username: req.params.username.toLowerCase().trim() });
    if (!p) return res.status(404).json({ error: "Profile not found" });
    await db.collection("profiles").updateOne({ username: p.username }, { $inc: { profileViews: 1 } });
    const { _id, ...profile } = p;
    res.json(profile);
  } catch (err) { console.error("[profile/:u]", err.message); res.status(500).json({ error: "Server error" }); }
});

// ── Upload ────────────────────────────────────────────────────────────────────
app.post("/api/upload", requireAuth, async (req, res) => {
  // Debug log — visible in Vercel function logs
  console.log("[upload] body keys:", Object.keys(req.body || {}), "file length:", (req.body?.file||'').length);
  const { file, name } = req.body || {};
  if (!file || !name) return res.status(400).json({ error: "file and name required — body may have been truncated by proxy" });
  if (!file.match(/^data:[^;]+;base64,/)) return res.status(400).json({ error: "Invalid base64 data URI" });
  if (file.length > 22 * 1024 * 1024) return res.status(413).json({ error: "File too large (max ~16MB)" });

  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) return res.status(500).json({ error: "Cloudinary not configured on server" });

  try {
    const ts  = Math.floor(Date.now() / 1000);
    const sig = crypto.createHash("sha256").update(`folder=reminiscent&timestamp=${ts}${secret}`).digest("hex");
    const form = new FormData();
    form.append("file",      file);
    form.append("timestamp", String(ts));
    form.append("api_key",   key);
    form.append("signature", sig);
    form.append("folder",    "reminiscent");
    const r    = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, { method: "POST", body: form });
    const data = await r.json();
    if (!r.ok) return res.status(500).json({ error: data.error?.message || "Cloudinary upload failed" });
    res.json({ url: data.secure_url });
  } catch (err) { console.error("[upload]", err.message); res.status(500).json({ error: "Upload failed" }); }
});

// ── Badges ────────────────────────────────────────────────────────────────────
app.get("/api/admin/badges", (_req, res) => res.json({
  owner:    { icon: "/badges/PARTNERED_SERVER_OWNER90.PNG", title: "Owner",          desc: "The creator of reminiscent." },
  admin:    { icon: "/badges/Mods.gif",                     title: "Staff",          desc: "Part of the reminiscent staff team." },
  verified: { icon: "/badges/icon_discord_staff.PNG",       title: "Verified",       desc: "A verified content creator." },
  premium:  { icon: "/badges/proultimate.PNG",              title: "Premium",        desc: "Purchased the Premium package." },
  og:       { icon: "/badges/Moon.gif",                     title: "OG",             desc: "An early supporter of reminiscent." },
  donor:    { icon: "/badges/Couteau.gif",                  title: "Donor",          desc: "Donated to reminiscent." },
  gifter:   { icon: "/badges/vip.gif",                      title: "Gifter",         desc: "Gifted a reminiscent product to another user." },
  imagehost:{ icon: "/badges/icon_pinneds.PNG",             title: "Image Host",     desc: "Purchased the Image Host." },
  booster:  { icon: "/badges/serverbooster26.PNG",          title: "Server Booster", desc: "Boosted the reminiscent Discord server." },
  bughunter:{ icon: "/badges/Builder12.PNG",                title: "Bug Hunter",     desc: "Reported a bug to the team." },
  paid:     { icon: "/badges/music75.PNG",                  title: "Paid",           desc: "A paid member of reminiscent." },
}));

// ── Profile page routing /:username ──────────────────────────────────────────
const RESERVED = new Set(["admin","badges","customize","dashboard","icons","image-host",
  "index","login","premium","profile","signup","templates","links"]);
app.get("/:username", (req, res, next) => {
  const u = req.params.username;
  if (RESERVED.has(u) || u.includes(".") || u.startsWith("api")) return next();
  if (/^[a-zA-Z0-9_]{1,20}$/.test(u)) return res.sendFile(path.join(PUBLIC_DIR, "profile.html"));
  next();
});

// ── Fallback ──────────────────────────────────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// ── Export for Vercel serverless (also works as plain Node) ──────────────────
// This config tells Vercel NOT to pre-parse the body, so our express.json()
// middleware handles it at full size instead of hitting the 4.5MB default cap.
module.exports = app;
module.exports.config = { api: { bodyParser: false } };

// Local dev only
if (require.main === module) {
  app.listen(PORT, () => console.log(`✦ reminiscent on :${PORT}  static: ${PUBLIC_DIR}`));
}
