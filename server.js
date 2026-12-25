/* ==========================================================================
   মোঃ ইদ্রিস আলী — কুলাঘাট ইউনিয়ন পরিষদ, সদর, লালমনিরহাট
   Pure Node.js Server (Zero external dependencies)
   - Serves public website strictly from ./public
   - Keeps ./data/voters.json private on disk (never directly accessible)
   - Public API: read-only voter verification (requires query, capped results, rate-limited)
   - Protected Admin API: password-authenticated CSV upload, add, delete & reset
   ========================================================================== */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Kulaghat@2026";
const PUBLIC_DIR = path.resolve(__dirname, "public");
const DATA_DIR = path.resolve(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "voters.json");
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB max for CSV uploads
const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_VERIFY = 60;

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

const DEMO_VOTERS = [
  { id: "demo-1", serial: "০০১", name: "মোঃ আব্দুর রহিম (নমুনা)", father: "মৃত করিম উদ্দিন", mother: "মোছাঃ আমেনা বেগম", ward: "১", voter_no: "5201000101", village: "কুলাঘাট বাজার", center: "কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-2", serial: "০১২", name: "মোছাঃ ফাতেমা খাতুন (নমুনা)", father: "মোঃ জব্বার আলী", mother: "মোছাঃ রাবেয়া বেগম", ward: "২", voter_no: "5201000212", village: "বড়বাড়ি", center: "বড়বাড়ি সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-3", serial: "০২৫", name: "মোঃ সাইফুল ইসলাম (নমুনা)", father: "মোঃ নুরুল হক", mother: "মোছাঃ হাজেরা বেগম", ward: "৩", voter_no: "5201000325", village: "কুলাঘাট উত্তর", center: "কুলাঘাট উচ্চ বিদ্যালয়" },
  { id: "demo-4", serial: "০৩৯", name: "মোছাঃ সালমা আক্তার (নমুনা)", father: "মোঃ রফিকুল ইসলাম", mother: "মোছাঃ মনোয়ারা বেগম", ward: "৫", voter_no: "5201000539", village: "পূর্ব কুলাঘাট", center: "পূর্ব কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-5", serial: "০৪৮", name: "মোঃ কামরুল হাসান (নমুনা)", father: "মোঃ আবুল কালাম", mother: "মোছাঃ জরিনা বেগম", ward: "৭", voter_no: "5201000748", village: "পশ্চিম কুলাঘাট", center: "পশ্চিম কুলাঘাট দাখিল মাদ্রাসা" },
  { id: "demo-6", serial: "০৬২", name: "শ্রী সুমন চন্দ্র রায় (নমুনা)", father: "শ্রী হরেন্দ্র নাথ রায়", mother: "শ্রীমতী মালতী রানী", ward: "৯", voter_no: "5201000962", village: "দক্ষিণ কুলাঘাট", center: "দক্ষিণ কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" }
];

const sessions = new Map(); // token -> expiresAt
const rateBuckets = new Map(); // ip -> { count, resetAt }

/* ==========================================================================
   Helpers: Store, Digit Normalization, CSV Parser, Auth & JSON Responses
   ========================================================================== */
function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    saveStore({ isDemo: true, updatedAt: new Date().toISOString(), voters: DEMO_VOTERS });
  }
}

function loadStore() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

function saveStore(store) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}

const BN_TO_EN = { "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4", "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9" };
const EN_TO_BN = { "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯" };

function toEnDigits(str) {
  return String(str || "").replace(/[০-৯]/g, (ch) => BN_TO_EN[ch] || ch);
}

function toBnDigits(str) {
  return String(str || "").replace(/\d/g, (ch) => EN_TO_BN[ch] || ch);
}

