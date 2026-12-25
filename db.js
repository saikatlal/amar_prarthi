/* ==========================================================================
   SQLite Database Layer (Built-in node:sqlite — Zero external dependencies)
   File: ./data/kulaghat.db
   Tables: voters, messages, admin_sessions, meta
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const DATA_DIR = path.resolve(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "kulaghat.db");
const LEGACY_JSON_FILE = path.join(DATA_DIR, "voters.json");

const DEMO_VOTERS = [
  { id: "demo-1", serial: "০০১", name: "মোঃ আব্দুর রহিম (নমুনা)", father: "মৃত করিম উদ্দিন", mother: "মোছাঃ আমেনা বেগম", ward: "১", voter_no: "5201000101", village: "কুলাঘাট বাজার", center: "কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-2", serial: "০১২", name: "মোছাঃ ফাতেমা খাতুন (নমুনা)", father: "মোঃ জব্বার আলী", mother: "মোছাঃ রাবেয়া বেগম", ward: "২", voter_no: "5201000212", village: "বড়বাড়ি", center: "বড়বাড়ি সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-3", serial: "০২৫", name: "মোঃ সাইফুল ইসলাম (নমুনা)", father: "মোঃ নুরুল হক", mother: "মোছাঃ হাজেরা বেগম", ward: "৩", voter_no: "5201000325", village: "কুলাঘাট উত্তর", center: "কুলাঘাট উচ্চ বিদ্যালয়" },
  { id: "demo-4", serial: "০৩৯", name: "মোছাঃ সালমা আক্তার (নমুনা)", father: "মোঃ রফিকুল ইসলাম", mother: "মোছাঃ মনোয়ারা বেগম", ward: "৫", voter_no: "5201000539", village: "পূর্ব কুলাঘাট", center: "পূর্ব কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" },
  { id: "demo-5", serial: "০৪৮", name: "মোঃ কামরুল হাসান (নমুনা)", father: "মোঃ আবুল কালাম", mother: "মোছাঃ জরিনা বেগম", ward: "৭", voter_no: "5201000748", village: "পশ্চিম কুলাঘাট", center: "পশ্চিম কুলাঘাট দাখিল মাদ্রাসা" },
  { id: "demo-6", serial: "০৬২", name: "শ্রী সুমন চন্দ্র রায় (নমুনা)", father: "শ্রী হরেন্দ্র নাথ রায়", mother: "শ্রীমতী মালতী রানী", ward: "৯", voter_no: "5201000962", village: "দক্ষিণ কুলাঘাট", center: "দক্ষিণ কুলাঘাট সরকারি প্রাথমিক বিদ্যালয়" }
];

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

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);

// Performance & concurrency pragmas
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS voters (
    id TEXT PRIMARY KEY,
    serial TEXT DEFAULT '',
    name TEXT NOT NULL,
    father TEXT DEFAULT '',
    mother TEXT DEFAULT '',
    ward TEXT DEFAULT '',
    voter_no TEXT DEFAULT '',
    village TEXT DEFAULT '',
    center TEXT DEFAULT '',
    voter_no_norm TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_voters_name ON voters(name);
  CREATE INDEX IF NOT EXISTS idx_voters_ward ON voters(ward);
  CREATE INDEX IF NOT EXISTS idx_voters_no_norm ON voters(voter_no_norm);

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    ward TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC);

  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const getMetaStmt = db.prepare("SELECT value FROM meta WHERE key = ?");
const setMetaStmt = db.prepare(`
  INSERT INTO meta (key, value) VALUES (?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value
`);
const insertVoterStmt = db.prepare(`
  INSERT OR REPLACE INTO voters
  (id, serial, name, father, mother, ward, voter_no, village, center, voter_no_norm, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function getMeta(key, fallback = "") {
  const row = getMetaStmt.get(key);
  return row ? row.value : fallback;
}

function setMeta(key, value) {
  setMetaStmt.run(key, String(value));
}

function insertManyVoters(list, replaceAll = false) {
  const now = new Date().toISOString();
  db.exec("BEGIN TRANSACTION");
  try {
    if (replaceAll) {
      db.exec("DELETE FROM voters");
    }
    for (const v of list) {
      const wardNorm = normalizeWard(v.ward) || String(v.ward || "").trim();
      const noNorm = toEnDigits(v.voter_no).replace(/\s+/g, "");
      insertVoterStmt.run(
        String(v.id),
        String(v.serial || "").trim(),
        String(v.name || "").trim(),
        String(v.father || "").trim(),
        String(v.mother || "").trim(),
        wardNorm,
        String(v.voter_no || "").trim(),
        String(v.village || "").trim(),
        String(v.center || "").trim(),
        noNorm,
        now
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// Auto-seed from legacy data/voters.json or DEMO_VOTERS on first startup
function seedIfEmpty() {
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM voters").get();
  if (countRow.cnt > 0) return;

  if (fs.existsSync(LEGACY_JSON_FILE)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, "utf8"));
      if (Array.isArray(legacy.voters) && legacy.voters.length > 0) {
        insertManyVoters(legacy.voters, false);
        setMeta("is_demo", legacy.isDemo ? "1" : "0");
        setMeta("updated_at", legacy.updatedAt || new Date().toISOString());
        return;
      }
    } catch {
      // Fallback to built-in demo rows if legacy JSON is malformed
    }
  }

  insertManyVoters(DEMO_VOTERS, false);
  setMeta("is_demo", "1");
  setMeta("updated_at", new Date().toISOString());
}

seedIfEmpty();

/* ==========================================================================
   Public & Admin Query Methods
   ========================================================================== */
