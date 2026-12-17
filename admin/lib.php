<?php
/**
 * Rezatý Rakety — administrace: sdílené funkce (DB, session, autentizace).
 */
declare(strict_types=1);

// settings.php může začínat BOM; ten by se vypsal před hlavičkami a rozbil session cookie
ob_start();
require_once __DIR__ . '/../settings.php';
ob_end_clean();

const RR_SESSION_IDLE = 7200;        // odhlášení po 2 h nečinnosti
const RR_SESSION_MAX = 43200;        // nejdéle 12 h od přihlášení
const RR_FAIL_WINDOW_MIN = 15;       // okno pro počítání neúspěšných pokusů
const RR_MAX_FAILS_USER = 5;         // max. neúspěšných pokusů na jméno v okně
const RR_MAX_FAILS_IP = 20;          // max. neúspěšných pokusů z jedné IP v okně
const RR_MIN_PASSWORD = 10;

final class HttpError extends Exception
{
    public function __construct(public int $status, string $message)
    {
        parent::__construct($message);
    }
}

function db(): mysqli
{
    static $db = null;
    if ($db instanceof mysqli) {
        return $db;
    }
    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
    $host = getenv('MYSQL_HOST') ?: Settings::MYSQL_HOST;
    $db = new mysqli($host, Settings::MYSQL_USER, Settings::MYSQL_PASSWORD, Settings::MY_DATABASE);
    $db->set_charset('utf8');
    return $db;
}

/** Spustí dotaz s parametry a vrátí výsledek (SELECT) nebo null. */
function q(string $sql, array $params = []): ?mysqli_result
{
    $stmt = db()->prepare($sql);
    if ($params) {
        $types = '';
        foreach ($params as $p) {
            $types .= is_int($p) ? 'i' : (is_float($p) ? 'd' : 's');
        }
        $stmt->bind_param($types, ...$params);
    }
    $stmt->execute();
    affected_rows($stmt->affected_rows);
    $res = $stmt->get_result();
    return $res === false ? null : $res;
}

/** Počet řádků změněných posledním q() (mysqli::$affected_rows u prepared statementů nefunguje). */
function affected_rows(?int $set = null): int
{
    static $n = 0;
    if ($set !== null) {
        $n = $set;
    }
    return $n;
}

