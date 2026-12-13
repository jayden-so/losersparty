import "dotenv/config";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
if (production && (!sessionSecret || sessionSecret.length < 32)) throw new Error("Set a random SESSION_SECRET of at least 32 characters.");
const cloudinaryUrl = process.env.CLOUDINARY_URL;
const hasSplitCloudinaryCredentials = process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET;
if (!cloudinaryUrl && !hasSplitCloudinaryCredentials) throw new Error("Set CLOUDINARY_URL or all three split Cloudinary credentials.");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});
if (cloudinaryUrl) {
  const parsed = new URL(cloudinaryUrl);
  if (parsed.protocol !== "cloudinary:" || !parsed.username || !parsed.password || !parsed.hostname) {
    throw new Error("CLOUDINARY_URL must use cloudinary://API_KEY:API_SECRET@CLOUD_NAME.");
  }
  cloudinary.config({
    cloud_name: parsed.hostname,
    api_key: decodeURIComponent(parsed.username),
    api_secret: decodeURIComponent(parsed.password),
    secure: true
  });
} else {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

await pool.query(`
  CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(24) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique ON users (LOWER(username));
  CREATE TABLE IF NOT EXISTS profiles (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(32) NOT NULL DEFAULT '',
    status VARCHAR(90) NOT NULL DEFAULT '',
    bio VARCHAR(500) NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    banner_url TEXT NOT NULL DEFAULT '',
    background_url TEXT NOT NULL DEFAULT '',
    audio_url TEXT NOT NULL DEFAULT '',
    discord TEXT NOT NULL DEFAULT '',
    instagram TEXT NOT NULL DEFAULT '',
    github TEXT NOT NULL DEFAULT '',
    telegram TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);

const PgStore = connectPgSimple(session);
app.set("trust proxy", production ? 1 : false);
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(express.json({ limit: "40kb" }));
app.use(express.urlencoded({ extended: false, limit: "40kb" }));
app.use(session({
  store: new PgStore({ pool, tableName: "user_sessions", createTableIfMissing: true }),
  name: "reminiscent.sid",
  secret: sessionSecret || "development-only-change-this-session-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: production, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.static(__dirname, { index: "index.html", extensions: ["html"] }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false });
const reserved = new Set(["api","login","register","logout","dashboard","editor","admin","uploads","assets","favicon.ico","profile.html","index.html"]);
const usernamePattern = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,23}$/;
function cleanText(value, max) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function safeUrl(value) {
  const s = cleanText(value, 1000);
  if (!s) return "";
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
async function profileFor(userId) {
  const { rows } = await pool.query("SELECT display_name,status,bio,avatar_url,banner_url,background_url,audio_url,discord,instagram,github,telegram FROM profiles WHERE user_id=$1", [userId]);
  return rows[0] || null;
}
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = /^(image\/(jpeg|png|gif|webp|avif)|video\/(mp4|webm)|audio\/(mpeg|mp3|ogg|wav|mp4|aac|webm))$/i;
    if (!allowed.test(file.mimetype)) return cb(new Error("Unsupported media type."));
    cb(null, true);
  }
});
function uploadToCloudinary(file) {
  return new Promise((resolve, reject) => {
    const resourceType = file.mimetype.startsWith("video/") || file.mimetype.startsWith("audio/") ? "video" : "image";
    const stream = cloudinary.uploader.upload_stream({
      folder: "reminiscent/profiles",
      resource_type: resourceType,
      use_filename: false,
      unique_filename: true
    }, (error, result) => error ? reject(error) : resolve(result));
    stream.end(file.buffer);
  });
}

app.get("/api/health", async (_req, res) => {
  try { await pool.query("SELECT 1"); res.json({ ok: true, service: "reminiscent", database: "connected" }); }
  catch { res.status(503).json({ ok: false, database: "unavailable" }); }
});
app.get("/api/auth/me", async (req, res) => {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(24).toString("hex");
  if (!req.session.userId) return res.json({ authenticated: false, csrfToken: req.session.csrfToken });
  const { rows } = await pool.query("SELECT id,username,is_admin FROM users WHERE id=$1", [req.session.userId]);
  const user = rows[0];
  if (!user) { req.session.destroy(() => {}); return res.json({ authenticated: false, csrfToken: req.session.csrfToken }); }
  res.json({ authenticated: true, user: { id: user.id, username: user.username, isAdmin: user.is_admin }, profile: await profileFor(user.id), csrfToken: req.session.csrfToken });
});
app.post("/api/auth/register", authLimiter, csrf, async (req, res) => {
  const username = cleanText(req.body.username, 24);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!usernamePattern.test(username) || reserved.has(username.toLowerCase())) return res.status(400).json({ error: "Username must be 3–24 characters and cannot use a reserved name." });
  if (password.length < 10 || password.length > 128) return res.status(400).json({ error: "Password must be between 10 and 128 characters." });
  const hash = await bcrypt.hash(password, 12);
  try {
    const result = await pool.query("INSERT INTO users(username,password_hash) VALUES($1,$2) RETURNING id", [username, hash]);
    await pool.query("INSERT INTO profiles(user_id,display_name) VALUES($1,$2)", [result.rows[0].id, username]);
    req.session.userId = result.rows[0].id;
    req.session.csrfToken = crypto.randomBytes(24).toString("hex");
    res.status(201).json({ ok: true, username });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "That username is already taken." });
    throw error;
  }
});
app.post("/api/auth/login", authLimiter, csrf, async (req, res) => {
  const username = cleanText(req.body.username, 24);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const { rows } = await pool.query("SELECT id,password_hash FROM users WHERE LOWER(username)=LOWER($1)", [username]);
  const user = rows[0];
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
app.post("/api/media", requireUser, csrf, mediaUpload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a media file first." });
  const result = await uploadToCloudinary(req.file);
  res.status(201).json({ url: result.secure_url, publicId: result.public_id, resourceType: result.resource_type, size: req.file.size });
});
app.put("/api/profile/me", requireUser, csrf, async (req, res) => {
  const b = req.body || {};
  const username = cleanText(b.username, 24);
  if (!usernamePattern.test(username) || reserved.has(username.toLowerCase())) return res.status(400).json({ error: "Username must be 3–24 characters and cannot use a reserved name." });
  const values = {
    display_name: cleanText(b.display_name, 32), status: cleanText(b.status, 90), bio: cleanText(b.bio, 500),
    discord: safeUrl(b.discord), instagram: safeUrl(b.instagram), github: safeUrl(b.github), telegram: safeUrl(b.telegram),
    avatar_url: safeUrl(b.avatar_url), banner_url: safeUrl(b.banner_url), background_url: safeUrl(b.background_url), audio_url: safeUrl(b.audio_url)
  };
  if (Object.values(values).some(v => v === null)) return res.status(400).json({ error: "Links must be valid HTTP or HTTPS URLs." });
  try {
    await pool.query("UPDATE users SET username=$1 WHERE id=$2", [username, req.session.userId]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "That username is already taken." });
    throw error;
  }
  await pool.query(`UPDATE profiles SET display_name=$1,status=$2,bio=$3,discord=$4,instagram=$5,github=$6,telegram=$7,avatar_url=$8,banner_url=$9,background_url=$10,audio_url=$11,updated_at=NOW() WHERE user_id=$12`,
    [values.display_name,values.status,values.bio,values.discord,values.instagram,values.github,values.telegram,values.avatar_url,values.banner_url,values.background_url,values.audio_url,req.session.userId]);
  res.json({ ok: true, username, profile: await profileFor(req.session.userId) });
});
app.get("/api/profile/:username", async (req, res) => {
  const username = cleanText(req.params.username, 24);
  if (!usernamePattern.test(username)) return res.status(404).json({ error: "Profile not found." });
  const { rows } = await pool.query(`SELECT u.username,p.display_name,p.status,p.bio,p.avatar_url,p.banner_url,p.background_url,p.audio_url,p.discord,p.instagram,p.github,p.telegram FROM users u JOIN profiles p ON p.user_id=u.id WHERE LOWER(u.username)=LOWER($1)`, [username]);
  if (!rows[0]) return res.status(404).json({ error: "Profile not found." });
  res.json(rows[0]);
});
app.get("/api/admin/users", requireUser, async (req, res) => {
  const { rows: admins } = await pool.query("SELECT is_admin FROM users WHERE id=$1", [req.session.userId]);
  if (!admins[0]?.is_admin) return res.status(403).json({ error: "Admin access required." });
  const { rows } = await pool.query("SELECT u.username,u.created_at,p.display_name FROM users u JOIN profiles p ON p.user_id=u.id ORDER BY u.created_at DESC LIMIT 200");
  res.json({ users: rows });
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
