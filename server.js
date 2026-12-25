/* ==========================================================================
   মোঃ ইদ্রিস আলী — কুলাঘাট ইউনিয়ন পরিষদ, সদর, লালমনিরহাট
   Pure Node.js Server with Dual Database Support:
   - Hostnin MySQL (mysql2) when DB_HOST / MYSQL_HOST / DATABASE_URL is set
   - Automatic SQLite fallback (data/kulaghat.db) for local testing
   ========================================================================== */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Zero-dependency .env loader (supports either Hostnin Env Vars UI or a .env file)
const envPath = path.resolve(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

const db = require("./db");

const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Kulaghat@2026";
const PUBLIC_DIR = path.resolve(__dirname, "public");
const MAX_BODY_BYTES = 10 * 1024 * 1024;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_VERIFY = 60;
const RATE_LIMIT_MAX_MSG = 10;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon"
};

const rateBuckets = new Map();

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

async function isAuthenticated(req) {
  const cookies = parseCookies(req);
  return db.isValidSession(cookies.admin_session);
}

function verifyPassword(input) {
  const a = crypto.createHash("sha256").update(String(input || "")).digest();
  const b = crypto.createHash("sha256").update(String(ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(a, b);
}

function checkRateLimit(req, bucketName, maxCount) {
  const ip = `${bucketName}:${req.socket.remoteAddress || "unknown"}`;
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count <= maxCount;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        return reject(new Error("ফাইলের আকার সর্বোচ্চ ১০ এমবি হতে পারে।"));
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("অবৈধ JSON ডেটা পাঠানো হয়েছে।"));
      }
    });
    req.on("error", reject);
  });
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim()); cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvToVoters(csvText) {
  const cleaned = String(csvText || "").replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error("CSV ফাইলে শিরোনামসহ কমপক্ষে ২টি সারি থাকতে হবে।");

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const findCol = (aliases) => headers.findIndex((h) => aliases.some((a) => h.includes(a)));

  const idxSerial = findCol(["serial", "ক্রমিক", "sl"]);
  const idxName = findCol(["name", "নাম"]);
  const idxFather = findCol(["father", "husband", "পিতা", "স্বামী"]);
  const idxMother = findCol(["mother", "মাতা"]);
  const idxWard = findCol(["ward", "ওয়ার্ড", "ওয়ার্ড"]);
  const idxVoterNo = findCol(["voter", "nid", "ভোটার", "এনআইডি"]);
  const idxVillage = findCol(["village", "area", "গ্রাম", "এলাকা", "ঠিকানা"]);
  const idxCenter = findCol(["center", "centre", "কেন্দ্র"]);

  const parsed = lines.slice(1).map((line, i) => {
    const cols = parseCsvLine(line);
    return {
      id: `v-${Date.now()}-${i}`,
      serial: idxSerial >= 0 ? cols[idxSerial] : db.toBnDigits(i + 1),
      name: idxName >= 0 ? cols[idxName] : (cols[0] || ""),
      father: idxFather >= 0 ? cols[idxFather] : "",
      mother: idxMother >= 0 ? cols[idxMother] : "",
      ward: idxWard >= 0 ? db.normalizeWard(cols[idxWard]) || cols[idxWard] : "",
      voter_no: idxVoterNo >= 0 ? cols[idxVoterNo] : "",
      village: idxVillage >= 0 ? cols[idxVillage] : "",
      center: idxCenter >= 0 ? cols[idxCenter] : ""
    };
  }).filter((v) => v.name.trim().length > 0);

  if (parsed.length === 0) throw new Error("CSV ফাইলে কোনো বৈধ ভোটার তথ্য পাওয়া যায়নি।");
  return parsed;
}

let initPromise = db.init().catch((err) => {
  console.error("Database initialization failed:", err.message);
  throw err;
});

