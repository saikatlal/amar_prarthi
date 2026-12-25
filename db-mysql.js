/* ==========================================================================
   Hostnin MySQL / MariaDB Database Adapter (mysql2/promise)
   Supports DATABASE_URL OR DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME
   (Also accepts MYSQL_HOST / MYSQL_PORT / MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE)
   Auto-creates tables & seeds sample demo records if empty.
   ========================================================================== */

const mysql = require("mysql2/promise");
const { loadVotersFromExcel } = require("./excel-loader");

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

function createPool() {
  if (process.env.DATABASE_URL) {
    return mysql.createPool({
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      charset: "utf8mb4"
    });
  }
  return mysql.createPool({
    host: process.env.DB_HOST || process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    user: process.env.DB_USER || process.env.MYSQL_USER,
    password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || "",
    database: process.env.DB_NAME || process.env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4"
  });
}

const pool = createPool();
const DB_LABEL = process.env.DB_NAME || process.env.MYSQL_DATABASE || "MySQL";

async function setMeta(key, value) {
  await pool.execute(
    "INSERT INTO meta (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)",
    [key, String(value)]
  );
}

async function getMeta(key, fallback = "") {
  const [rows] = await pool.execute("SELECT `value` FROM meta WHERE `key` = ?", [key]);
  return rows.length ? rows[0].value : fallback;
}

