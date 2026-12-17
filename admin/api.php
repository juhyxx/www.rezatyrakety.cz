<?php
/**
 * Rezatý Rakety — administrace: JSON API.
 *
 * GET  api.php?a=<akce>            čtení
 * POST api.php?a=<akce>  (JSON)    zápis; vyžaduje hlavičku X-CSRF-Token
 */
declare(strict_types=1);

require_once __DIR__ . '/lib.php';
require_once __DIR__ . '/lib-booking.php';

security_headers();
header('Content-Type: application/json; charset=utf-8');

function out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function input(): array
{
    static $data = null;
    if ($data === null) {
        $raw = file_get_contents('php://input') ?: '';
        $data = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($data)) {
            throw new HttpError(400, 'Neplatný požadavek.');
        }
    }
    return $data;
}

function str_in(string $key, int $max, bool $required = false): ?string
{
    $v = input()[$key] ?? null;
    $v = is_scalar($v) ? trim((string)$v) : '';
    if ($v === '') {
        if ($required) {
            throw new HttpError(422, "Pole „{$key}“ je povinné.");
        }
        return null;
    }
    if (mb_strlen($v) > $max) {
        throw new HttpError(422, "Pole „{$key}“ může mít nejvýš {$max} znaků.");
    }
    return $v;
}

function flag_in(string $key): int
{
    return !empty(input()[$key]) ? 1 : 0;
}

function id_in(string $key = 'id'): int
{
    $v = input()[$key] ?? 0;
    return is_numeric($v) ? (int)$v : 0;
}

function url_in(string $key): ?string
{
    $v = str_in($key, 250);
    if ($v !== null && !preg_match('~^https?://~i', $v)) {
        $v = 'https://' . $v;
    }
    if ($v !== null && !filter_var($v, FILTER_VALIDATE_URL)) {
        throw new HttpError(422, "Pole „{$key}“ není platná adresa.");
    }
    return $v;
}

// ---------------------------------------------------------------- akce

function a_me(): array
{
    return ['user' => current_user(), 'csrf' => $_SESSION['csrf']];
}

function a_login(): array
{
    $user = login((string)(input()['username'] ?? ''), (string)(input()['password'] ?? ''));
    return ['user' => $user, 'csrf' => $_SESSION['csrf']];
}

function a_logout(): array
{
    end_session();
    return ['user' => null, 'csrf' => $_SESSION['csrf']];
}

