/*
 * serve.js — reminiscent backend
 * Fixed: syntax error (FUNCTION_INVOCATION_FAILED), split users.json/profiles.json
 * architecture, missing admin routes, CORS, JWT auth, bcrypt passwords,
 * search API, admin stats, admin update-user, proper error handling.
 */

const express    = require("express");
const fs         = require("fs");
const path       = require("path");
const jwt        = require("jsonwebtoken");
const bcrypt     = require("bcryptjs");
const multer     = require("multer");
const { v4: uuidv4 } = require("uuid");

const app  = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "reminiscent_dev_secret_change_in_prod";

// ── Data paths ────────────────────────────────────────────────
const DATA_DIR     = path.join(__dirname, "data");
const USERS_FILE   = path.join(DATA_DIR, "users.json");
const PROFILES_FILE= path.join(DATA_DIR, "profiles.json");
const PREMIUM_FILE = path.join(DATA_DIR, "premium_log.json");
const UPLOADS_DIR  = path.join(DATA_DIR, "uploads");

// Ensure directories exist
[DATA_DIR, UPLOADS_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Multer (avatar uploads) ───────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename:    (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    cb(null, Date.now() + "-" + Math.random().toString(36).slice(2) + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  }
});

// ── Middleware ────────────────────────────────────────────────
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// CORS
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin",  "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

// Static files
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOADS_DIR));

