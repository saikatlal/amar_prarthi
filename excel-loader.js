/* ==========================================================================
   Excel Voter List Loader
   Reads database/Master_Voter_List_20261225_153538_746d8a.xlsx (or latest .xlsx
   in database/) and normalizes rows for SQLite / MySQL voter search.
   ========================================================================== */

const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");

const DB_DIR = path.resolve(__dirname, "database");
const PREFERRED_FILE = path.join(DB_DIR, "Master_Voter_List_20261225_153538_746d8a.xlsx");

function findExcelFile() {
  if (fs.existsSync(PREFERRED_FILE)) return PREFERRED_FILE;
  if (!fs.existsSync(DB_DIR)) return null;
  const files = fs.readdirSync(DB_DIR).filter((f) => f.toLowerCase().endsWith(".xlsx") && !f.startsWith("~$"));
  if (files.length === 0) return null;
  files.sort();
  return path.join(DB_DIR, files[files.length - 1]);
}

function getField(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
      return String(row[k]).trim();
    }
  }
  return "";
}

function loadVotersFromExcel(normalizeWard) {
  const filePath = findExcelFile();
  if (!filePath) return null;

  const workbook = XLSX.readFile(filePath, { cellDates: false });
  const sheetName = workbook.SheetNames.includes("All Voters")
    ? "All Voters"
    : workbook.SheetNames.find((n) => n.toLowerCase() !== "summary") || workbook.SheetNames[0];

  if (!sheetName) return null;

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });
  const voters = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const name = getField(row, ["ভোটারের নাম (Name)", "Name", "নাম"]);
    if (!name) continue;

    const serial = getField(row, ["ক্রমিক নম্বর (Serial)", "Serial", "ক্রমিক"]);
    const voterNo = getField(row, ["ভোটার নম্বর (Voter ID)", "Voter ID", "Voter No", "ভোটার নম্বর"]);
    const father = getField(row, ["পিতার নাম (Father)", "Father", "পিতার নাম"]);
    const spouse = getField(row, ["স্বামী/স্ত্রীর নাম (Spouse)", "Spouse", "স্বামী/স্ত্রীর নাম"]);
    const mother = getField(row, ["মাতার নাম (Mother)", "Mother", "মাতার নাম"]);
    const dob = getField(row, ["জন্ম তারিখ (DOB)", "DOB", "জন্ম তারিখ"]);
    const rawWard = getField(row, ["ওয়ার্ড নম্বর (Ward)", "ওয়ার্ড নম্বর (Ward)", "Ward", "ওয়ার্ড", "ওয়ার্ড"]);
    const address = getField(row, ["ঠিকানা (Address)", "Address", "ঠিকানা"]);
    const area = getField(row, ["ভোটার এলাকা (Voter Area)", "Voter Area", "এলাকা"]);
    const center = getField(row, ["ভোটকেন্দ্র", "ভোট কেন্দ্র", "Center", "Polling Center"]);

    const ward = typeof normalizeWard === "function" ? (normalizeWard(rawWard) || rawWard) : rawWard;

    voters.push({
      id: `xl-${i + 1}`,
      serial,
      name,
      father: father || spouse,
      mother,
      dob,
      ward,
      voter_no: voterNo,
      village: address || area,
      center
    });
  }

  return {
    fileName: path.basename(filePath),
    voters
  };
}

module.exports = { findExcelFile, loadVotersFromExcel };
