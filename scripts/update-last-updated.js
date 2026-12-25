const fs = require("fs");
const path = require("path");

const EN_TO_BN = { "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯" };
const toBn = (s) => String(s).replace(/\d/g, (d) => EN_TO_BN[d] || d);

const MONTHS_BN = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"
];

function formatBanglaDateTime(date = new Date()) {
  // Format in Asia/Dhaka (+06:00)
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const dhaka = new Date(utcMs + 6 * 3600000);

  const day = toBn(dhaka.getDate());
  const month = MONTHS_BN[dhaka.getMonth()];
  const year = toBn(dhaka.getFullYear());

  const h24 = dhaka.getHours();
  const min = toBn(String(dhaka.getMinutes()).padStart(2, "0"));
  let period = "রাত";
  if (h24 >= 5 && h24 < 12) period = "সকাল";
  else if (h24 >= 12 && h24 < 16) period = "দুপুর";
  else if (h24 >= 16 && h24 < 18) period = "বিকাল";
  else if (h24 >= 18 && h24 < 20) period = "সন্ধ্যা";

  const h12 = toBn(h24 % 12 || 12);
  return `${day} ${month} ${year}, ${period} ${h12}:${min}`;
}

const formatted = formatBanglaDateTime();
const buildVer = Math.floor(Date.now() / 1000);
const targets = [
  path.resolve(__dirname, "..", "public", "index.html"),
  path.resolve(__dirname, "..", "public", "voter-search.html")
];

for (const file of targets) {
  if (!fs.existsSync(file)) continue;
  const content = fs.readFileSync(file, "utf8");
  let updated = content.replace(
    /(<span\s+data-last-updated>)[\s\S]*?(<\/span>)/g,
    `$1${formatted}$2`
  );
  updated = updated.replace(
    /(styles\.css|script\.js|voter-search\.js)(\?v=\d+)?/g,
    `$1?v=${buildVer}`
  );
  if (updated !== content) {
    fs.writeFileSync(file, updated, "utf8");
  }
}

console.log(`Updated last-updated timestamp to: ${formatted}`);