async function insertManyVoters(list, replaceAll = false) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (replaceAll) {
      await conn.execute("DELETE FROM voters");
    }
    const now = new Date();
    const CHUNK_SIZE = 500;
    for (let i = 0; i < list.length; i += CHUNK_SIZE) {
      const chunk = list.slice(i, i + CHUNK_SIZE);
      const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
      const sql = `
        INSERT INTO voters
        (id, serial, name, father, mother, dob, ward, voter_no, village, center, voter_no_norm, created_at)
        VALUES ${placeholders}
        ON DUPLICATE KEY UPDATE
          serial = VALUES(serial),
          name = VALUES(name),
          father = VALUES(father),
          mother = VALUES(mother),
          dob = VALUES(dob),
          ward = VALUES(ward),
          voter_no = VALUES(voter_no),
          village = VALUES(village),
          center = VALUES(center),
          voter_no_norm = VALUES(voter_no_norm)
      `;
      const flatParams = [];
      for (const v of chunk) {
        const wardNorm = normalizeWard(v.ward) || String(v.ward || "").trim();
        const noNorm = toEnDigits(v.voter_no).replace(/\s+/g, "");
        flatParams.push(
          String(v.id),
          String(v.serial || "").trim(),
          String(v.name || "").trim(),
          String(v.father || "").trim(),
          String(v.mother || "").trim(),
          String(v.dob || "").trim(),
          wardNorm,
          String(v.voter_no || "").trim(),
          String(v.village || "").trim(),
          String(v.center || "").trim(),
          noNorm,
          now
        );
      }
      await conn.query(sql, flatParams);
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function init() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS voters (
      id VARCHAR(64) PRIMARY KEY,
      serial VARCHAR(32) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      father VARCHAR(255) DEFAULT '',
      mother VARCHAR(255) DEFAULT '',
      dob VARCHAR(64) DEFAULT '',
      ward VARCHAR(16) DEFAULT '',
      voter_no VARCHAR(64) DEFAULT '',
      village VARCHAR(255) DEFAULT '',
      center VARCHAR(255) DEFAULT '',
      voter_no_norm VARCHAR(64) DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_voters_name (name),
      INDEX idx_voters_ward (ward),
      INDEX idx_voters_no_norm (voter_no_norm)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS messages (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      phone VARCHAR(64) NOT NULL,
      ward VARCHAR(64) DEFAULT '',
      topic VARCHAR(128) DEFAULT '',
      message TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_messages_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token VARCHAR(128) PRIMARY KEY,
      expires_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS meta (
      \`key\` VARCHAR(64) PRIMARY KEY,
      \`value\` TEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [[countRow]] = await pool.execute("SELECT COUNT(*) AS cnt FROM voters");
  const isDemo = (await getMeta("is_demo", "1")) === "1";
  if (Number(countRow.cnt) === 0 || isDemo) {
    const excelData = loadVotersFromExcel(normalizeWard);
    if (excelData && excelData.voters.length > 0) {
      await insertManyVoters(excelData.voters, true);
      await setMeta("is_demo", "0");
      await setMeta("excel_source", excelData.fileName);
      await setMeta("updated_at", new Date().toISOString());
      return;
    }
    if (Number(countRow.cnt) === 0) {
      await insertManyVoters(DEMO_VOTERS, false);
      await setMeta("is_demo", "1");
      await setMeta("updated_at", new Date().toISOString());
    }
  }
}

async function getStats() {
  const [[totalRow]] = await pool.execute("SELECT COUNT(*) AS cnt FROM voters");
  const [[msgRow]] = await pool.execute("SELECT COUNT(*) AS cnt FROM messages");
  const [wardRows] = await pool.execute("SELECT ward, COUNT(*) AS cnt FROM voters GROUP BY ward");
  const wards = {};
  for (const r of wardRows) {
    wards[r.ward || "অজানা"] = Number(r.cnt);
  }
  return {
    engine: "MySQL (Hostnin)",
    total: Number(totalRow.cnt),
    totalMessages: Number(msgRow.cnt),
    isDemo: (await getMeta("is_demo", "1")) === "1",
    updatedAt: await getMeta("updated_at", new Date().toISOString()),
    wards
  };
}

async function verifyVoters(rawQueryOrFilters, rawWard = "", limit = 25) {
  const filters = (rawQueryOrFilters && typeof rawQueryOrFilters === "object")
    ? rawQueryOrFilters
    : { q: rawQueryOrFilters, ward: rawWard };

  const ward = normalizeWard(filters.ward || rawWard);
  const conditions = [];
  const params = [];

  if (ward) {
    conditions.push("ward = ?");
    params.push(ward);
  }

  const q = String(filters.q || "").trim();
  const serial = String(filters.serial || "").trim();
  const name = String(filters.name || "").trim();
  const father = String(filters.father || "").trim();
  const mother = String(filters.mother || "").trim();
  const voterNo = String(filters.voter_no || "").trim();
  const dob = String(filters.dob || "").trim();

  if (serial) {
    conditions.push("(serial LIKE ? OR serial LIKE ?)");
    params.push(`%${toBnDigits(serial)}%`, `%${toEnDigits(serial)}%`);
  }
  if (name) { conditions.push("name LIKE ?"); params.push(`%${name}%`); }
  if (father) { conditions.push("father LIKE ?"); params.push(`%${father}%`); }
  if (mother) { conditions.push("mother LIKE ?"); params.push(`%${mother}%`); }
  if (voterNo) {
    conditions.push("voter_no_norm LIKE ?");
    params.push(`%${toEnDigits(voterNo).replace(/\s+/g, "")}%`);
  }
  if (dob) {
    conditions.push("dob LIKE ?");
    params.push(`%${toEnDigits(dob)}%`);
  }

  if (q) {
    const likeText = `%${q}%`;
    const qDigits = toEnDigits(q).replace(/\s+/g, "");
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
      params.push(`%${qDigits}%`);
    }
    conditions.push(`(${textOr.join(" OR ")})`);
  }

  const where = conditions.length ? conditions.join(" AND ") : "1=0";

  const [[countRow]] = await pool.execute(`SELECT COUNT(*) AS cnt FROM voters WHERE ${where}`, params);
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 25));
  const [rows] = await pool.execute(
    `SELECT serial, name, father, mother, dob, ward, voter_no, village, center
     FROM voters WHERE ${where}
     ORDER BY serial ASC, name ASC
     LIMIT ${safeLimit}`,
    params
  );

  return {
    isDemo: (await getMeta("is_demo", "1")) === "1",
    matchCount: Number(countRow.cnt),
    truncated: Number(countRow.cnt) > safeLimit,
    results: rows
  };
}

async function getAllVoters() {
  const [rows] = await pool.execute(
    "SELECT id, serial, name, father, mother, ward, voter_no, village, center, created_at FROM voters ORDER BY created_at DESC, serial ASC"
  );
  return rows;
}

async function replaceVoters(list) {
  await insertManyVoters(list, true);
  await setMeta("is_demo", "0");
  await setMeta("updated_at", new Date().toISOString());
  return getStats();
}

async function addVoter(voter) {
  await insertManyVoters([voter], false);
  await setMeta("is_demo", "0");
  await setMeta("updated_at", new Date().toISOString());
  return getStats();
}

async function deleteVoter(id) {
  const [result] = await pool.execute("DELETE FROM voters WHERE id = ?", [String(id)]);
  if (result.affectedRows > 0) {
    await setMeta("updated_at", new Date().toISOString());
  }
  return result.affectedRows > 0;
}

async function resetDemo() {
  await insertManyVoters(DEMO_VOTERS, true);
  await setMeta("is_demo", "1");
  await setMeta("updated_at", new Date().toISOString());
  return getStats();
}

async function addMessage({ name, phone, ward = "", topic = "", message }) {
  const now = new Date();
  const [result] = await pool.execute(
    "INSERT INTO messages (name, phone, ward, topic, message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [String(name).trim(), String(phone).trim(), String(ward || "").trim(), String(topic || "").trim(), String(message).trim(), now]
  );
  return { id: Number(result.insertId), created_at: now.toISOString() };
}

async function getMessages() {
  const [rows] = await pool.execute(
    "SELECT id, name, phone, ward, topic, message, created_at FROM messages ORDER BY id DESC LIMIT 300"
  );
  return rows;
}

async function deleteMessage(id) {
  const [result] = await pool.execute("DELETE FROM messages WHERE id = ?", [Number(id)]);
  return result.affectedRows > 0;
}

async function createSession(token, expiresAt) {
  await pool.execute("DELETE FROM admin_sessions WHERE expires_at < ?", [Date.now()]);
  await pool.execute(
    "INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)",
    [token, expiresAt]
  );
}

async function isValidSession(token) {
  if (!token) return false;
  const [rows] = await pool.execute("SELECT expires_at FROM admin_sessions WHERE token = ?", [token]);
  if (!rows.length) return false;
  if (Number(rows[0].expires_at) < Date.now()) {
    await pool.execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
    return false;
  }
  return true;
}

async function deleteSession(token) {
  if (!token) return;
  await pool.execute("DELETE FROM admin_sessions WHERE token = ?", [token]);
}

module.exports = {
  engineName: `MySQL (${DB_LABEL})`,
  toEnDigits,
  toBnDigits,
  normalizeWard,
  init,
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