function rows(string $sql, array $params = []): array
{
    $res = q($sql, $params);
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

function row(string $sql, array $params = []): ?array
{
    $res = q($sql, $params);
    $r = $res ? $res->fetch_assoc() : null;
    return $r ?: null;
}

/** Tabulky pro uživatele administrace (vytvoří se při prvním použití). */
function ensure_schema(): void
{
    if (db()->query("SHOW TABLES LIKE 'admin_login_failures'")->num_rows > 0) {
        return;
    }
    db()->query("CREATE TABLE IF NOT EXISTS `admin_users` (
        `id` int(11) NOT NULL AUTO_INCREMENT,
        `username` varchar(64) COLLATE utf8_czech_ci NOT NULL,
        `password_hash` varchar(255) COLLATE utf8_czech_ci NOT NULL,
        `created_at` datetime NOT NULL,
        `last_login_at` datetime DEFAULT NULL,
        PRIMARY KEY (`id`),
        UNIQUE KEY `username` (`username`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci");

    db()->query("CREATE TABLE IF NOT EXISTS `admin_login_failures` (
        `id` int(11) NOT NULL AUTO_INCREMENT,
        `ip` varchar(45) COLLATE utf8_czech_ci NOT NULL,
        `username` varchar(64) COLLATE utf8_czech_ci NOT NULL,
        `created_at` datetime NOT NULL,
        PRIMARY KEY (`id`),
        KEY `ip` (`ip`, `created_at`),
        KEY `username` (`username`, `created_at`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci");
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function start_session(): void
{
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/admin/')), '/') . '/';
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('rr_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => $path,
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();

    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }

    if (!empty($_SESSION['uid'])) {
        $now = time();
        $idle = $now - (int)($_SESSION['last'] ?? 0);
        $age = $now - (int)($_SESSION['since'] ?? 0);
        if ($idle > RR_SESSION_IDLE || $age > RR_SESSION_MAX) {
            end_session();
            return;
        }
        $_SESSION['last'] = $now;
    }
}

function end_session(): void
{
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

/** Otisk hashe hesla: změna hesla nebo smazání účtu zneplatní ostatní přihlášení. */
function pw_fingerprint(string $hash): string
{
    return substr(hash('sha256', $hash), 0, 16);
}

/** Přihlášený uživatel, nebo null. Ověřuje, že účet stále existuje a heslo se nezměnilo. */
function current_user(): ?array
{
    static $checked = false, $user = null;
    if ($checked) {
        return $user;
    }
    $checked = true;
    if (empty($_SESSION['uid'])) {
        return null;
    }
    $u = row('SELECT id, username, password_hash, last_login_at FROM admin_users WHERE id = ?', [(int)$_SESSION['uid']]);
    if (!$u || !hash_equals((string)($_SESSION['pwf'] ?? ''), pw_fingerprint($u['password_hash']))) {
        end_session();
        return null;
    }
    unset($u['password_hash']);
    $u['id'] = (int)$u['id'];
    return $user = $u;
}

function require_user(): array
{
    $u = current_user();
    if (!$u) {
        throw new HttpError(401, 'Nejste přihlášeni.');
    }
    return $u;
}

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

/** Přihlášení se zpomalením a dočasným zablokováním po opakovaných neúspěších. */
function login(string $username, string $password): array
{
    $ip = client_ip();
    $username = trim($username);
    $window = RR_FAIL_WINDOW_MIN;

    q("DELETE FROM admin_login_failures WHERE created_at < DATE_SUB(NOW(), INTERVAL 1 DAY)");
    $byIp = (int)row("SELECT COUNT(*) c FROM admin_login_failures WHERE ip = ? AND created_at > DATE_SUB(NOW(), INTERVAL $window MINUTE)", [$ip])['c'];
    $byUser = (int)row("SELECT COUNT(*) c FROM admin_login_failures WHERE username = ? AND created_at > DATE_SUB(NOW(), INTERVAL $window MINUTE)", [$username])['c'];
    if ($byIp >= RR_MAX_FAILS_IP || $byUser >= RR_MAX_FAILS_USER) {
        throw new HttpError(429, "Příliš mnoho neúspěšných pokusů. Zkuste to znovu za $window minut.");
    }

    $u = row('SELECT id, username, password_hash FROM admin_users WHERE username = ?', [$username]);
    // Ověř heslo i u neexistujícího jména, aby odezva neprozradila, které účty existují.
    $hash = $u['password_hash'] ?? password_hash(bin2hex(random_bytes(8)), PASSWORD_DEFAULT);
    $ok = password_verify($password, $hash) && $u !== null;

    if (!$ok) {
        q('INSERT INTO admin_login_failures (ip, username, created_at) VALUES (?, ?, NOW())', [$ip, $username]);
        usleep(random_int(300000, 700000));
        throw new HttpError(401, 'Nesprávné jméno nebo heslo.');
    }

    if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
        $u['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        q('UPDATE admin_users SET password_hash = ? WHERE id = ?', [$u['password_hash'], (int)$u['id']]);
    }

    q('DELETE FROM admin_login_failures WHERE username = ?', [$username]);
    q('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [(int)$u['id']]);

    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    $_SESSION['pwf'] = pw_fingerprint($u['password_hash']);
    $_SESSION['since'] = $_SESSION['last'] = time();
    $_SESSION['csrf'] = bin2hex(random_bytes(32));

    return ['id' => (int)$u['id'], 'username' => $u['username']];
}

function validate_new_password(string $password): void
{
    if (mb_strlen($password) < RR_MIN_PASSWORD) {
        throw new HttpError(422, 'Heslo musí mít alespoň ' . RR_MIN_PASSWORD . ' znaků.');
    }
    if (strlen($password) > 72) {
        throw new HttpError(422, 'Heslo je příliš dlouhé (max. 72 bajtů).');
    }
}

function validate_username(string $username): string
{
    $username = trim($username);
    if (!preg_match('/^[A-Za-z0-9._-]{3,64}$/', $username)) {
        throw new HttpError(422, 'Jméno: 3–64 znaků, jen písmena bez diakritiky, číslice, tečka, pomlčka, podtržítko.');
    }
    return $username;
}

function security_headers(): void
{
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: no-store');
    if (is_https()) {
        header('Strict-Transport-Security: max-age=31536000');
    }
}