function normalizeWard(val) {
  const digits = toEnDigits(val).replace(/[^\d]/g, "").replace(/^0+/, "");
  return digits ? toBnDigits(digits) : "";
}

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

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  const token = cookies.admin_session;
  if (!token) return false;
  const expiresAt = sessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function verifyPassword(input) {
  const a = crypto.createHash("sha256").update(String(input || "")).digest();
  const b = crypto.createHash("sha256").update(String(ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(a, b);
}

function checkRateLimit(req) {
  const ip = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count <= RATE_LIMIT_MAX_VERIFY;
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
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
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
      serial: idxSerial >= 0 ? cols[idxSerial] : toBnDigits(i + 1),
      name: idxName >= 0 ? cols[idxName] : (cols[0] || ""),
      father: idxFather >= 0 ? cols[idxFather] : "",
      mother: idxMother >= 0 ? cols[idxMother] : "",
      ward: idxWard >= 0 ? normalizeWard(cols[idxWard]) || cols[idxWard] : "",
      voter_no: idxVoterNo >= 0 ? cols[idxVoterNo] : "",
      village: idxVillage >= 0 ? cols[idxVillage] : "",
      center: idxCenter >= 0 ? cols[idxCenter] : ""
    };
  }).filter((v) => v.name.trim().length > 0);

  if (parsed.length === 0) throw new Error("CSV ফাইলে কোনো বৈধ ভোটার তথ্য পাওয়া যায়নি।");
  return parsed;
}

function buildStats(store) {
  const wards = {};
  for (const v of store.voters) {
    const w = normalizeWard(v.ward) || "অজানা";
    wards[w] = (wards[w] || 0) + 1;
  }
  return {
    total: store.voters.length,
    isDemo: Boolean(store.isDemo),
    updatedAt: store.updatedAt,
    wards
  };
}

/* ==========================================================================
   HTTP Request Router
   ========================================================================== */