// ── Data helpers ──────────────────────────────────────────────
function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return {};
    const raw  = fs.readFileSync(USERS_FILE, "utf8").trim();
    if (!raw)  return {};
    const data = JSON.parse(raw);
    // Support both object-keyed { username: {...} } and array formats
    if (Array.isArray(data)) {
      const obj = {};
      data.forEach(u => { if (u.username) obj[u.username] = u; });
      return obj;
    }
    return data;
  } catch(e) { console.error("readUsers error:", e.message); return {}; }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function readProfiles() {
  try {
    if (!fs.existsSync(PROFILES_FILE)) return [];
    const raw  = fs.readFileSync(PROFILES_FILE, "utf8").trim();
    if (!raw)  return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch(e) { console.error("readProfiles error:", e.message); return []; }
}

function writeProfiles(profiles) {
  fs.writeFileSync(PROFILES_FILE, JSON.stringify(profiles, null, 2));
}

function readPremiumLog() {
  try {
    if (!fs.existsSync(PREMIUM_FILE)) return [];
    const raw  = fs.readFileSync(PREMIUM_FILE, "utf8").trim();
    if (!raw)  return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch(e) { return []; }
}

function writePremiumLog(log) {
  fs.writeFileSync(PREMIUM_FILE, JSON.stringify(log, null, 2));
}

// Get merged user+profile object
function getMergedUser(username) {
  const users    = readUsers();
  const profiles = readProfiles();
  const user     = users[username];
  if (!user) return null;
  const profile  = profiles.find(p => p.username === username) || {};
  return Object.assign({}, profile, {
    username:  user.username,
    email:     user.email,
    isAdmin:   !!user.isAdmin,
    isPremium: !!user.isPremium,
  });
}

// ── JWT middleware ────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const header = req.headers.authorization || "";
  const token  = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch(e) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function adminMiddleware(req, res, next) {
  authMiddleware(req, res, () => {
    if (!req.user.isAdmin) return res.status(403).json({ error: "Admin access required" });
    next();
  });
}

// ── Badge definitions ─────────────────────────────────────────
const BADGES = {
  member:    { title: "Member",    desc: "Joined the community",        icon: "/badges/icon_pinneds.PNG" },
  premium:   { title: "Premium",   desc: "Premium subscriber",          icon: "/badges/vip.gif" },
  verified:  { title: "Verified",  desc: "Verified account",            icon: "/badges/proultimate.PNG" },
  developer: { title: "Developer", desc: "Platform developer",          icon: "/badges/Builder12.PNG" },
  admin:     { title: "Admin",     desc: "Platform administrator",      icon: "/badges/icon_discord_staff.PNG" },
  owner:     { title: "Owner",     desc: "Platform owner",              icon: "/badges/PARTNERED_SERVER_OWNER90.PNG" },
  og:        { title: "OG",        desc: "Original member",             icon: "/badges/Moon.gif" },
  supporter: { title: "Supporter", desc: "Community supporter",         icon: "/badges/serverbooster26.PNG" },
  artist:    { title: "Artist",    desc: "Creative artist",             icon: "/badges/Couteau.gif" },
  streamer:  { title: "Streamer",  desc: "Content streamer",            icon: "/badges/music75.PNG" },
};

// ── Password migration helper ─────────────────────────────────
async function ensureHashedPassword(user) {
  // If password doesn't look like a bcrypt hash, hash it
  if (user.password && !user.password.startsWith("$2")) {
    user.password = await bcrypt.hash(user.password, 10);
  }
  return user;
}

// ── Auth routes ───────────────────────────────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username) return res.status(400).json({ error: "Username is required", field: "username" });
    if (!email)    return res.status(400).json({ error: "Email is required",    field: "email" });
    if (!password) return res.status(400).json({ error: "Password is required", field: "password" });
    if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters", field: "password" });
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      return res.status(400).json({ error: "Username must be 3–20 characters (letters, numbers, _)", field: "username" });
    }

    const users    = readUsers();
    const profiles = readProfiles();

    if (users[username.toLowerCase()]) {
      return res.status(400).json({ error: "Username already taken", field: "username" });
    }
    if (Object.values(users).some(u => u.email && u.email.toLowerCase() === email.toLowerCase())) {
      return res.status(400).json({ error: "Email already registered", field: "email" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = uuidv4();
    const now    = new Date().toISOString();

    users[username] = {
      username,
      email,
      password: hashedPassword,
      isAdmin:  false,
      isPremium:false,
      createdAt:now,
    };
    writeUsers(users);

    profiles.push({
      userId,
      username,
      email,
      displayName:     username,
      bio:             "",
      avatar:          "",
      background:      "",
      backgroundColor: "#050508",
      backgroundType:  "solid",
      accentColor:     "#a855f7",
      textColor:       "#ffffff",
      location:        "",
      socialLinks:     [],
      customLinks:     [],
      badges:          ["member"],
      profileViews:    0,
      createdAt:       now,
      updatedAt:       now,
      settings:        { showBadges: true, showViews: true, showLocation: true },
      glowSettings:    { username: true, socials: true, badges: true },
      effects:         { particles: false, glow: true, animation: "fadeIn" },
      usernameEffect:  "none",
    });
    writeProfiles(profiles);

    const token = jwt.sign(
      { username, isAdmin: false },
      JWT_SECRET,
      { expiresIn: "30d" }
    );

    res.json({
      token,
      user: { username, email, displayName: username, isAdmin: false, isPremium: false }
    });
  } catch(e) {
    console.error("Register error:", e);
    res.status(500).json({ error: "Registration failed" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { login, password } = req.body;
    if (!login || !password) {
      return res.status(400).json({ error: "Username/email and password are required" });
    }

    const users = readUsers();
    // Find by username or email
    let user = users[login];
    if (!user) {
      user = Object.values(users).find(u => u.email && u.email.toLowerCase() === login.toLowerCase());
    }
    if (!user) return res.status(401).json({ error: "Invalid username or password" });

    // Migrate plaintext password on first login
    if (!user.password.startsWith("$2")) {
      if (user.password !== password) return res.status(401).json({ error: "Invalid username or password" });
      user.password = await bcrypt.hash(password, 10);
      users[user.username] = user;
      writeUsers(users);
    } else {
      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(401).json({ error: "Invalid username or password" });
    }

    const profiles = readProfiles();
    const profile  = profiles.find(p => p.username === user.username) || {};

    const token = jwt.sign(
      { username: user.username, isAdmin: !!user.isAdmin },
      JWT_SECRET,
      { expiresIn: "30d" }
    );

    res.json({
      token,
      user: {
        username:    user.username,
        email:       user.email,
        displayName: profile.displayName || user.username,
        avatar:      profile.avatar || "",
        isAdmin:     !!user.isAdmin,
        isPremium:   !!user.isPremium,
      }
    });
  } catch(e) {
    console.error("Login error:", e);
    res.status(500).json({ error: "Login failed" });
  }
});

// ── Profile routes ────────────────────────────────────────────
app.get("/api/profile/me", authMiddleware, (req, res) => {
  try {
    const profiles = readProfiles();
    const users    = readUsers();
    const profile  = profiles.find(p => p.username === req.user.username);
    const user     = users[req.user.username];
    if (!profile) return res.status(404).json({ error: "Profile not found" });
    res.json(Object.assign({}, profile, {
      email:     user ? user.email     : "",
      isAdmin:   user ? !!user.isAdmin : false,
      isPremium: user ? !!user.isPremium: false,
    }));
  } catch(e) {
    console.error("GET /api/profile/me error:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.put("/api/profile/me", authMiddleware, (req, res) => {
  try {
    const profiles = readProfiles();
    const idx      = profiles.findIndex(p => p.username === req.user.username);
    if (idx === -1) return res.status(404).json({ error: "Profile not found" });

    const allowed = [
      "displayName","bio","location","avatar",
      "accentColor","textColor","backgroundColor","backgroundType","background",
      "socialLinks","customLinks","settings","glowSettings","effects",
      "usernameEffect","profileLayout","songTitle","songUrl","cursor"
    ];

    allowed.forEach(key => {
      if (req.body[key] !== undefined) profiles[idx][key] = req.body[key];
    });
    profiles[idx].updatedAt = new Date().toISOString();
    writeProfiles(profiles);
    res.json(profiles[idx]);
  } catch(e) {
    console.error("PUT /api/profile/me error:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Avatar upload
app.post("/api/profile/avatar", authMiddleware, upload.single("avatar"), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const avatarUrl = "/uploads/" + req.file.filename;

    const profiles = readProfiles();
    const idx      = profiles.findIndex(p => p.username === req.user.username);
    if (idx !== -1) {
      profiles[idx].avatar    = avatarUrl;
      profiles[idx].updatedAt = new Date().toISOString();
      writeProfiles(profiles);
    }

    // Update user object too
    const users = readUsers();
    if (users[req.user.username]) {
      users[req.user.username].avatar = avatarUrl;
      writeUsers(users);
    }

    res.json({ avatar: avatarUrl });
  } catch(e) {
    console.error("Avatar upload error:", e);
    res.status(500).json({ error: "Upload failed" });
  }
});

// Public profile (increments view count)
app.get("/api/profile/:username", (req, res) => {
  try {
    const { username } = req.params;
    const profiles = readProfiles();
    const users    = readUsers();
    const idx      = profiles.findIndex(p => p.username === username);
    if (idx === -1) return res.status(404).json({ error: "Profile not found" });

    // Increment views
    profiles[idx].profileViews = (profiles[idx].profileViews || 0) + 1;
    writeProfiles(profiles);

    const user = users[username] || {};
    const profile = profiles[idx];

    // Attach badge data for rendering
    const badgeData = {};
    (profile.badges || []).forEach(b => {
      if (BADGES[b]) badgeData[b] = BADGES[b];
    });

    // Return public-safe profile
    const { password: _pw, ...safeUser } = user;
    res.json(Object.assign({}, profile, {
      email:     user.email || "",
      isAdmin:   !!user.isAdmin,
      isPremium: !!user.isPremium,
      badgeData,
    }));
  } catch(e) {
    console.error("GET /api/profile/:username error:", e);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Search route ──────────────────────────────────────────────
app.get("/api/search", (req, res) => {
  try {
    const q = (req.query.q || "").toLowerCase().trim();
    if (!q) return res.json([]);

    const profiles = readProfiles();
    const results  = profiles
      .filter(p =>
        p.username.toLowerCase().includes(q) ||
        (p.displayName || "").toLowerCase().includes(q) ||
        (p.bio || "").toLowerCase().includes(q)
      )
      .slice(0, 10)
      .map(p => ({
        username:    p.username,
        displayName: p.displayName || p.username,
        bio:         p.bio || "",
        avatar:      p.avatar || "",
      }));

    res.json(results);
  } catch(e) {
    console.error("Search error:", e);
    res.status(500).json({ error: "Search failed" });
  }
});

// ── Badges route ──────────────────────────────────────────────
app.get("/api/badges", (req, res) => {
  res.json(BADGES);
});

// ── Admin routes ──────────────────────────────────────────────
app.get("/api/admin/stats", adminMiddleware, (req, res) => {
  try {
    const users    = readUsers();
    const profiles = readProfiles();
    const userList = Object.values(users);
    res.json({
      userCount:    userList.length,
      premiumCount: userList.filter(u => u.isPremium).length,
      totalViews:   profiles.reduce((sum, p) => sum + (p.profileViews || 0), 0),
    });
  } catch(e) {
    res.status(500).json({ error: "Failed to get stats" });
  }
});

app.get("/api/admin/users", adminMiddleware, (req, res) => {
  try {
    const users    = readUsers();
    const profiles = readProfiles();
    const result   = Object.values(users).map(u => {
      const profile = profiles.find(p => p.username === u.username) || {};
      return {
        username:    u.username,
        email:       u.email || "",
        isAdmin:     !!u.isAdmin,
        isPremium:   !!u.isPremium,
        badges:      profile.badges || [],
        profileViews:profile.profileViews || 0,
        avatar:      profile.avatar || "",
        createdAt:   u.createdAt || profile.createdAt || "",
      };
    });
    res.json(result);
  } catch(e) {
    res.status(500).json({ error: "Failed to get users" });
  }
});

app.get("/api/admin/badges", adminMiddleware, (req, res) => {
  res.json(BADGES);
});

app.post("/api/admin/update-user", adminMiddleware, async (req, res) => {
  try {
    const { username, badges, isPremium, isAdmin, newPassword } = req.body;
    if (!username) return res.status(400).json({ error: "Username required" });

    const users    = readUsers();
    const profiles = readProfiles();

    if (!users[username]) return res.status(404).json({ error: "User not found" });

    // Update user record
    if (isPremium  !== undefined) users[username].isPremium = !!isPremium;
    if (isAdmin    !== undefined) users[username].isAdmin   = !!isAdmin;
    if (newPassword && newPassword.trim()) {
      users[username].password = await bcrypt.hash(newPassword, 10);
    }
    writeUsers(users);

    // Update profile badges
    const idx = profiles.findIndex(p => p.username === username);
    if (idx !== -1) {
      if (badges !== undefined) profiles[idx].badges = badges;
      // Sync premium badge
      const hasPremiumBadge = (profiles[idx].badges || []).includes("premium");
      if (isPremium && !hasPremiumBadge) profiles[idx].badges.push("premium");
      if (!isPremium && hasPremiumBadge) profiles[idx].badges = profiles[idx].badges.filter(b => b !== "premium");
      profiles[idx].updatedAt = new Date().toISOString();
      writeProfiles(profiles);
    }

    // Log premium changes
    if (isPremium !== undefined) {
      const log = readPremiumLog();
      log.push({
        username,
        action:    isPremium ? "granted" : "revoked",
        by:        req.user.username,
        timestamp: new Date().toISOString(),
      });
      writePremiumLog(log);
    }

    res.json({ success: true });
  } catch(e) {
    console.error("Admin update-user error:", e);
    res.status(500).json({ error: "Update failed" });
  }
});

app.get("/api/admin/premium-log", adminMiddleware, (req, res) => {
  res.json(readPremiumLog());
});

// ── SPA / profile routing ─────────────────────────────────────
// Serve profile.html for /:username routes (not /api, not /uploads, not static files)
app.get("/:username", (req, res, next) => {
  const { username } = req.params;
  // Skip API routes, static assets, and reserved paths
  if (
    username.startsWith("api") ||
    username.startsWith("uploads") ||
    username.includes(".") ||
    ["login", "signup", "dashboard", "customize", "links", "admin", "badges", "premium", "profile"].includes(username)
  ) {
    return next();
  }
  res.sendFile(path.join(__dirname, "public", "profile.html"));
});

// ── Error handler ─────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message || err);
  res.status(500).json({ error: "Internal server error" });
});

// ── Start server ──────────────────────────────────────────────
app.listen(PORT, () => {
  console.log("reminiscent server running on port " + PORT);
});

module.exports = app;
