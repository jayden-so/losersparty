import "dotenv/config";
import express from "express";
import session from "express-session";
import SQLiteStoreFactory from "connect-sqlite3";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;
if (production && (!sessionSecret || sessionSecret.length < 32)) {
  throw new Error("Set SESSION_SECRET to a random value of at least 32 characters.");
}
const secret = sessionSecret || "development-only-change-this-session-secret";
const dataDir = path.resolve(process.env.DATA_DIR || "./data");
const uploadDir = path.resolve(process.env.UPLOAD_DIR || "./uploads");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const db = new Database(path.join(dataDir, "reminiscent.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    banner_url TEXT NOT NULL DEFAULT '',
    background_url TEXT NOT NULL DEFAULT '',
    audio_url TEXT NOT NULL DEFAULT '',
    discord TEXT NOT NULL DEFAULT '',
    instagram TEXT NOT NULL DEFAULT '',
    github TEXT NOT NULL DEFAULT '',
    telegram TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const SQLiteStore = SQLiteStoreFactory(session);
app.set("trust proxy", production ? 1 : false);
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({ extended: false, limit: "40kb" }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: dataDir, table: "sessions" }),
  name: "reminiscent.sid",
  secret,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: production, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 7 }
}));
app.use("/uploads", express.static(uploadDir, { fallthrough: false, maxAge: production ? "7d" : 0 }));
app.use(express.static(__dirname, { index: "index.html", extensions: ["html"] }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many attempts. Try again later." } });
const reserved = new Set(["api","login","register","logout","dashboard","editor","admin","uploads","assets","favicon.ico","profile.html","index.html"]);
const usernamePattern = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,23}$/;
const profileFields = ["display_name","status","bio","discord","instagram","github","telegram"];
const urlFields = ["discord","instagram","github","telegram"];
function cleanText(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function safeUrl(value) {
  const s = cleanText(value, 500);
  if (!s) return "";
  if (/^\\/uploads\\/[a-zA-Z0-9-]+\\.(jpg|jpeg|png|gif|webp|avif|mp4|webm|mp3|ogg|wav|aac)$/i.test(s)) return s;
  try { const u = new URL(s); return ["https:","http:"].includes(u.protocol) ? u.toString() : null; }
  catch { return null; }
}
function csrf(req, res, next) {
  const supplied = req.get("x-csrf-token");
  if (!req.session.csrfToken || !supplied || supplied !== req.session.csrfToken) return res.status(403).json({ error: "Session check failed. Refresh and try again." });
  next();
}
function requireUser(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please log in first." });
  next();
}
function profileFor(userId) {
  return db.prepare("SELECT display_name,status,bio,avatar_url,banner_url,background_url,audio_url,discord,instagram,github,telegram FROM profiles WHERE user_id=?").get(userId);
}
function publicProfile(username) {
  return db.prepare(`SELECT u.username,p.display_name,p.status,p.bio,p.avatar_url,p.banner_url,p.background_url,p.audio_url,p.discord,p.instagram,p.github,p.telegram
    FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.username=? COLLATE NOCASE`).get(username);
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "reminiscent", version: "1.0.0" }));
app.get("/api/auth/me", (req, res) => {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString("hex");
  if (!req.session.userId) return res.json({ authenticated: false, csrfToken: req.session.csrfToken });
  const user = db.prepare("SELECT id,username,is_admin FROM users WHERE id=?").get(req.session.userId);
  if (!user) { req.session.destroy(() => {}); return res.json({ authenticated: false, csrfToken: req.session.csrfToken }); }
  res.json({ authenticated: true, user: { id: user.id, username: user.username, isAdmin: !!user.is_admin }, profile: profileFor(user.id), csrfToken: req.session.csrfToken });
});
app.post("/api/auth/register", authLimiter, csrf, async (req, res) => {
  const username = cleanText(req.body.username, 24);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!usernamePattern.test(username) || reserved.has(username.toLowerCase())) return res.status(400).json({ error: "Username must be 3–24 characters and cannot use a reserved name." });
  if (password.length < 10 || password.length > 128) return res.status(400).json({ error: "Password must be between 10 and 128 characters." });
  const hash = await bcrypt.hash(password, 12);
  try {
    const isAdmin = process.env.ADMIN_USERNAME && username.toLowerCase() === process.env.ADMIN_USERNAME.toLowerCase() ? 1 : 0;
    const result = db.prepare("INSERT INTO users(username,password_hash,is_admin) VALUES(?,?,?)").run(username, hash, isAdmin);
    db.prepare("INSERT INTO profiles(user_id,display_name) VALUES(?,?)").run(result.lastInsertRowid, username);
    req.session.userId = Number(result.lastInsertRowid);
    req.session.csrfToken = crypto.randomBytes(24).toString("hex");
    res.status(201).json({ ok: true, username });
  } catch (error) {
    if (String(error.code).includes("SQLITE_CONSTRAINT")) return res.status(409).json({ error: "That username is already taken." });
    throw error;
  }
});
app.post("/api/auth/login", authLimiter, csrf, async (req, res) => {
  const username = cleanText(req.body.username, 24);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const user = db.prepare("SELECT id,password_hash FROM users WHERE username=? COLLATE NOCASE").get(username);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: "Invalid username or password." });
  req.session.regenerate(error => {
    if (error) return res.status(500).json({ error: "Could not start a session." });
    req.session.userId = user.id;
    req.session.csrfToken = crypto.randomBytes(24).toString("hex");
    res.json({ ok: true });
  });
});
app.post("/api/auth/logout", requireUser, csrf, (req, res) => req.session.destroy(error => {
  if (error) return res.status(500).json({ error: "Could not log out." });
  res.clearCookie("reminiscent.sid", { httpOnly: true, secure: production, sameSite: "lax" });
  res.json({ ok: true });
}));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
});
const upload = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image\/(jpeg|png|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|mp3|ogg|wav|mp4|aac|webm))$/i;
    if (!allowed.test(file.mimetype)) return cb(new Error("Unsupported media type."));
    cb(null, true);
  }
});
app.post("/api/media", requireUser, csrf, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a media file first." });
  res.status(201).json({ url: "/uploads/" + req.file.filename, mimeType: req.file.mimetype, size: req.file.size });
});
app.put("/api/profile/me", requireUser, csrf, (req, res) => {
  const body = req.body || {};
  const values = {
    display_name: cleanText(body.display_name, 32),
    status: cleanText(body.status, 90),
    bio: cleanText(body.bio, 500),
    discord: safeUrl(body.discord), instagram: safeUrl(body.instagram),
    github: safeUrl(body.github), telegram: safeUrl(body.telegram),
    avatar_url: safeUrl(body.avatar_url), banner_url: safeUrl(body.banner_url),
    background_url: safeUrl(body.background_url), audio_url: safeUrl(body.audio_url)
  };
  if (Object.values(values).some(v => v === null)) return res.status(400).json({ error: "Links must be valid HTTP or HTTPS URLs." });
  db.prepare(`UPDATE profiles SET display_name=@display_name,status=@status,bio=@bio,discord=@discord,instagram=@instagram,github=@github,telegram=@telegram,avatar_url=@avatar_url,banner_url=@banner_url,background_url=@background_url,audio_url=@audio_url,updated_at=CURRENT_TIMESTAMP WHERE user_id=@userId`).run({ ...values, userId: req.session.userId });
  res.json({ ok: true, profile: profileFor(req.session.userId) });
});
app.get("/api/profile/:username", (req, res) => {
  const username = cleanText(req.params.username, 24);
  if (!usernamePattern.test(username)) return res.status(404).json({ error: "Profile not found." });
  const profile = publicProfile(username);
  if (!profile) return res.status(404).json({ error: "Profile not found." });
  res.json(profile);
});
app.get("/api/admin/users", requireUser, (req, res) => {
  const admin = db.prepare("SELECT is_admin FROM users WHERE id=?").get(req.session.userId);
  if (!admin?.is_admin) return res.status(403).json({ error: "Admin access required." });
  const users = db.prepare("SELECT u.username,u.created_at,p.display_name FROM users u JOIN profiles p ON p.user_id=u.id ORDER BY u.created_at DESC LIMIT 200").all();
  res.json({ users });
});

app.get("/:username", (req, res, next) => {
  const username = req.params.username;
  if (!usernamePattern.test(username) || reserved.has(username.toLowerCase())) return next();
  res.sendFile(path.join(__dirname, "profile.html"));
});
app.get("/dashboard", (_req, res) => res.sendFile(path.join(__dirname, "editor.html")));
app.get("/login", (_req, res) => res.sendFile(path.join(__dirname, "login.html")));
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "File must be 30 MB or smaller." : "Upload failed." });
  if (err) return res.status(400).json({ error: err.message || "Request failed." });
  res.status(500).json({ error: "Server error." });
});
app.listen(PORT, "0.0.0.0", () => console.log(`Reminiscent listening on port ${PORT}`));
