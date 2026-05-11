const express = require("express");
const serverless = require("serverless-http");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const { MongoClient } = require("mongodb");
const FormData = require("form-data");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Paths ─────────────────────────────────────────────────────────────────────
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const PROFILES_FILE = path.join(DATA_DIR, "profiles.json");
const BADGES_FILE = path.join(DATA_DIR, "badges.json");
const PREMIUM_LOG_FILE = path.join(DATA_DIR, "premium_log.json");
const PUBLIC_DIR = [
  path.join(ROOT_DIR, "public"),
  path.join(process.cwd(), "public")
].find(p => fs.existsSync(p)) || path.join(ROOT_DIR, "public");
const UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads");

// ── Body Parser ───────────────────────────────────────────────────────────────
app.use(express.json({
  limit: "25mb",
  type: ["application/json", "text/plain"]
}));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));

// ── Static Files ──────────────────────────────────────────────────────────────
app.use(express.static(PUBLIC_DIR));

// ── DB ────────────────────────────────────────────────────────────────────────
let _client = null;
let _db = null;
let _mongoUnavailable = false;

function hasMongoUri() {
  return Boolean((process.env.MONGO_URI || "").trim());
}

async function getDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) return null;
  if (_db) {
    try {
      await _client.db("admin").command({ ping: 1 });
      return _db;
    } catch {
      _client = null;
      _db = null;
    }
  }
  _client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await _client.connect();
  _db = _client.db(process.env.MONGO_DB || "reminiscent");
  return _db;
}

async function withDB() {
  if (!hasMongoUri() || _mongoUnavailable) return null;
  try {
    return await getDB();
  } catch (err) {
    _mongoUnavailable = true;
    console.warn("[database] MongoDB unavailable; using local JSON fallback:", err.message);
    return null;
  }
}