function a_dashboard(): array
{
    require_user();
    $year = (int)date('Y');
    return [
        'upcoming' => rows("SELECT k.id, k.starts_at, k.note, k.is_canceled, c.id AS club_id, c.name, c.city
            FROM concerts k JOIN clubs c ON c.id = k.club_id
            WHERE k.starts_at >= CURDATE() ORDER BY k.starts_at ASC LIMIT 8"),
        'counts' => [
            'upcoming' => (int)row("SELECT COUNT(*) c FROM concerts WHERE starts_at >= CURDATE() AND is_canceled = 0")['c'],
            'thisYear' => (int)row("SELECT COUNT(*) c FROM concerts WHERE YEAR(starts_at) = ? AND is_canceled = 0 AND starts_at < NOW()", [$year])['c'],
            'total' => (int)row("SELECT COUNT(*) c FROM concerts WHERE is_canceled = 0 AND starts_at < NOW()")['c'],
            'clubs' => (int)row("SELECT COUNT(*) c FROM clubs WHERE is_active = 1")['c'],
        ],
        'perYear' => rows("SELECT YEAR(starts_at) AS year, COUNT(*) AS count FROM concerts
            WHERE is_canceled = 0 AND YEAR(starts_at) > 2000 GROUP BY YEAR(starts_at) ORDER BY year"),
    ];
}

// --- concerts

function a_concerts(): array
{
    require_user();
    return ['concerts' => rows("SELECT k.id, k.starts_at, k.note, k.club_id, k.is_canceled, c.name, c.city
        FROM concerts k LEFT JOIN clubs c ON c.id = k.club_id
        ORDER BY k.starts_at DESC")];
}

function a_concert_save(): array
{
    require_user();
    $id = id_in();
    $raw = str_in('starts_at', 25, true);
    $dt = DateTime::createFromFormat('Y-m-d\TH:i', $raw) ?: DateTime::createFromFormat('Y-m-d H:i:s', $raw);
    if (!$dt) {
        throw new HttpError(422, 'Neplatné datum a čas.');
    }
    $klub = id_in('club_id');
    if (!row('SELECT id FROM clubs WHERE id = ?', [$klub])) {
        throw new HttpError(422, 'Vyberte klub.');
    }
    $vals = [
        $dt->format('Y-m-d H:i:00'),
        str_in('note', 250) ?? '',
        $klub,
        flag_in('is_canceled'),
    ];

    try {
        if ($id > 0) {
            if (!row('SELECT id FROM concerts WHERE id = ?', [$id])) {
                throw new HttpError(404, 'Koncert neexistuje.');
            }
            q('UPDATE concerts SET starts_at = ?, note = ?, club_id = ?, is_canceled = ? WHERE id = ?', [...$vals, $id]);
        } else {
            q('INSERT INTO concerts (starts_at, note, club_id, is_canceled) VALUES (?, ?, ?, ?)', $vals);
            $id = (int)db()->insert_id;
        }
    } catch (mysqli_sql_exception $e) {
        if ($e->getCode() === 1062) {
            throw new HttpError(409, 'V tento den a čas už je jiný koncert.');
        }
        throw $e;
    }
    return ['id' => $id];
}

function a_concert_delete(): array
{
    require_user();
    q('DELETE FROM concerts WHERE id = ?', [id_in()]);
    return ['ok' => true];
}

// --- clubs

function a_clubs(): array
{
    require_user();
    return ['clubs' => rows("SELECT c.id, c.name, c.street, c.city, c.website, c.gps, c.is_festival, c.is_active,
            COUNT(CASE WHEN k.is_canceled = 0 AND k.starts_at < NOW() THEN 1 END) AS concert_count,
            MAX(CASE WHEN k.is_canceled = 0 AND k.starts_at < NOW() THEN k.starts_at END) AS last_concert,
            MIN(CASE WHEN k.is_canceled = 0 AND k.starts_at >= NOW() THEN k.starts_at END) AS next_concert,
            COUNT(k.id) AS all_concerts
        FROM clubs c LEFT JOIN concerts k ON k.club_id = c.id
        GROUP BY c.id ORDER BY c.name")];
}

function a_club_save(): array
{
    require_user();
    $id = id_in();
    $vals = [
        str_in('name', 250, true),
        str_in('street', 250),
        str_in('city', 250, true),
        url_in('website'),
        str_in('gps', 250),
        flag_in('is_festival'),
        flag_in('is_active'),
    ];
    if ($id > 0) {
        if (!row('SELECT id FROM clubs WHERE id = ?', [$id])) {
            throw new HttpError(404, 'Klub neexistuje.');
        }
        q('UPDATE clubs SET name = ?, street = ?, city = ?, website = ?, gps = ?, is_festival = ?, is_active = ?
            WHERE id = ?', [...$vals, $id]);
    } else {
        q('INSERT INTO clubs (name, street, city, website, gps, is_festival, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?)', $vals);
        $id = (int)db()->insert_id;
    }
    return ['id' => $id];
}

function a_club_active(): array
{
    require_user();
    q('UPDATE clubs SET is_active = ? WHERE id = ?', [flag_in('is_active'), id_in()]);
    return ['ok' => true];
}

function a_club_delete(): array
{
    require_user();
    $id = id_in();
    $n = (int)row('SELECT COUNT(*) c FROM concerts WHERE club_id = ?', [$id])['c'];
    if ($n > 0) {
        throw new HttpError(409, "Klub nelze smazat, má $n koncertů. Označte ho jako neaktivní.");
    }
    q('DELETE FROM clubs WHERE id = ?', [$id]);
    try {
        q('DELETE FROM booking_club_links WHERE club_id = ?', [$id]);
    } catch (mysqli_sql_exception $e) {
        if ($e->getCode() !== 1146) { // tabulky bookingu ještě nejsou (migrace 011)
            throw $e;
        }
    }
    return ['ok' => true];
}

// --- uživatelé

function a_users(): array
{
    require_user();
    return ['users' => rows('SELECT id, username, created_at, last_login_at FROM admin_users ORDER BY username')];
}

function a_user_create(): array
{
    require_user();
    $username = validate_username((string)(input()['username'] ?? ''));
    $password = (string)(input()['password'] ?? '');
    validate_new_password($password);
    try {
        q('INSERT INTO admin_users (username, password_hash, created_at) VALUES (?, ?, NOW())',
            [$username, password_hash($password, PASSWORD_DEFAULT)]);
    } catch (mysqli_sql_exception $e) {
        if ($e->getCode() === 1062) {
            throw new HttpError(409, 'Uživatel s tímto jménem už existuje.');
        }
        throw $e;
    }
    return ['id' => (int)db()->insert_id];
}

function a_user_delete(): array
{
    $me = require_user();
    $id = id_in();
    if ($id === $me['id']) {
        throw new HttpError(409, 'Sami sebe smazat nemůžete.');
    }
    q('DELETE FROM admin_users WHERE id = ?', [$id]);
    return ['ok' => true];
}

function a_password(): array
{
    $me = require_user();
    $u = row('SELECT password_hash FROM admin_users WHERE id = ?', [$me['id']]);
    if (!password_verify((string)(input()['current'] ?? ''), $u['password_hash'])) {
        throw new HttpError(403, 'Současné heslo nesouhlasí.');
    }
    $new = (string)(input()['password'] ?? '');
    validate_new_password($new);
    $hash = password_hash($new, PASSWORD_DEFAULT);
    q('UPDATE admin_users SET password_hash = ? WHERE id = ?', [$hash, $me['id']]);
    // ostatní přihlášení tohoto účtu se tím zneplatní, aktuální zůstane
    session_regenerate_id(true);
    $_SESSION['pwf'] = pw_fingerprint($hash);
    return ['ok' => true];
}

// ---------------------------------------------------------------- routing

const ROUTES = [
    'GET' => ['me', 'dashboard', 'concerts', 'clubs', 'users', 'booking_data', 'booking_outreach'],
    'POST' => ['login', 'logout', 'concert_save', 'concert_delete', 'club_save', 'club_active', 'club_delete',
        'user_create', 'user_delete', 'password',
        'booking_status', 'booking_log_add', 'booking_log_delete', 'booking_mail_set', 'booking_link', 'booking_link_many', 'booking_no_match', 'booking_email_set', 'booking_rekey',
        'booking_template_save', 'booking_token_new',
        'push_begin', 'push_places', 'push_commit', 'push_outreach'],
];

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = (string)($_GET['a'] ?? '');
    if (!in_array($action, ROUTES[$method] ?? [], true)) {
        throw new HttpError(404, 'Neznámá akce.');
    }

    ensure_schema();

    if (str_starts_with($action, 'push_')) {
        // lokální `npm run push`: bez session a CSRF, ověřuje se tokenem
        if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
            throw new HttpError(415, 'Očekáván JSON.');
        }
        booking_require_token();
        out(('a_' . $action)());
    }

    start_session();

    if ($method === 'POST') {
        // JSON + vlastní hlavička: cizí stránka nemůže požadavek odeslat bez CORS preflightu
        if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
            throw new HttpError(415, 'Očekáván JSON.');
        }
        if (!hash_equals($_SESSION['csrf'], (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) {
            throw new HttpError(403, 'Platnost formuláře vypršela, načtěte stránku znovu.');
        }
    }

    out(('a_' . $action)());
} catch (HttpError $e) {
    out(['error' => $e->getMessage()], $e->status);
} catch (mysqli_sql_exception $e) {
    if ($e->getCode() === 1146 && str_contains($e->getMessage(), 'booking_')) {
        out(['error' => 'Chybí tabulky bookingu. Spusťte migraci db/migrations/011_booking.sql.'], 503);
    }
    error_log('[rr-admin] ' . $e);
    out(['error' => Settings::DEBUG ? $e->getMessage() : 'Chyba serveru.'], 500);
} catch (Throwable $e) {
    error_log('[rr-admin] ' . $e);
    out(['error' => Settings::DEBUG ? $e->getMessage() : 'Chyba serveru.'], 500);
}
