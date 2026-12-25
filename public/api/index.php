<?php
/* ==========================================================================
   Kulaghat Union Portal — PHP + MySQL API Router (Hostnin Web Starter)
   Mirrors server.js endpoints for LiteSpeed / Apache PHP 8.x environments.
   ========================================================================== */

declare(strict_types=1);

header("Content-Type: application/json; charset=utf-8");
header("X-Content-Type-Options: nosniff");

function sendJson(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Load .env from project root (../../.env) or public (.env) if present
foreach ([__DIR__ . "/../../.env", __DIR__ . "/../.env"] as $envFile) {
    if (is_file($envFile) && is_readable($envFile)) {
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines !== false) {
            foreach ($lines as $line) {
                $trimmed = trim($line);
                if ($trimmed === "" || str_starts_with($trimmed, "#")) continue;
                $eq = strpos($trimmed, "=");
                if ($eq === false || $eq <= 0) continue;
                $k = trim(substr($trimmed, 0, $eq));
                $v = trim(substr($trimmed, $eq + 1));
                if ((str_starts_with($v, '"') && str_ends_with($v, '"')) ||
                    (str_starts_with($v, "'") && str_ends_with($v, "'"))) {
                    $v = substr($v, 1, -1);
                }
                if (getenv($k) === false) {
                    putenv("$k=$v");
                    $_ENV[$k] = $v;
                }
            }
        }
    }
}

$localConfig = is_file(__DIR__ . "/config.local.php") ? require __DIR__ . "/config.local.php" : [];

$dbHost = getenv("DB_HOST") ?: ($localConfig["DB_HOST"] ?? "127.0.0.1");
$dbPort = getenv("DB_PORT") ?: ($localConfig["DB_PORT"] ?? "3306");
$dbName = getenv("DB_NAME") ?: ($localConfig["DB_NAME"] ?? "");
$dbUser = getenv("DB_USER") ?: ($localConfig["DB_USER"] ?? "");
$dbPass = getenv("DB_PASSWORD") ?: ($localConfig["DB_PASSWORD"] ?? "");
$adminPassword = getenv("ADMIN_PASSWORD") ?: ($localConfig["ADMIN_PASSWORD"] ?? "Kulaghat@2026");

if ($dbName === "" || $dbUser === "") {
    sendJson(500, ["error" => "ডেটাবেজ কনফিগারেশন (.env) সেট করা হয়নি।"]);
}

try {
    $dsn = sprintf("mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4", $dbHost, $dbPort, $dbName);
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
} catch (Throwable $e) {
    sendJson(500, ["error" => "ডেটাবেজ সংযোগে সমস্যা হয়েছে।"]);
}

function toEnDigits(string $s): string {
    return strtr($s, ["০" => "0", "১" => "1", "২" => "2", "৩" => "3", "৪" => "4", "৫" => "5", "৬" => "6", "৭" => "7", "৮" => "8", "৯" => "9"]);
}

function toBnDigits(string $s): string {
    return strtr($s, ["0" => "০", "1" => "১", "2" => "২", "3" => "৩", "4" => "৪", "5" => "৫", "6" => "৬", "7" => "৭", "8" => "৮", "9" => "৯"]);
}

function normalizeWard(?string $v): string {
    $digits = preg_replace('/[^\d]/', '', toEnDigits((string)$v));
    $digits = ltrim((string)$digits, "0");
    return $digits !== "" ? toBnDigits($digits) : "";
}

function getMeta(PDO $pdo, string $key, string $fallback = ""): string {
    $stmt = $pdo->prepare("SELECT `value` FROM meta WHERE `key` = ?");
    $stmt->execute([$key]);
    $val = $stmt->fetchColumn();
    return $val !== false ? (string)$val : $fallback;
}

function setMeta(PDO $pdo, string $key, string $value): void {
    $stmt = $pdo->prepare("INSERT INTO meta (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)");
    $stmt->execute([$key, $value]);
}