// ── Local JSON Store ──────────────────────────────────────────────────────────
function ensureDataDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) writeJson(USERS_FILE, {});
  if (!fs.existsSync(PROFILES_FILE)) writeJson(PROFILES_FILE, []);
  if (!fs.existsSync(PREMIUM_LOG_FILE)) writeJson(PREMIUM_LOG_FILE, []);
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, "utf8").trim();
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[json] Failed to read ${file}:`, err.message);
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

function usersArrayFromLocal(raw = readJson(USERS_FILE, {})) {
  return Array.isArray(raw) ? raw : Object.values(raw || {});
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const normalizeUsername = u => (u || "").toLowerCase().trim();
const isValidUsername = u => /^[a-zA-Z0-9_]{3,20}$/.test(u);

function defaultProfile(username, email = "") {
  const now = new Date().toISOString();
  return {
    userId: crypto.randomUUID(),
    username,
    email,
    displayName: username,
    bio: "",
    avatar: "",
    background: "",
    backgroundColor: "#050508",
    backgroundType: "solid",
    accentColor: "#f59e0b",
    textColor: "#ffffff",
    location: "",
    songTitle: "",
    songUrl: "",
    cursor: "",
    socialLinks: [],
    customLinks: [],
    badges: ["member"],
    isPremium: false,
    profileLayout: "default",
    createdAt: now,
    updatedAt: now
  };
}

const DEFAULT_BADGES = {
  member: {
    icon: "/badges/icon_pinneds.PNG",
    title: "Member",
    desc: "Joined the Reminiscent community."
  },
  owner: {
    icon: "/badges/PARTNERED_SERVER_OWNER90.PNG",
    title: "Owner",
    desc: "Platform owner and founding account."
  },
  admin: {
    icon: "/badges/Mods.gif",
    title: "Staff",
    desc: "Reminiscent staff member."
  },
  verified: {
    icon: "/badges/icon_discord_staff.PNG",
    title: "Verified",
    desc: "Verified public identity."
  },
  developer: {
    icon: "/badges/Builder12.PNG",
    title: "Developer",
    desc: "Built or contributed to technical features."
  },
  booster: {
    icon: "/badges/serverbooster26.PNG",
    title: "Booster",
    desc: "Community booster and supporter."
  },
  vip: {
    icon: "/badges/vip.gif",
    title: "VIP",
    desc: "VIP profile status."
  },
  premium: {
    icon: "/badges/proultimate.PNG",
    title: "Premium",
    desc: "Premium customization access."
  }
};

async function getBadges() {
  const db = await withDB();
  if (db) {
    const rows = await db.collection("badges").find({}).toArray();
    if (rows.length) {
      return rows.reduce((acc, row) => {
        const key = row.key || row._id;
        acc[key] = { icon: row.icon, title: row.title, desc: row.desc || "" };
        return acc;
      }, { ...DEFAULT_BADGES });
    }
  }
  return { ...DEFAULT_BADGES, ...readJson(BADGES_FILE, {}) };
}

async function updateBadge(key, patch) {
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(key || "")) return null;
  const badges = await getBadges();
  const existing = badges[key] || { title: key, desc: "Custom badge", icon: "★" };
  const next = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  const db = await withDB();
  if (db) {
    await db.collection("badges").updateOne({ key }, { $set: next }, { upsert: true });
  } else {
    const local = readJson(BADGES_FILE, {});
    local[key] = next;
    writeJson(BADGES_FILE, local);
  }
  return next;
}

function sendPage(res, name) {
  res.sendFile(path.join(PUBLIC_DIR, name));
}

// ── Auth Middleware ───────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return res.status(401).json({ error: "Unauthorized" });
  const token = auth.split(" ")[1];
  try {
    const [username, ts] = Buffer.from(token, "base64").toString().split(":");
    if (!username || !ts) throw new Error();
    req.username = normalizeUsername(username);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

function requireAdmin(req, res, next) {
  if (req.username !== "seria") return res.status(403).json({ error: "Admin access required" });
  next();
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { username, email, password } = req.body || {};
    const u = normalizeUsername(username);
    if (!isValidUsername(u)) return res.status(400).json({ error: "Invalid username" });
    if (!password || password.length < 6) return res.status(400).json({ error: "Password too short" });

    const db = await withDB();
    if (db) {
      const existing = await db.collection("users").findOne({ username: u });
      if (existing) return res.status(400).json({ error: "Username taken" });
      await db.collection("users").insertOne({ username: u, email, password, createdAt: new Date().toISOString() });
      await db.collection("profiles").insertOne(defaultProfile(u, email));
    } else {
      const users = readJson(USERS_FILE, {});
      if (users[u]) return res.status(400).json({ error: "Username taken" });
      users[u] = { username: u, email, password, createdAt: new Date().toISOString() };
      writeJson(USERS_FILE, users);
      const profiles = readJson(PROFILES_FILE, []);
      profiles.push(defaultProfile(u, email));
      writeJson(PROFILES_FILE, profiles);
    }
    const token = Buffer.from(`${u}:${Date.now()}`).toString("base64");
    return res.json({ success: true, token, username: u });
  } catch (err) {
    console.error("[signup]", err);
    return res.status(500).json({ error: "Signup failed" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, login, password } = req.body || {};
    const u = normalizeUsername(username || login);
    let user = null;
    const db = await withDB();
    if (db) {
      user = await db.collection("users").findOne({ username: u });
    } else {
      user = readJson(USERS_FILE, {})[u];
    }
    if (!user || user.password !== password) return res.status(401).json({ error: "Invalid credentials" });
    const token = Buffer.from(`${u}:${Date.now()}`).toString("base64");
    return res.json({ success: true, token, username: u });
  } catch (err) {
    console.error("[login]", err);
    return res.status(500).json({ error: "Login failed" });
  }
});

app.get("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const db = await withDB();
    if (db) {
      const p = await db.collection("profiles").findOne({ username: req.username });
      return res.json(p || defaultProfile(req.username));
    }
    const profiles = readJson(PROFILES_FILE, []);
    const p = profiles.find(x => normalizeUsername(x.username) === req.username);
    return res.json(p || defaultProfile(req.username));
  } catch (err) {
    console.error("[profile/me]", err);
    return res.status(500).json({ error: "Failed to load profile" });
  }
});

app.put("/api/profile/me", requireAuth, async (req, res) => {
  try {
    const db = await withDB();
    const update = { ...req.body, updatedAt: new Date().toISOString() };
    delete update._id;
    delete update.username;
    delete update.userId;

    // Premium check for layouts
    if (update.profileLayout && update.profileLayout !== "default") {
      let isPremium = false;
      if (db) {
        const p = await db.collection("profiles").findOne({ username: req.username });
        isPremium = p?.isPremium;
      } else {
        const profiles = readJson(PROFILES_FILE, []);
        const p = profiles.find(x => normalizeUsername(x.username) === req.username);
        isPremium = p?.isPremium;
      }
      if (!isPremium) {
        update.profileLayout = "default";
      }
    }

    if (db) {
      await db.collection("profiles").updateOne({ username: req.username }, { $set: update }, { upsert: true });
    } else {
      const profiles = readJson(PROFILES_FILE, []);
      let idx = profiles.findIndex(x => normalizeUsername(x.username) === req.username);
      if (idx < 0) {
        profiles.push(defaultProfile(req.username));
        idx = profiles.length - 1;
      }
      profiles[idx] = { ...profiles[idx], ...update };
      writeJson(PROFILES_FILE, profiles);
    }
    return res.json({ success: true });
  } catch (err) {
    console.error("[profile/update]", err);
    return res.status(500).json({ error: "Failed to update profile" });
  }
});

app.get("/api/profile/:username", async (req, res) => {
  try {
    const u = normalizeUsername(req.params.username);
    const db = await withDB();
    if (db) {
      const p = await db.collection("profiles").findOne({ username: u });
      if (!p) return res.status(404).json({ error: "Not found" });
      return res.json(p);
    }
    const profiles = readJson(PROFILES_FILE, []);
    const p = profiles.find(x => normalizeUsername(x.username) === u);
    if (!p) return res.status(404).json({ error: "Not found" });
    return res.json(p);
  } catch (err) {
    console.error("[profile/get]", err);
    return res.status(500).json({ error: "Failed to load profile" });
  }
});

// ── Upload ────────────────────────────────────────────────────────────────────
app.post("/api/upload", requireAuth, async (req, res) => {
  try {
    const { file, name } = req.body || {};
    if (!file) return res.status(400).json({ error: "No file provided" });

    // Local storage
    const ext = path.extname(name || "upload.png") || ".png";
    const filename = `${crypto.randomUUID()}${ext}`;
    const filepath = path.join(UPLOAD_DIR, filename);
    const base64Data = file.replace(/^data:.*?;base64,/, "");
    fs.writeFileSync(filepath, base64Data, "base64");
    return res.json({ url: `/uploads/${filename}`, storage: "local" });
  } catch (err) {
    console.error("[upload]", err);
    return res.status(500).json({ error: "Upload failed" });
  }
});

// ── Badges and Admin ──────────────────────────────────────────────────────────
app.get("/api/admin/badges", async (_req, res) => {
  try {
    return res.json(await getBadges());
  } catch (err) {
    console.error("[badges]", err);
    return res.status(500).json({ error: "Failed to load badges" });
  }
});

app.get("/api/admin/users", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const db = await withDB();
    if (db) {
      const users = await db.collection("users").find({}, { projection: { password: 0 } }).toArray();
      const profiles = await db.collection("profiles").find({}).toArray();
      return res.json(users.map(u => {
        const p = profiles.find(x => normalizeUsername(x.username) === normalizeUsername(u.username));
        return { 
          username: u.username, 
          email: u.email || "", 
          avatar: p?.avatar || "", 
          badges: p?.badges || [],
          isPremium: p?.isPremium || false
        };
      }));
    }
    const users = usersArrayFromLocal();
    const profiles = readJson(PROFILES_FILE, []);
    return res.json(users.map(u => {
      const p = profiles.find(x => normalizeUsername(x.username) === normalizeUsername(u.username));
      return { 
        username: u.username, 
        email: u.email || "", 
        avatar: p?.avatar || "", 
        badges: p?.badges || [],
        isPremium: p?.isPremium || false
      };
    }));
  } catch (err) {
    console.error("[admin/users]", err);
    return res.status(500).json({ error: "Failed to load users" });
  }
});

app.post("/api/admin/update-badge", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { key, icon, title, desc } = req.body || {};
    const badge = await updateBadge(key, { icon, title, desc });
    if (!badge) return res.status(400).json({ error: "Invalid badge key" });
    return res.json({ success: true, badge });
  } catch (err) {
    console.error("[admin/update-badge]", err);
    return res.status(500).json({ error: "Failed to update badge" });
  }
});

app.post("/api/admin/update-user", requireAuth, requireAdmin, async (req, res) => {
  try {
    const username = normalizeUsername(req.body?.username);
    const badges = Array.isArray(req.body?.badges) ? req.body.badges.filter(b => /^[a-zA-Z0-9_-]{1,40}$/.test(b)) : [];
    const isPremium = Boolean(req.body?.isPremium);
    
    if (!isValidUsername(username)) return res.status(400).json({ error: "Invalid username" });

    const db = await withDB();
    if (db) {
      await db.collection("profiles").updateOne(
        { username }, 
        { $set: { badges, isPremium, updatedAt: new Date().toISOString() } }, 
        { upsert: true }
      );
    } else {
      const profiles = readJson(PROFILES_FILE, []);
      let idx = profiles.findIndex(p => normalizeUsername(p.username) === username);
      if (idx < 0) profiles.push(defaultProfile(username));
      idx = profiles.findIndex(p => normalizeUsername(p.username) === username);
      profiles[idx].badges = badges;
      profiles[idx].isPremium = isPremium;
      profiles[idx].updatedAt = new Date().toISOString();
      writeJson(PROFILES_FILE, profiles);
    }

    // Log premium status change
    if (isPremium) {
      const log = readJson(PREMIUM_LOG_FILE, []);
      if (!log.some(l => l.username === username)) {
        log.push({ username, grantedAt: new Date().toISOString(), grantedBy: req.username });
        writeJson(PREMIUM_LOG_FILE, log);
      }
    } else {
      const log = readJson(PREMIUM_LOG_FILE, []);
      const newLog = log.filter(l => l.username !== username);
      writeJson(PREMIUM_LOG_FILE, newLog);
    }

    return res.json({ success: true });
  } catch (err) {
    console.error("[admin/update-user]", err);
    return res.status(500).json({ error: "Failed to update user" });
  }
});

app.get("/api/admin/premium-log", requireAuth, requireAdmin, async (req, res) => {
  try {
    return res.json(readJson(PREMIUM_LOG_FILE, []));
  } catch (err) {
    return res.status(500).json({ error: "Failed to load premium log" });
  }
});

// ── Username Routes ───────────────────────────────────────────────────────────
const RESERVED = new Set([
  "admin", "badges", "customize", "dashboard", "icons", "image-host", "index",
  "login", "premium", "profile", "signup", "templates", "links", "uploads", "css", "js", "assets"
]);

app.get("/:username", (req, res, next) => {
  const u = req.params.username;
  if (RESERVED.has(u) || u.includes(".") || u.startsWith("api")) return next();
  if (isValidUsername(u)) return sendPage(res, "profile.html");
  next();
});

// ── Fallback ──────────────────────────────────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  return sendPage(res, "index.html");
});

ensureDataDirs();

// ── Export handler for serverless ─────────────────────────────────────────────
module.exports.handler = serverless(app);

// ── Local Dev ─────────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`✦ reminiscent running on :${PORT}`);
  });
}