function getStats() {
  const totalVoters = db.prepare("SELECT COUNT(*) AS cnt FROM voters").get().cnt;
  const totalMessages = db.prepare("SELECT COUNT(*) AS cnt FROM messages").get().cnt;
  const wardRows = db.prepare("SELECT ward, COUNT(*) AS cnt FROM voters GROUP BY ward").all();
  const wards = {};
  for (const r of wardRows) {
    wards[r.ward || "অজানা"] = r.cnt;
  }
  return {
    engine: "SQLite (node:sqlite)",
    total: totalVoters,
    totalMessages,
    isDemo: getMeta("is_demo", "1") === "1",
    updatedAt: getMeta("updated_at", new Date().toISOString()),
    wards
  };
}

function verifyVoters(rawQuery, rawWard, limit = 25) {
  const q = String(rawQuery || "").trim();
  const ward = normalizeWard(rawWard);
  const likeText = `%${q}%`;
  const qDigits = toEnDigits(q).replace(/\s+/g, "");
  const likeDigits = `%${qDigits}%`;

  const conditions = [];
  const params = [];

  if (ward) {
    conditions.push("ward = ?");
    params.push(ward);
  }

  const textOr = [
    "name LIKE ?",
    "father LIKE ?",
    "mother LIKE ?",
    "village LIKE ?",
    "center LIKE ?",
    "serial LIKE ?"
  ];
  params.push(likeText, likeText, likeText, likeText, likeText, likeText);

  if (qDigits.length >= 2) {
    textOr.push("voter_no_norm LIKE ?");
    params.push(likeDigits);
  }

  conditions.push(`(${textOr.join(" OR ")})`);
  const where = conditions.join(" AND ");

  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM voters WHERE ${where}`).get(...params);
  const rows = db.prepare(`
    SELECT serial, name, father, mother, ward, voter_no, village, center
    FROM voters
    WHERE ${where}
    ORDER BY serial ASC, name ASC
    LIMIT ?
  `).all(...params, limit);

  return {
    isDemo: getMeta("is_demo", "1") === "1",
    matchCount: countRow.cnt,
    truncated: countRow.cnt > limit,
    results: rows
  };
}

function getAllVoters() {
  return db.prepare(`
    SELECT id, serial, name, father, mother, ward, voter_no, village, center, created_at
    FROM voters
    ORDER BY created_at DESC, serial ASC
  `).all();
}

function replaceVoters(list) {
  insertManyVoters(list, true);
  setMeta("is_demo", "0");
  setMeta("updated_at", new Date().toISOString());
  return getStats();
}

function addVoter(voter) {
  insertManyVoters([voter], false);
  setMeta("is_demo", "0");
  setMeta("updated_at", new Date().toISOString());
  return getStats();
}

function deleteVoter(id) {
  const info = db.prepare("DELETE FROM voters WHERE id = ?").run(String(id));
  if (info.changes > 0) {
    setMeta("updated_at", new Date().toISOString());
  }
  return info.changes > 0;
}

function resetDemo() {
  insertManyVoters(DEMO_VOTERS, true);
  setMeta("is_demo", "1");
  setMeta("updated_at", new Date().toISOString());
  return getStats();
}

/* ---- Citizen Messages ---- */
function addMessage({ name, phone, ward = "", topic = "", message }) {
  const createdAt = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO messages (name, phone, ward, topic, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    String(name).trim(),
    String(phone).trim(),
    String(ward || "").trim(),
    String(topic || "").trim(),
    String(message).trim(),
    createdAt
  );
  return { id: Number(info.lastInsertRowid), created_at: createdAt };
}

function getMessages() {
  return db.prepare(`
    SELECT id, name, phone, ward, topic, message, created_at
    FROM messages
    ORDER BY id DESC
    LIMIT 300
  `).all();
}

function deleteMessage(id) {
  const info = db.prepare("DELETE FROM messages WHERE id = ?").run(Number(id));
  return info.changes > 0;
}

/* ---- Persistent Admin Sessions ---- */
function createSession(token, expiresAt) {
  db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT OR REPLACE INTO admin_sessions (token, expires_at) VALUES (?, ?)").run(token, expiresAt);
}

function isValidSession(token) {
  if (!token) return false;
  const row = db.prepare("SELECT expires_at FROM admin_sessions WHERE token = ?").get(token);
  if (!row) return false;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
    return false;
  }
  return true;
}

function deleteSession(token) {
  if (!token) return;
  db.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token);
}

module.exports = {
  DB_FILE,
  toEnDigits,
  toBnDigits,
  normalizeWard,
  getStats,
  verifyVoters,
  getAllVoters,
  replaceVoters,
  addVoter,
  deleteVoter,
  resetDemo,
  addMessage,
  getMessages,
  deleteMessage,
  createSession,
  isValidSession,
  deleteSession
};
