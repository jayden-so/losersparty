const express = require("express");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const { MongoClient } = require("mongodb");
const FormData = require("form-data");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Body Parser ───────────────────────────────────────────────────────────────
app.use(express.json({
  limit: "25mb",
  type: ["application/json", "text/plain"]
}));

// ── DB ────────────────────────────────────────────────────────────────────────
let _client = null;
let _db = null;

async function getDB() {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    throw new Error("MONGO_URI env var is not set");
  }

  if (_db) {
    try {
      await _client.db("admin").command({ ping: 1 });
      return _db;
    } catch {
      _client = null;
      _db = null;
    }
  }

  _client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000
  });

  await _client.connect();

  _db = _client.db("reminiscent");

  return _db;
}

// ── Secrets ───────────────────────────────────────────────────────────────────
const DEV_SECRET = "reminiscent-dev-only-secret-do-not-use-in-production-32x";

function getSecret() {
  const s = process.env.TOKEN_SECRET;

  if (!s) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("TOKEN_SECRET required");
    }

    return DEV_SECRET;
  }

  if (s.length < 32) {
    throw new Error("TOKEN_SECRET must be ≥ 32 chars");
  }

  return s;
}

// ── Passwords ─────────────────────────────────────────────────────────────────
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");

  const hash = crypto
    .pbkdf2Sync(plain, salt, 100000, 64, "sha512")
    .toString("hex");

  return `${salt}:${hash}`;
}

function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(":")) {
    return plain === stored;
  }

  const idx = stored.indexOf(":");

  const salt = stored.slice(0, idx);
  const hash = stored.slice(idx + 1);

  const derived = crypto
    .pbkdf2Sync(plain, salt, 100000, 64, "sha512")
    .toString("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(hash, "hex"),
      Buffer.from(derived, "hex")
    );
  } catch {
    return false;
  }
}

// ── Tokens ────────────────────────────────────────────────────────────────────
const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;

function signToken(username) {
  const payload = `${username.toLowerCase()}:${Date.now()}`;

  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("hex");

  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

function verifyToken(raw) {
  try {
    const token = (raw || "").trim();

    if (!token) return null;

    const decoded = Buffer.from(token, "base64url").toString("utf8");

    const lastColon = decoded.lastIndexOf(":");

    if (lastColon < 0) return null;

    const sig = decoded.slice(lastColon + 1);
    const payload = decoded.slice(0, lastColon);

    const secondColon = payload.lastIndexOf(":");

    if (secondColon < 0) return null;

    const username = payload.slice(0, secondColon);
    const ts = payload.slice(secondColon + 1);

    if (!username || !/^\d+$/.test(ts)) {
      return null;
    }

    const expected = crypto
      .createHmac("sha256", getSecret())
      .update(payload)
      .digest("hex");

    if (sig.length !== expected.length) {
      return null;
    }

    if (
      !crypto.timingSafeEqual(
        Buffer.from(sig, "hex"),
        Buffer.from(expected, "hex")
      )
    ) {
      return null;
    }

    if (Date.now() - parseInt(ts, 10) > TOKEN_TTL) {
      return null;
    }

    return username.toLowerCase();

  } catch {
    return null;
  }
}

// ── Auth ──────────────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const h = req.headers.authorization || "";

  const token = h.startsWith("Bearer ")
    ? h.slice(7).trim()
    : null;

  const user = token
    ? verifyToken(token)
    : null;

  if (!user) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  req.username = user;

  next();
}

// ── Static ────────────────────────────────────────────────────────────────────
const PUBLIC_DIR = [
  path.join(__dirname, "public"),
  path.join(process.cwd(), "public")
].find(p => fs.existsSync(p)) || path.join(__dirname, "public");

app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, fp) {
    if (fp.endsWith(".css")) {
      res.setHeader("Content-Type", "text/css; charset=utf-8");
    }

    if (fp.endsWith(".js")) {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    }

    if (fp.endsWith(".html")) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
    }
  }
}));

