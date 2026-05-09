const express = require("express");
const crypto = require("crypto");
const path = require("path");
const { MongoClient } = require("mongodb");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;

let db;
async function getDB() {
  if (db) return db;
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db("reminiscent");
  return db;
}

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

// ── Password helpers ──────────────────────────────────────────────────────────
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(plain, stored) {
  if (!stored.includes(":")) return plain === stored;
  const [salt, hash] = stored.split(":");
  const derived = crypto.pbkdf2Sync(plain, salt, 100000, 64, "sha512").toString("hex");
  try { return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex")); }
  catch { return false; }
}

// ── Token helpers ─────────────────────────────────────────────────────────────
const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;
function signToken(username) {
  const secret = getSecret();
  const payload = `${username}:${Date.now()}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}
function verifyToken(token) {
  try {
    const secret = getSecret();
    const clean = (token || "").trim();
    if (!clean) return null;
    const decoded = Buffer.from(clean, "base64url").toString("utf8");
    // Format: username:timestamp_ms:hmac_hex
    const lastColon = decoded.lastIndexOf(":");
    if (lastColon === -1) return null;
    const sig = decoded.slice(lastColon + 1);
    const payload = decoded.slice(0, lastColon);
    const secondLastColon = payload.lastIndexOf(":");
    if (secondLastColon === -1) return null;
    const username = payload.slice(0, secondLastColon);
    const ts = payload.slice(secondLastColon + 1);
    if (!username || !ts || !sig) return null;
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) return null;
    if (Date.now() - parseInt(ts, 10) > TOKEN_TTL) return null;
    return username.toLowerCase();
  } catch (e) {
    console.error("[verifyToken error]", e.message);
    return null;
  }
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : null;
  const username = token ? verifyToken(token) : null;
  if (!username) {
    console.warn("[401] path:", req.path, "| token present:", !!token);
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.username = username;
  next();
}

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json({ limit: "25mb" })); // base64 inflates ~33%, so 16MB binary needs ~22MB limit

// Robust static serving — works both locally and on Vercel serverless
// __dirname may differ on Vercel; try multiple candidate paths
const fs = require("fs");
const STATIC_CANDIDATES = [
  path.join(__dirname, "public"),
  path.join(process.cwd(), "public"),
  path.join(__dirname, "..", "public"),
];
const PUBLIC_DIR = STATIC_CANDIDATES.find(p => fs.existsSync(p)) || path.join(__dirname, "public");
console.log("[static] serving from:", PUBLIC_DIR);
app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, filePath) {
    if (filePath.endsWith(".css"))  res.setHeader("Content-Type", "text/css");
    if (filePath.endsWith(".js"))   res.setHeader("Content-Type", "application/javascript");
    if (filePath.endsWith(".html")) res.setHeader("Content-Type", "text/html");
  }
}));

// ── Auth routes ───────────────────────────────────────────────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password) return res.status(400).json({ error: "All fields required" });
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: "Username: 3-20 chars, letters/numbers/_" });
    if (password.length < 6) return res.status(400).json({ error: "Password min 6 chars" });

    const database = await getDB();
    const lc = username.toLowerCase();
    const existing = await database.collection("users").findOne({ $or: [{ username: lc }, { email: email.toLowerCase() }] });
    if (existing) return res.status(409).json({ error: existing.username === lc ? "Username already taken" : "Email already registered" });

    // Create user
    await database.collection("users").insertOne({
      username: lc,
      email: email.toLowerCase(),
      password: hashPassword(password),
      createdAt: new Date().toISOString()
    });

    // Create profile — always upsert so it is guaranteed to exist
    await database.collection("profiles").updateOne(
      { username: lc },
      {
        $setOnInsert: {
          username: lc,
          displayName: username,
          bio: "",
          socialLinks: [],
          customLinks: [],
          badges: [],
          profileViews: 0,
          createdAt: new Date().toISOString()
        }
      },
      { upsert: true }
    );

    const token = signToken(lc);
    res.json({ token, user: { username: lc, email: email.toLowerCase() } });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { login, password } = req.body || {};
    if (!login || !password) return res.status(400).json({ error: "Login and password required" });

    const database = await getDB();
    const lc = login.toLowerCase();
    const user = await database.collection("users").findOne({ $or: [{ username: lc }, { email: lc }] });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });
    if (!verifyPassword(password, user.password)) return res.status(401).json({ error: "Invalid credentials" });

    res.json({ token: signToken(user.username), user: { username: user.username, email: user.email } });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

// ── Profile routes ────────────────────────────────────────────────────────────
app.get("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const database = await getDB();
    const p = await database.collection("profiles").findOne({ username: req.username }) || {};
    const u = await database.collection("users").findOne({ username: req.username }) || {};
    const { _id, ...profile } = p;
    res.json({ ...profile, email: u.email, createdAt: u.createdAt });
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

app.put("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const database = await getDB();
    const allowed = ["displayName","bio","location","avatar","background","backgroundImage",
      "songTitle","songUrl","musicUrl","cursor","customCursor","usernameEffect","bgEffect",
      "accentColor","textColor","backgroundColor","iconColor","primaryColor","secondaryColor",
      "profileBlur","profileOpacity","glowSettings","socialLinks","customLinks","profileStyle","settings"];
    const update = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)));
    await database.collection("profiles").updateOne({ username: req.username }, { $set: update }, { upsert: true });
    const p = await database.collection("profiles").findOne({ username: req.username });
    const { _id, ...profile } = p;
    res.json(profile);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
});

app.get("/api/profile/:username", async (req, res) => {
  try {
    const database = await getDB();
    const p = await database.collection("profiles").findOne({ username: req.params.username.toLowerCase() });
    if (!p) return res.status(404).json({ error: "Profile not found" });
    await database.collection("profiles").updateOne({ username: p.username }, { $inc: { profileViews: 1 } });
    const { _id, ...profile } = p;
    res.json(profile);
  } catch (err) { console.error(err); res.status(500).json({ error: "Server error" }); }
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

  // Server-side size guard (~12MB base64 ≈ ~9MB binary)
  if (file.length > 16 * 1024 * 1024) {
    return res.status(413).json({ error: "File too large (max ~12MB)" });
  }

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "reminiscent";
    // Cloudinary signature: params sorted alphabetically
    const sigString = `folder=${folder}&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`;
    const signature = crypto.createHash("sha256").update(sigString).digest("hex");

    // Use FormData (available in Node 18+) for proper multipart upload
    const form = new FormData();
    form.append("file", file);          // Cloudinary accepts data: URIs directly
    form.append("timestamp", String(timestamp));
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
    owner:    { icon: "/badges/PARTNERED_SERVER_OWNER90.PNG", title: "Owner",         desc: "The creator of reminiscent." },
    admin:    { icon: "/badges/Mods.gif",                     title: "Staff",         desc: "Part of the reminiscent staff team." },
    verified: { icon: "/badges/icon_discord_staff.PNG",       title: "Verified",      desc: "A verified content creator." },
    premium:  { icon: "/badges/proultimate.PNG",              title: "Premium",       desc: "Purchased the Premium package." },
    og:       { icon: "/badges/Moon.gif",                     title: "OG",            desc: "An early supporter of reminiscent." },
    donor:    { icon: "/badges/Couteau.gif",                  title: "Donor",         desc: "Donated to reminiscent." },
    gifter:   { icon: "/badges/vip.gif",                      title: "Gifter",        desc: "Gifted a reminiscent product to another user." },
    imagehost:{ icon: "/badges/icon_pinneds.PNG",             title: "Image Host",    desc: "Purchased the Image Host." },
    booster:  { icon: "/badges/serverbooster26.PNG",          title: "Server Booster",desc: "Boosted the reminiscent Discord server." },
    bughunter:{ icon: "/badges/Builder12.PNG",                title: "Bug Hunter",    desc: "Reported a bug to the team." },
    paid:     { icon: "/badges/music75.PNG",                  title: "Paid",          desc: "A paid member of reminiscent." },
  });
});

// ── Username profile pages ─────────────────────────────────────────────────────
// Static files are served above via express.static.
// Any /:username path that doesn't match /api or a static file → serve profile.html
const STATIC_HTML_PAGES = new Set([
  "admin","badges","customize","dashboard","icons","image-host",
  "index","login","premium","profile","signup","templates","links"
]);

app.get("/:username", (req, res, next) => {
  const { username } = req.params;
  // Skip reserved paths
  if (username.startsWith("api") || username.startsWith("css") ||
      username.startsWith("js") || username.startsWith("badges") ||
      STATIC_HTML_PAGES.has(username)) return next();
  // Valid username pattern
  if (/^[a-zA-Z0-9_]{1,20}$/.test(username)) {
    return res.sendFile(path.join(PUBLIC_DIR, "profile.html"));
  }
  next();
});

// ── Fallback → SPA ────────────────────────────────────────────────────────────
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.listen(PORT, () => console.log(`reminiscent running on port ${PORT}`));
