/* ==========================================================================
   Unified Database Loader (Dual-Engine: Hostnin MySQL OR Local SQLite)
   - If DATABASE_URL / DB_HOST / MYSQL_HOST is set -> uses MySQL (db-mysql.js)
   - Otherwise -> falls back automatically to built-in SQLite (data/kulaghat.db)
   ========================================================================== */

const USE_MYSQL = Boolean(
  process.env.DATABASE_URL ||
  process.env.DB_HOST ||
  process.env.MYSQL_HOST
);

if (USE_MYSQL) {
  module.exports = require("./db-mysql");
} else {
  const fs = require("fs");
  const path = require("path");
  const { DatabaseSync } = require("node:sqlite");
  const { loadVotersFromExcel } = require("./excel-loader");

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

  const toEnDigits = (s) => String(s || "").replace(/[০-৯]/g, (c) => BN_TO_EN[c] || c);
  const toBnDigits = (s) => String(s || "").replace(/\d/g, (c) => EN_TO_BN[c] || c);
  const normalizeWard = (v) => {
    const d = toEnDigits(v).replace(/[^\d]/g, "").replace(/^0+/, "");
    return d ? toBnDigits(d) : "";
  };

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const sqlite = new DatabaseSync(DB_FILE);

  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS voters (
      id TEXT PRIMARY KEY,
      serial TEXT DEFAULT '',
      name TEXT NOT NULL,
      father TEXT DEFAULT '',
      mother TEXT DEFAULT '',
      dob TEXT DEFAULT '',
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

  const cols = sqlite.prepare("PRAGMA table_info(voters)").all().map((c) => c.name);
  if (!cols.includes("dob")) {
    sqlite.exec("ALTER TABLE voters ADD COLUMN dob TEXT DEFAULT ''");
  }

  const getMetaStmt = sqlite.prepare("SELECT value FROM meta WHERE key = ?");
  const setMetaStmt = sqlite.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const insertVoterStmt = sqlite.prepare(`
    INSERT OR REPLACE INTO voters
    (id, serial, name, father, mother, dob, ward, voter_no, village, center, voter_no_norm, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const getMeta = (k, f = "") => { const r = getMetaStmt.get(k); return r ? r.value : f; };
  const setMeta = (k, v) => setMetaStmt.run(k, String(v));

  function insertMany(list, replaceAll = false) {
    const now = new Date().toISOString();
    sqlite.exec("BEGIN TRANSACTION");
    try {
      if (replaceAll) sqlite.exec("DELETE FROM voters");
      for (const v of list) {
        insertVoterStmt.run(
          String(v.id), String(v.serial || "").trim(), String(v.name || "").trim(),
          String(v.father || "").trim(), String(v.mother || "").trim(),
          String(v.dob || "").trim(),
          normalizeWard(v.ward) || String(v.ward || "").trim(),
          String(v.voter_no || "").trim(), String(v.village || "").trim(),
          String(v.center || "").trim(), toEnDigits(v.voter_no).replace(/\s+/g, ""), now
        );
      }
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw e;
    }
  }

  async function init() {
    const cnt = sqlite.prepare("SELECT COUNT(*) AS cnt FROM voters").get().cnt;
    const isDemo = getMeta("is_demo", "1") === "1";
    const hasDobData = getMeta("schema_version", "1") === "2";

    if (cnt === 0 || isDemo || !hasDobData) {
      const excelData = loadVotersFromExcel(normalizeWard);
      if (excelData && excelData.voters.length > 0) {
        insertMany(excelData.voters, true);
        setMeta("is_demo", "0");
        setMeta("schema_version", "2");
        setMeta("excel_source", excelData.fileName);
        setMeta("updated_at", new Date().toISOString());
        return;
      }
    }

    if (cnt > 0) return;
    if (fs.existsSync(LEGACY_JSON_FILE)) {
      try {
        const legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, "utf8"));
        if (Array.isArray(legacy.voters) && legacy.voters.length > 0) {
          insertMany(legacy.voters, false);
          setMeta("is_demo", legacy.isDemo ? "1" : "0");
          setMeta("updated_at", legacy.updatedAt || new Date().toISOString());
          return;
        }
      } catch { /* fallback to DEMO_VOTERS */ }
    }
    insertMany(DEMO_VOTERS, false);
    setMeta("is_demo", "1");
    setMeta("updated_at", new Date().toISOString());
  }

  module.exports = {
    engineName: `SQLite (${DB_FILE})`,
    toEnDigits, toBnDigits, normalizeWard, init,
    async getStats() {
      const total = sqlite.prepare("SELECT COUNT(*) AS cnt FROM voters").get().cnt;
      const totalMessages = sqlite.prepare("SELECT COUNT(*) AS cnt FROM messages").get().cnt;
      const wards = {};
      for (const r of sqlite.prepare("SELECT ward, COUNT(*) AS cnt FROM voters GROUP BY ward").all()) {
        wards[r.ward || "অজানা"] = r.cnt;
      }
      return {
        engine: "SQLite (node:sqlite)", total, totalMessages,
        isDemo: getMeta("is_demo", "1") === "1",
        updatedAt: getMeta("updated_at", new Date().toISOString()), wards
      };
    },
    async verifyVoters(rawQueryOrFilters, rawWard = "", limit = 25) {
      const filters = (rawQueryOrFilters && typeof rawQueryOrFilters === "object")
        ? rawQueryOrFilters
        : { q: rawQueryOrFilters, ward: rawWard };

      const ward = normalizeWard(filters.ward || rawWard);
      const conds = []; const params = [];
      if (ward) { conds.push("ward = ?"); params.push(ward); }

      const q = String(filters.q || "").trim();
      const serial = String(filters.serial || "").trim();
      const name = String(filters.name || "").trim();
      const father = String(filters.father || "").trim();
      const mother = String(filters.mother || "").trim();
      const voterNo = String(filters.voter_no || "").trim();
      const dob = String(filters.dob || "").trim();

      if (serial) {
        const sBn = toBnDigits(serial);
        const sEn = toEnDigits(serial);
        conds.push("(serial LIKE ? OR serial LIKE ?)");
        params.push(`%${sBn}%`, `%${sEn}%`);
      }
      if (name) { conds.push("name LIKE ?"); params.push(`%${name}%`); }
      if (father) { conds.push("father LIKE ?"); params.push(`%${father}%`); }
      if (mother) { conds.push("mother LIKE ?"); params.push(`%${mother}%`); }
      if (voterNo) {
        const vNorm = toEnDigits(voterNo).replace(/\s+/g, "");
        conds.push("voter_no_norm LIKE ?");
        params.push(`%${vNorm}%`);
      }
      if (dob) {
        const dobEn = toEnDigits(dob);
        conds.push("dob LIKE ?");
        params.push(`%${dobEn}%`);
      }

      if (q) {
        const like = `%${q}%`;
        const qDigits = toEnDigits(q).replace(/\s+/g, "");
        const or = ["name LIKE ?", "father LIKE ?", "mother LIKE ?", "village LIKE ?", "center LIKE ?", "serial LIKE ?"];
        params.push(like, like, like, like, like, like);
        if (qDigits.length >= 2) { or.push("voter_no_norm LIKE ?"); params.push(`%${qDigits}%`); }
        conds.push(`(${or.join(" OR ")})`);
      }

      const where = conds.length ? conds.join(" AND ") : "1=0";
      const cnt = sqlite.prepare(`SELECT COUNT(*) AS cnt FROM voters WHERE ${where}`).get(...params).cnt;
      const rows = sqlite.prepare(`SELECT serial, name, father, mother, dob, ward, voter_no, village, center FROM voters WHERE ${where} ORDER BY serial ASC, name ASC LIMIT ?`).all(...params, limit);
      return { isDemo: getMeta("is_demo", "1") === "1", matchCount: cnt, truncated: cnt > limit, results: rows };
    },
    async getAllVoters() {
      return sqlite.prepare("SELECT id, serial, name, father, mother, ward, voter_no, village, center, created_at FROM voters ORDER BY created_at DESC, serial ASC").all();
    },
    async replaceVoters(list) { insertMany(list, true); setMeta("is_demo", "0"); setMeta("updated_at", new Date().toISOString()); return this.getStats(); },
    async addVoter(v) { insertMany([v], false); setMeta("is_demo", "0"); setMeta("updated_at", new Date().toISOString()); return this.getStats(); },
    async deleteVoter(id) { const info = sqlite.prepare("DELETE FROM voters WHERE id = ?").run(String(id)); if (info.changes) setMeta("updated_at", new Date().toISOString()); return info.changes > 0; },
    async resetDemo() { insertMany(DEMO_VOTERS, true); setMeta("is_demo", "1"); setMeta("updated_at", new Date().toISOString()); return this.getStats(); },
    async addMessage({ name, phone, ward = "", topic = "", message }) {
      const ca = new Date().toISOString();
      const info = sqlite.prepare("INSERT INTO messages (name, phone, ward, topic, message, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(String(name).trim(), String(phone).trim(), String(ward || "").trim(), String(topic || "").trim(), String(message).trim(), ca);
      return { id: Number(info.lastInsertRowid), created_at: ca };
    },
    async getMessages() { return sqlite.prepare("SELECT id, name, phone, ward, topic, message, created_at FROM messages ORDER BY id DESC LIMIT 300").all(); },
    async deleteMessage(id) { return sqlite.prepare("DELETE FROM messages WHERE id = ?").run(Number(id)).changes > 0; },
    async createSession(token, expiresAt) {
      sqlite.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").run(Date.now());
      sqlite.prepare("INSERT OR REPLACE INTO admin_sessions (token, expires_at) VALUES (?, ?)").run(token, expiresAt);
    },
    async isValidSession(token) {
      if (!token) return false;
      const r = sqlite.prepare("SELECT expires_at FROM admin_sessions WHERE token = ?").get(token);
      if (!r) return false;
      if (r.expires_at < Date.now()) { sqlite.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token); return false; }
      return true;
    },
    async deleteSession(token) { if (token) sqlite.prepare("DELETE FROM admin_sessions WHERE token = ?").run(token); }
  };
}