// ── Register ──────────────────────────────────────────────────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body || {};

    if (!username || !email || !password) {
      return res.status(400).json({
        error: "All fields are required"
      });
    }

    const db = await getDB();

    const lc = username.toLowerCase();
    const lem = email.toLowerCase();

    const existing = await db.collection("users").findOne({
      $or: [
        { username: lc },
        { email: lem }
      ]
    });

    if (existing) {
      return res.status(409).json({
        error: "Username or email already exists"
      });
    }

    await db.collection("users").insertOne({
      username: lc,
      email: lem,
      password: hashPassword(password),
      createdAt: new Date().toISOString()
    });

    await db.collection("profiles").updateOne(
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

    return res.json({
      token: signToken(lc),
      user: {
        username: lc,
        email: lem
      }
    });

  } catch (err) {
    console.error("[register]", err);

    return res.status(500).json({
      error: "Registration failed"
    });
  }
});

// ── Login ─────────────────────────────────────────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  try {
    const { login, password } = req.body || {};

    if (!login || !password) {
      return res.status(400).json({
        error: "Missing login credentials"
      });
    }

    const db = await getDB();

    const lc = login.toLowerCase().trim();

    const user = await db.collection("users").findOne({
      $or: [
        { username: lc },
        { email: lc }
      ]
    });

    if (!user || !verifyPassword(password, user.password)) {
      return res.status(401).json({
        error: "Invalid username or password"
      });
    }

    return res.json({
      token: signToken(user.username),
      user: {
        username: user.username,
        email: user.email
      }
    });

  } catch (err) {
    console.error("[login]", err);

    return res.status(500).json({
      error: "Login failed"
    });
  }
});

// ── Upload ────────────────────────────────────────────────────────────────────
app.post("/api/upload", requireAuth, async (req, res) => {
  try {
    const body = req.body || {};

    console.log("[upload]", {
      hasBody: !!req.body,
      keys: Object.keys(body)
    });

    const { file, name } = body;

    if (!file || !name) {
      return res.status(400).json({
        error: "Missing file or name"
      });
    }

    if (!file.startsWith("data:")) {
      return res.status(400).json({
        error: "Invalid file format"
      });
    }

    const {
      CLOUDINARY_CLOUD_NAME: cloud,
      CLOUDINARY_API_KEY: key,
      CLOUDINARY_API_SECRET: secret
    } = process.env;

    if (!cloud || !key || !secret) {
      return res.status(500).json({
        error: "Cloudinary env vars missing"
      });
    }

    const ts = Math.floor(Date.now() / 1000);

    const sig = crypto
      .createHash("sha256")
      .update(`folder=reminiscent&timestamp=${ts}${secret}`)
      .digest("hex");

    const form = new FormData();

    form.append("file", file);
    form.append("timestamp", String(ts));
    form.append("api_key", key);
    form.append("signature", sig);
    form.append("folder", "reminiscent");

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloud}/auto/upload`,
      {
        method: "POST",
        body: form,
        headers: form.getHeaders()
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("[cloudinary]", data);

      return res.status(500).json({
        error: "Cloudinary upload failed"
      });
    }

    return res.json({
      url: data.secure_url
    });

  } catch (err) {
    console.error("[upload crash]", err);

    return res.status(500).json({
      error: "Upload crashed"
    });
  }
});

// ── Badges ────────────────────────────────────────────────────────────────────
app.get("/api/admin/badges", (_req, res) => {
  return res.json({
    owner: {
      icon: "/badges/PARTNERED_SERVER_OWNER90.PNG",
      title: "Owner"
    },
    admin: {
      icon: "/badges/Mods.gif",
      title: "Staff"
    }
  });
});

// ── Username Routes ───────────────────────────────────────────────────────────
const RESERVED = new Set([
  "admin",
  "badges",
  "customize",
  "dashboard",
  "icons",
  "image-host",
  "index",
  "login",
  "premium",
  "profile",
  "signup",
  "templates",
  "links"
]);

app.get("/:username", (req, res, next) => {
  const u = req.params.username;

  if (
    RESERVED.has(u) ||
    u.includes(".") ||
    u.startsWith("api")
  ) {
    return next();
  }

  if (/^[a-zA-Z0-9_]{1,20}$/.test(u)) {
    return res.sendFile(
      path.join(PUBLIC_DIR, "profile.html")
    );
  }

  next();
});

// ── Fallback ──────────────────────────────────────────────────────────────────
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({
      error: "Not found"
    });
  }

  return res.sendFile(
    path.join(PUBLIC_DIR, "index.html")
  );
});

// ── Export ────────────────────────────────────────────────────────────────────
module.exports = app;

// ── Local Dev ─────────────────────────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`✦ reminiscent running on :${PORT}`);
  });
}