const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://${req.headers.host || HOST}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  // ---- PUBLIC READ-ONLY API ----
  if (pathname === "/api/voters/stats" && req.method === "GET") {
    const store = loadStore();
    return sendJson(res, 200, buildStats(store));
  }

  if (pathname === "/api/voters/verify" && req.method === "GET") {
    if (!checkRateLimit(req)) {
      return sendJson(res, 429, { error: "অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।" });
    }

    const rawQuery = (reqUrl.searchParams.get("q") || "").trim();
    const rawWard = (reqUrl.searchParams.get("ward") || "").trim();
    const ward = normalizeWard(rawWard);

    // Block empty bulk dumps so outsiders can ONLY verify specific voters
    if (rawQuery.length < 2) {
      return sendJson(res, 400, {
        error: "তথ্য যাচাই করতে অনুগ্রহ করে নাম, ভোটার নম্বর, এনআইডি বা এলাকার কমপক্ষে ২টি অক্ষর লিখুন।",
        results: []
      });
    }

    const qLower = rawQuery.toLowerCase();
    const qDigits = toEnDigits(rawQuery).replace(/\s+/g, "");
    const store = loadStore();

    const matches = store.voters.filter((v) => {
      if (ward && normalizeWard(v.ward) !== ward) return false;
      const textHay = `${v.name} ${v.father} ${v.mother} ${v.village} ${v.center} ${v.serial}`.toLowerCase();
      const voterDigits = toEnDigits(v.voter_no).replace(/\s+/g, "");
      const serialDigits = toEnDigits(v.serial).replace(/\s+/g, "");
      return (
        textHay.includes(qLower) ||
        (qDigits.length >= 2 && (voterDigits.includes(qDigits) || serialDigits.includes(qDigits)))
      );
    });

    const MAX_PUBLIC_RESULTS = 25;
    const limited = matches.slice(0, MAX_PUBLIC_RESULTS).map((v) => ({
      serial: v.serial,
      name: v.name,
      father: v.father,
      mother: v.mother,
      ward: v.ward,
      voter_no: v.voter_no,
      village: v.village,
      center: v.center
    }));

    return sendJson(res, 200, {
      isDemo: Boolean(store.isDemo),
      matchCount: matches.length,
      truncated: matches.length > MAX_PUBLIC_RESULTS,
      results: limited
    });
  }

  // ---- ADMIN AUTH API ----
  if (pathname === "/api/admin/status" && req.method === "GET") {
    return sendJson(res, 200, { authenticated: isAuthenticated(req) });
  }

  if (pathname === "/api/admin/login" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      if (!verifyPassword(body.password)) {
        return sendJson(res, 401, { error: "ভুল পাসওয়ার্ড! পুনরায় চেষ্টা করুন।" });
      }
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, Date.now() + SESSION_TTL_MS);
      return sendJson(
        res,
        200,
        { ok: true },
        { "Set-Cookie": `admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}` }
      );
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === "/api/admin/logout" && req.method === "POST") {
    const cookies = parseCookies(req);
    if (cookies.admin_session) sessions.delete(cookies.admin_session);
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": "admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" }
    );
  }

  // ---- PROTECTED ADMIN DATA API ----
  if (pathname.startsWith("/api/admin/")) {
    if (!isAuthenticated(req)) {
      return sendJson(res, 401, { error: "অননুমোদিত প্রবেশাধিকার! অনুগ্রহ করে অ্যাডমিন লগইন করুন।" });
    }

    if (pathname === "/api/admin/voters" && req.method === "GET") {
      const store = loadStore();
      return sendJson(res, 200, { stats: buildStats(store), voters: store.voters });
    }

    if (pathname === "/api/admin/upload-csv" && req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        const parsed = parseCsvToVoters(body.csv || "");
        const store = {
          isDemo: false,
          updatedAt: new Date().toISOString(),
          voters: parsed
        };
        saveStore(store);
        return sendJson(res, 200, { ok: true, stats: buildStats(store) });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (pathname === "/api/admin/voters" && req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        if (!body.name || !String(body.name).trim()) {
          return sendJson(res, 400, { error: "ভোটারের নাম আবশ্যক।" });
        }
        const store = loadStore();
        const newVoter = {
          id: `v-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          serial: String(body.serial || toBnDigits(store.voters.length + 1)).trim(),
          name: String(body.name).trim(),
          father: String(body.father || "").trim(),
          mother: String(body.mother || "").trim(),
          ward: normalizeWard(body.ward) || String(body.ward || "").trim(),
          voter_no: String(body.voter_no || "").trim(),
          village: String(body.village || "").trim(),
          center: String(body.center || "").trim()
        };
        store.voters.push(newVoter);
        store.isDemo = false;
        store.updatedAt = new Date().toISOString();
        saveStore(store);
        return sendJson(res, 201, { ok: true, voter: newVoter, stats: buildStats(store) });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (pathname.startsWith("/api/admin/voters/") && req.method === "DELETE") {
      const id = pathname.slice("/api/admin/voters/".length);
      const store = loadStore();
      const before = store.voters.length;
      store.voters = store.voters.filter((v) => v.id !== id);
      if (store.voters.length === before) {
        return sendJson(res, 404, { error: "ভোটার রেকর্ডটি পাওয়া যায়নি।" });
      }
      store.updatedAt = new Date().toISOString();
      saveStore(store);
      return sendJson(res, 200, { ok: true, stats: buildStats(store) });
    }

    if (pathname === "/api/admin/reset-demo" && req.method === "POST") {
      const store = {
        isDemo: true,
        updatedAt: new Date().toISOString(),
        voters: DEMO_VOTERS.map((v) => ({ ...v }))
      };
      saveStore(store);
      return sendJson(res, 200, { ok: true, stats: buildStats(store) });
    }

    return sendJson(res, 404, { error: "API রুট পাওয়া যায়নি।" });
  }

  // Block any unknown /api/ request
  if (pathname.startsWith("/api/")) {
    return sendJson(res, 404, { error: "অননুমোদিত অনুরোধ।" });
  }

  // ---- CLEAN EXTENSION-LESS PAGE ROUTES & 301 REDIRECTS ----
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

  // ---- STATIC FILE SERVING (STRICTLY FROM ./public) ----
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

ensureDataFile();
if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Kulaghat Union Portal (Node.js) running at http://${HOST}:${PORT}`);
    console.log(`Public Voter Verification: http://127.0.0.1:${PORT}/voter-search`);
    console.log(`Admin Panel: http://127.0.0.1:${PORT}/admin`);
  });
}

module.exports = server;