const server = http.createServer(async (req, res) => {
  try {
    await initPromise;
  } catch (err) {
    return sendJson(res, 500, { error: "ডেটাবেজ সংযোগে সমস্যা হয়েছে: " + err.message });
  }

  const reqUrl = new URL(req.url || "/", `http://${req.headers.host || HOST}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  try {
    // ---- PUBLIC API ----
    if (pathname === "/api/voters/stats" && req.method === "GET") {
      return sendJson(res, 200, await db.getStats());
    }

    if (pathname === "/api/voters/verify" && req.method === "GET") {
      if (!checkRateLimit(req, "verify", RATE_LIMIT_MAX_VERIFY)) {
        return sendJson(res, 429, { error: "অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।" });
      }
      const rawQuery = (reqUrl.searchParams.get("q") || "").trim();
      const rawWard = (reqUrl.searchParams.get("ward") || "").trim();
      const serial = (reqUrl.searchParams.get("serial") || "").trim();
      const name = (reqUrl.searchParams.get("name") || "").trim();
      const father = (reqUrl.searchParams.get("father") || "").trim();
      const mother = (reqUrl.searchParams.get("mother") || "").trim();
      const voter_no = (reqUrl.searchParams.get("voter_no") || "").trim();
      const dob = (reqUrl.searchParams.get("dob") || "").trim();

      const hasFieldFilter = Boolean(serial || name || father || mother || voter_no || dob);
      if (!hasFieldFilter && rawQuery.length < 2) {
        return sendJson(res, 400, {
          error: "তথ্য যাচাই করতে কমপক্ষে যেকোনো একটি ঘর পূরণ করুন অথবা ২টি অক্ষর লিখুন।",
          results: []
        });
      }
      return sendJson(
        res,
        200,
        await db.verifyVoters({ q: rawQuery, ward: rawWard, serial, name, father, mother, voter_no, dob }, rawWard, 25)
      );
    }

    if (pathname === "/api/messages" && req.method === "POST") {
      if (!checkRateLimit(req, "msg", RATE_LIMIT_MAX_MSG)) {
        return sendJson(res, 429, { error: "অতিরিক্ত বার্তা পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।" });
      }
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim();
      const phone = String(body.phone || "").trim();
      const message = String(body.message || "").trim();
      if (!name || !phone || !message) {
        return sendJson(res, 400, { error: "অনুগ্রহ করে নাম, মোবাইল নম্বর এবং আপনার বার্তা পূরণ করুন।" });
      }
      if (phone.length < 8) {
        return sendJson(res, 400, { error: "অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর লিখুন।" });
      }
      if (message.length > 2000) {
        return sendJson(res, 400, { error: "বার্তা সর্বোচ্চ ২০০০ অক্ষরের মধ্যে রাখুন।" });
      }
      const saved = await db.addMessage({ name, phone, ward: body.ward || "", topic: body.topic || "", message });
      return sendJson(res, 201, { ok: true, id: saved.id });
    }

    // ---- ADMIN AUTH API ----
    if (pathname === "/api/admin/status" && req.method === "GET") {
      return sendJson(res, 200, { authenticated: await isAuthenticated(req) });
    }

    if (pathname === "/api/admin/login" && req.method === "POST") {
      const body = await readJsonBody(req);
      if (!verifyPassword(body.password)) {
        return sendJson(res, 401, { error: "ভুল পাসওয়ার্ড! পুনরায় চেষ্টা করুন।" });
      }
      const token = crypto.randomBytes(32).toString("hex");
      await db.createSession(token, Date.now() + SESSION_TTL_MS);
      return sendJson(
        res, 200, { ok: true },
        { "Set-Cookie": `admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}` }
      );
    }

    if (pathname === "/api/admin/logout" && req.method === "POST") {
      await db.deleteSession(parseCookies(req).admin_session);
      return sendJson(
        res, 200, { ok: true },
        { "Set-Cookie": "admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" }
      );
    }

    // ---- PROTECTED ADMIN DATA API ----
    if (pathname.startsWith("/api/admin/")) {
      if (!(await isAuthenticated(req))) {
        return sendJson(res, 401, { error: "অননুমোদিত প্রবেশাধিকার! অনুগ্রহ করে অ্যাডমিন লগইন করুন।" });
      }
      if (pathname === "/api/admin/voters" && req.method === "GET") {
        const [stats, voters] = await Promise.all([db.getStats(), db.getAllVoters()]);
        return sendJson(res, 200, { stats, voters });
      }
      if (pathname === "/api/admin/upload-csv" && req.method === "POST") {
        const body = await readJsonBody(req);
        const parsed = parseCsvToVoters(body.csv || "");
        return sendJson(res, 200, { ok: true, stats: await db.replaceVoters(parsed) });
      }
      if (pathname === "/api/admin/voters" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (!body.name || !String(body.name).trim()) {
          return sendJson(res, 400, { error: "ভোটারের নাম আবশ্যক।" });
        }
        const curStats = await db.getStats();
        const newVoter = {
          id: `v-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          serial: String(body.serial || db.toBnDigits(curStats.total + 1)).trim(),
          name: String(body.name).trim(),
          father: String(body.father || "").trim(),
          mother: String(body.mother || "").trim(),
          ward: body.ward || "",
          voter_no: String(body.voter_no || "").trim(),
          village: String(body.village || "").trim(),
          center: String(body.center || "").trim()
        };
        return sendJson(res, 201, { ok: true, voter: newVoter, stats: await db.addVoter(newVoter) });
      }
      if (pathname.startsWith("/api/admin/voters/") && req.method === "DELETE") {
        const id = pathname.slice("/api/admin/voters/".length);
        if (!(await db.deleteVoter(id))) {
          return sendJson(res, 404, { error: "ভোটার রেকর্ডটি পাওয়া যায়নি।" });
        }
        return sendJson(res, 200, { ok: true, stats: await db.getStats() });
      }
      if (pathname === "/api/admin/reset-demo" && req.method === "POST") {
        return sendJson(res, 200, { ok: true, stats: await db.resetDemo() });
      }
      if (pathname === "/api/admin/messages" && req.method === "GET") {
        const [messages, stats] = await Promise.all([db.getMessages(), db.getStats()]);
        return sendJson(res, 200, { messages, stats });
      }
      if (pathname.startsWith("/api/admin/messages/") && req.method === "DELETE") {
        const id = pathname.slice("/api/admin/messages/".length);
        if (!(await db.deleteMessage(id))) {
          return sendJson(res, 404, { error: "বার্তাটি পাওয়া যায়নি।" });
        }
        return sendJson(res, 200, { ok: true, stats: await db.getStats() });
      }
      return sendJson(res, 404, { error: "API রুট পাওয়া যায়নি।" });
    }

    if (pathname.startsWith("/api/")) {
      return sendJson(res, 404, { error: "অননুমোদিত অনুরোধ।" });
    }
  } catch (err) {
    console.error("API error:", err.message);
    return sendJson(res, 400, { error: err.message || "সার্ভার ত্রুটি।" });
  }

  // ---- CLEAN EXTENSION-LESS ROUTES & 301 REDIRECTS ----
  const cleanRedirects = {
    "/index.html": "/",
    "/voter-search.html": "/voter-search",
    "/voter-search/": "/voter-search",
    "/admin.html": "/admin",
    "/admin/": "/admin"
  };
  if (cleanRedirects[pathname]) {
    res.writeHead(301, { Location: cleanRedirects[pathname] + (reqUrl.search || "") });
    return res.end();
  }

  const routeMap = {
    "/": "index.html",
    "/voter-search": "voter-search.html",
    "/admin": "admin.html"
  };

  const relPath = routeMap[pathname] || pathname.replace(/^\/+/, "");
  const filePath = path.resolve(PUBLIC_DIR, relPath);

  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== path.join(PUBLIC_DIR, "index.html")) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(content);
  });
});

const isTestRunner = Boolean(process.env.NODE_TEST_CONTEXT);
if (!isTestRunner) {
  initPromise
    .then(() => {
      server.listen(PORT, HOST, () => {
        console.log(`Kulaghat Union Portal running at http://${HOST}:${PORT}`);
        console.log(`Database Engine: ${db.engineName}`);
        console.log(`Public Voter Verification: /voter-search | Admin Panel: /admin`);
      });
    })
    .catch(() => {
      process.exit(1);
    });
}

module.exports = server;