function getStats(PDO $pdo): array {
    $total = (int)$pdo->query("SELECT COUNT(*) FROM voters")->fetchColumn();
    $totalMessages = (int)$pdo->query("SELECT COUNT(*) FROM messages")->fetchColumn();
    $wards = [];
    foreach ($pdo->query("SELECT ward, COUNT(*) AS cnt FROM voters GROUP BY ward") as $row) {
        $w = $row["ward"] !== "" ? $row["ward"] : "অজানা";
        $wards[$w] = (int)$row["cnt"];
    }
    return [
        "engine" => "MySQL (PHP PDO)",
        "total" => $total,
        "totalMessages" => $totalMessages,
        "isDemo" => getMeta($pdo, "is_demo", "1") === "1",
        "updatedAt" => getMeta($pdo, "updated_at", gmdate("c")),
        "wards" => $wards,
    ];
}

function readJsonBody(): array {
    $raw = file_get_contents("php://input");
    if ($raw === false || trim($raw) === "") return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function isAdminAuthenticated(PDO $pdo): bool {
    $token = $_COOKIE["kulaghat_admin_token"] ?? "";
    if ($token === "") return false;
    $stmt = $pdo->prepare("SELECT expires_at FROM admin_sessions WHERE token = ?");
    $stmt->execute([$token]);
    $exp = $stmt->fetchColumn();
    if ($exp === false) return false;
    if ((int)$exp < (int)(microtime(true) * 1000)) {
        $pdo->prepare("DELETE FROM admin_sessions WHERE token = ?")->execute([$token]);
        return false;
    }
    return true;
}

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";
$uriPath = parse_url($_SERVER["REQUEST_URI"] ?? "/", PHP_URL_PATH) ?: "/";
$pathname = rawurldecode($uriPath);

try {
    // ---- PUBLIC API ----
    if ($pathname === "/api/voters/stats" && $method === "GET") {
        sendJson(200, getStats($pdo));
    }

    if ($pathname === "/api/voters/verify" && $method === "GET") {
        $q = trim((string)($_GET["q"] ?? ""));
        $rawWard = trim((string)($_GET["ward"] ?? ""));
        $serial = trim((string)($_GET["serial"] ?? ""));
        $name = trim((string)($_GET["name"] ?? ""));
        $father = trim((string)($_GET["father"] ?? ""));
        $mother = trim((string)($_GET["mother"] ?? ""));
        $voterNo = trim((string)($_GET["voter_no"] ?? ""));
        $dob = trim((string)($_GET["dob"] ?? ""));

        $hasFieldFilter = ($serial !== "" || $name !== "" || $father !== "" || $mother !== "" || $voterNo !== "" || $dob !== "");
        if (!$hasFieldFilter && mb_strlen($q, "UTF-8") < 2) {
            sendJson(400, [
                "error" => "তথ্য যাচাই করতে কমপক্ষে যেকোনো একটি ঘর পূরণ করুন অথবা ২টি অক্ষর লিখুন।",
                "results" => [],
            ]);
        }

        $ward = normalizeWard($rawWard);
        $conditions = [];
        $params = [];
        if ($ward !== "") {
            $conditions[] = "ward = ?";
            $params[] = $ward;
        }
        if ($serial !== "") {
            $conditions[] = "(serial LIKE ? OR serial LIKE ?)";
            $params[] = "%" . toBnDigits($serial) . "%";
            $params[] = "%" . toEnDigits($serial) . "%";
        }
        if ($name !== "") { $conditions[] = "name LIKE ?"; $params[] = "%$name%"; }
        if ($father !== "") { $conditions[] = "father LIKE ?"; $params[] = "%$father%"; }
        if ($mother !== "") { $conditions[] = "mother LIKE ?"; $params[] = "%$mother%"; }
        if ($voterNo !== "") {
            $conditions[] = "voter_no_norm LIKE ?";
            $params[] = "%" . preg_replace('/\s+/', '', toEnDigits($voterNo)) . "%";
        }
        if ($dob !== "") {
            $conditions[] = "dob LIKE ?";
            $params[] = "%" . toEnDigits($dob) . "%";
        }
        if ($q !== "") {
            $likeText = "%$q%";
            $qDigits = preg_replace('/\s+/', '', toEnDigits($q));
            $textOr = [
                "name LIKE ?",
                "father LIKE ?",
                "mother LIKE ?",
                "village LIKE ?",
                "center LIKE ?",
                "serial LIKE ?",
            ];
            array_push($params, $likeText, $likeText, $likeText, $likeText, $likeText, $likeText);
            if (strlen($qDigits) >= 2) {
                $textOr[] = "voter_no_norm LIKE ?";
                $params[] = "%$qDigits%";
            }
            $conditions[] = "(" . implode(" OR ", $textOr) . ")";
        }
        $whereSql = $conditions ? implode(" AND ", $conditions) : "1=0";

        $cntStmt = $pdo->prepare("SELECT COUNT(*) FROM voters WHERE $whereSql");
        $cntStmt->execute($params);
        $matchCount = (int)$cntStmt->fetchColumn();

        $limit = 25;
        $hasDob = (bool)$pdo->query("SHOW COLUMNS FROM voters LIKE 'dob'")->fetch();
        $dobSelect = $hasDob ? "dob" : "'' AS dob";
        $dataStmt = $pdo->prepare("SELECT serial, name, father, mother, $dobSelect, ward, voter_no, village, center FROM voters WHERE $whereSql ORDER BY serial ASC, name ASC LIMIT $limit");
        $dataStmt->execute($params);
        $rows = $dataStmt->fetchAll();

        sendJson(200, [
            "isDemo" => getMeta($pdo, "is_demo", "1") === "1",
            "matchCount" => $matchCount,
            "truncated" => $matchCount > $limit,
            "results" => $rows,
        ]);
    }

    if ($pathname === "/api/messages" && $method === "POST") {
        $body = readJsonBody();
        $name = trim((string)($body["name"] ?? ""));
        $phone = trim((string)($body["phone"] ?? ""));
        $ward = trim((string)($body["ward"] ?? ""));
        $topic = trim((string)($body["topic"] ?? ""));
        $message = trim((string)($body["message"] ?? ""));
        if ($name === "" || $phone === "" || $message === "") {
            sendJson(400, ["error" => "অনুগ্রহ করে নাম, মোবাইল নম্বর এবং আপনার বার্তা পূরণ করুন।"]);
        }
        $stmt = $pdo->prepare("INSERT INTO messages (name, phone, ward, topic, message) VALUES (?, ?, ?, ?, ?)");
        $stmt->execute([$name, $phone, $ward, $topic, $message]);
        sendJson(201, ["ok" => true, "id" => (int)$pdo->lastInsertId()]);
    }

    // ---- ADMIN AUTH ----
    if ($pathname === "/api/admin/status" && $method === "GET") {
        $auth = isAdminAuthenticated($pdo);
        $resp = ["authenticated" => $auth];
        if ($auth) $resp["stats"] = getStats($pdo);
        sendJson(200, $resp);
    }

    if ($pathname === "/api/admin/login" && $method === "POST") {
        $body = readJsonBody();
        $pass = (string)($body["password"] ?? "");
        if (!hash_equals($adminPassword, $pass)) {
            sendJson(401, ["error" => "অ্যাডমিন পাসওয়ার্ড সঠিক নয়।"]);
        }
        $token = bin2hex(random_bytes(24));
        $expiresAt = (int)(microtime(true) * 1000) + 12 * 60 * 60 * 1000;
        $pdo->prepare("DELETE FROM admin_sessions WHERE expires_at < ?")->execute([(int)(microtime(true) * 1000)]);
        $pdo->prepare("INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)")->execute([$token, $expiresAt]);
        setcookie("kulaghat_admin_token", $token, [
            "expires" => time() + 12 * 3600,
            "path" => "/",
            "httponly" => true,
            "samesite" => "Lax",
        ]);
        sendJson(200, ["ok" => true, "stats" => getStats($pdo)]);
    }

    if ($pathname === "/api/admin/logout" && $method === "POST") {
        $token = $_COOKIE["kulaghat_admin_token"] ?? "";
        if ($token !== "") {
            $pdo->prepare("DELETE FROM admin_sessions WHERE token = ?")->execute([$token]);
        }
        setcookie("kulaghat_admin_token", "", ["expires" => time() - 3600, "path" => "/", "httponly" => true, "samesite" => "Lax"]);
        sendJson(200, ["ok" => true]);
    }

    // ---- PROTECTED ADMIN ENDPOINTS ----
    if (str_starts_with($pathname, "/api/admin/")) {
        if (!isAdminAuthenticated($pdo)) {
            sendJson(401, ["error" => "অননুমোদিত। অনুগ্রহ করে অ্যাডমিন প্যানেলে লগইন করুন।"]);
        }

        if ($pathname === "/api/admin/voters" && $method === "GET") {
            $rows = $pdo->query("SELECT id, serial, name, father, mother, ward, voter_no, village, center, created_at FROM voters ORDER BY created_at DESC, serial ASC LIMIT 500")->fetchAll();
            sendJson(200, ["stats" => getStats($pdo), "voters" => $rows]);
        }

        if ($pathname === "/api/admin/voters" && $method === "POST") {
            $body = readJsonBody();
            $name = trim((string)($body["name"] ?? ""));
            if ($name === "") sendJson(400, ["error" => "ভোটারের নাম আবশ্যক।"]);
            $id = "v-" . time() . "-" . bin2hex(random_bytes(3));
            $serial = trim((string)($body["serial"] ?? "")) ?: toBnDigits((string)((int)$pdo->query("SELECT COUNT(*) FROM voters")->fetchColumn() + 1));
            $father = trim((string)($body["father"] ?? ""));
            $mother = trim((string)($body["mother"] ?? ""));
            $rawWard = trim((string)($body["ward"] ?? ""));
            $ward = normalizeWard($rawWard) ?: $rawWard;
            $voterNo = trim((string)($body["voter_no"] ?? ""));
            $village = trim((string)($body["village"] ?? ""));
            $center = trim((string)($body["center"] ?? ""));
            $noNorm = preg_replace('/\s+/', '', toEnDigits($voterNo));

            $stmt = $pdo->prepare("INSERT INTO voters (id, serial, name, father, mother, ward, voter_no, village, center, voter_no_norm) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$id, $serial, $name, $father, $mother, $ward, $voterNo, $village, $center, $noNorm]);
            setMeta($pdo, "is_demo", "0");
            setMeta($pdo, "updated_at", gmdate("c"));
            sendJson(201, ["ok" => true, "stats" => getStats($pdo)]);
        }

        if (str_starts_with($pathname, "/api/admin/voters/") && $method === "DELETE") {
            $id = substr($pathname, strlen("/api/admin/voters/"));
            $stmt = $pdo->prepare("DELETE FROM voters WHERE id = ?");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) sendJson(404, ["error" => "ভোটার রেকর্ড পাওয়া যায়নি।"]);
            setMeta($pdo, "updated_at", gmdate("c"));
            sendJson(200, ["ok" => true, "stats" => getStats($pdo)]);
        }

        if ($pathname === "/api/admin/messages" && $method === "GET") {
            $rows = $pdo->query("SELECT id, name, phone, ward, topic, message, created_at FROM messages ORDER BY id DESC LIMIT 300")->fetchAll();
            sendJson(200, ["messages" => $rows]);
        }

        if (str_starts_with($pathname, "/api/admin/messages/") && $method === "DELETE") {
            $id = (int)substr($pathname, strlen("/api/admin/messages/"));
            $stmt = $pdo->prepare("DELETE FROM messages WHERE id = ?");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) sendJson(404, ["error" => "বার্তাটি পাওয়া যায়নি।"]);
            sendJson(200, ["ok" => true, "stats" => getStats($pdo)]);
        }

        sendJson(404, ["error" => "API রুট পাওয়া যায়নি।"]);
    }

    sendJson(404, ["error" => "অননুমোদিত অনুরোধ।"]);
} catch (Throwable $e) {
    sendJson(400, ["error" => $e->getMessage() ?: "সার্ভার ত্রুটি।"]);
}
