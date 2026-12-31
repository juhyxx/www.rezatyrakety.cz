<?php
/**
 * Rezatý Rakety — administrace: booking (mapa klubů a festivalů, oslovování, e-maily).
 *
 * Data ze scraperů posílá lokální `npm run push` (admin/booking/scripts/push.js) na akce push_*,
 * ověřené tokenem v hlavičce X-Push-Token (hash v booking_settings, token se generuje v adminu).
 * Ostatní akce volá přihlášený uživatel jako zbytek API (session + CSRF).
 */
declare(strict_types=1);

const BOOKING_KINDS = ['club', 'festival', 'town'];
const BOOKING_STATUSES = ['todo', 'contacted', 'booked', 'declined'];
const BOOKING_METHODS = ['email', 'phone', 'message', 'facebook', 'instagram', 'form', 'person', 'other', 'reply'];
const BOOKING_PUSH_MAX_PLACES = 500;

// ---------------------------------------------------------------- pomocné

function booking_key_in(string $field = 'key'): string
{
    $k = (string)(input()[$field] ?? '');
    if (!preg_match('/^(club|festival|town):.{1,180}$/u', $k)) {
        throw new HttpError(422, 'Neplatný klíč místa.');
    }
    return $k;
}

function booking_user(): ?string
{
    return current_user()['username'] ?? null;
}

/** Text pro utf8 sloupec: bez znaků mimo BMP (emoji), oříznutý. */
function booking_text(mixed $v, int $max): string
{
    $s = is_scalar($v) ? trim((string)$v) : '';
    $s = preg_replace('/[\x{10000}-\x{10FFFF}]/u', '', $s) ?? '';
    return mb_substr($s, 0, $max);
}

function booking_date(mixed $v): ?string
{
    $s = is_string($v) ? substr($v, 0, 10) : '';
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) && checkdate((int)substr($s, 5, 2), (int)substr($s, 8, 2), (int)substr($s, 0, 4)) ? $s : null;
}

/** JSON do DB: unicode jako \uXXXX, takže utf8 sloupec unese i emoji. */
function booking_json(mixed $v): string
{
    return json_encode($v, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}

function booking_setting(string $name): ?string
{
    return row('SELECT value FROM booking_settings WHERE name = ?', [$name])['value'] ?? null;
}

function booking_setting_set(string $name, string $value): void
{
    q('INSERT INTO booking_settings (name, value, updated_at, updated_by) VALUES (?, ?, NOW(), ?)
        ON DUPLICATE KEY UPDATE value = VALUES(value), updated_at = NOW(), updated_by = VALUES(updated_by)',
        [$name, $value, booking_user()]);
}

/** Jméno, město a začátek místa: z posledního importu, jinak co poslal prohlížeč. */
function booking_snapshot(string $key): array
{
    $p = row('SELECT kind, name, city, data FROM booking_places WHERE place_key = ?', [$key]);
    if ($p) {
        $start = null;
        if ($p['kind'] === 'festival') {
            $start = booking_date(json_decode($p['data'], true)['start'] ?? null);
        }
        return ['name' => $p['name'], 'city' => $p['city'], 'start' => $start];
    }
    $in = input();
    return [
        'name' => booking_text($in['name'] ?? '', 255),
        'city' => booking_text($in['city'] ?? '', 255),
        'start' => booking_date($in['start'] ?? null),
    ];
}

/** Záznam z booking_outreach + jeho historie ve tvaru, který čte booking.js. */
function booking_record_out(array $r, array $log = []): array
{
    return [
        'status' => $r['status'] === 'talks' ? 'contacted' : $r['status'], // „Jednáme“ zrušeno (migrace 012)
        'name' => $r['name'],
        'city' => $r['city'],
        'start' => $r['start'],
        'updated' => str_replace(' ', 'T', (string)$r['updated_at']),
        'by' => $r['updated_by'],
        'mailTo' => $r['mail_to'],
        'mailSkip' => $r['mail_skip'],
        'mailKde' => $r['mail_kde'],
        'found' => $r['found'] ? json_decode($r['found'], true) : null,
        'log' => $log,
    ];
}

function booking_log_out(array $c): array
{
    return array_filter([
        'id' => $c['id'],
        'd' => $c['d'],
        'how' => $c['how'],
        'to' => $c['who'],
        'note' => $c['note'],
        'by' => $c['created_by'],
    ], fn($v) => $v !== null && $v !== '');
}

function booking_record(string $key): ?array
{
    $r = row('SELECT * FROM booking_outreach WHERE place_key = ?', [$key]);
    if (!$r) {
        return null;
    }
    $log = array_map('booking_log_out', rows('SELECT * FROM booking_contacts WHERE place_key = ? ORDER BY d, created_at', [$key]));
    return booking_record_out($r, $log);
}

/** Založí záznam (stav „Oslovit“), pokud ještě není. */
function booking_ensure_record(string $key): void
{
    $s = booking_snapshot($key);
    q("INSERT IGNORE INTO booking_outreach (place_key, status, name, city, start, updated_at, updated_by)
        VALUES (?, 'todo', ?, ?, ?, NOW(), ?)", [$key, $s['name'], $s['city'], $s['start'], booking_user()]);
}

function booking_touch(string $key): void
{
    q('UPDATE booking_outreach SET updated_at = NOW(), updated_by = ? WHERE place_key = ?', [booking_user(), $key]);
}

/** Adresa na Facebooku: doplní https://, jiný web odmítne. Prázdné = null. */
function booking_facebook_url(mixed $v): ?string
{
    $u = booking_text($v, 500);
    if ($u === '') {
        return null;
    }
    if (!preg_match('#^https?://#i', $u)) {
        $u = 'https://' . $u;
    }
    if (!preg_match('#^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me|m\.me)/[^\s<>"]+$#i', $u)) {
        throw new HttpError(422, 'Neplatný odkaz na Facebook (např. https://www.facebook.com/nazevstranky).');
    }
    return $u;
}

function booking_contact_id(): string
{
    return base_convert((string)(int)(microtime(true) * 1000), 10, 36) . bin2hex(random_bytes(3));
}

// ---------------------------------------------------------------- čtení

/** Všechna místa z posledního importu. Poskládané z uložených JSONů bez dekódování (~3 MB, gzip). */
function a_booking_data(): never
{
    require_user();
    $imp = row("SELECT id, finished_at, meta FROM booking_imports WHERE status = 'done' ORDER BY id DESC LIMIT 1");
    if (!$imp) {
        out(['empty' => true]);
    }
    $parts = ['club' => [], 'festival' => [], 'town' => []];
    $res = db()->query('SELECT kind, data FROM booking_places', MYSQLI_USE_RESULT);
    while ($r = $res->fetch_row()) {
        $parts[$r[0]][] = $r[1];
    }
    $res->free();

    if (str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip') && !ini_get('zlib.output_compression')) {
        ob_start('ob_gzhandler');
    }
    echo '{"import":', json_encode(['id' => (int)$imp['id'], 'at' => $imp['finished_at']]),
        ',"meta":', $imp['meta'],
        ',"clubs":[', implode(',', $parts['club']),
        '],"festivals":[', implode(',', $parts['festival']),
        '],"towns":[', implode(',', $parts['town']), ']}';
    exit;
}

/** Celý náš seznam (stav + historie), propojení s kluby, šablona e-mailu. */
function a_booking_outreach(): array
{
    require_user();
    $recs = [];
    foreach (rows('SELECT * FROM booking_outreach') as $r) {
        $recs[$r['place_key']] = booking_record_out($r);
    }
    foreach (rows('SELECT * FROM booking_contacts ORDER BY d, created_at') as $c) {
        if (isset($recs[$c['place_key']])) {
            $recs[$c['place_key']]['log'][] = booking_log_out($c);
        }
    }
    $links = [];
    foreach (rows('SELECT place_key, club_id FROM booking_club_links') as $l) {
        $links[$l['place_key']] = (int)$l['club_id'];
    }
    $emails = [];
    foreach (rows('SELECT place_key, email, updated_at, updated_by FROM booking_emails') as $e) {
        $emails[$e['place_key']] = ['email' => $e['email'], 'at' => $e['updated_at'], 'by' => $e['updated_by']];
    }
    $tpl = json_decode(booking_setting('mail_template') ?? 'null', true);
    $imp = row("SELECT id, finished_at, places FROM booking_imports WHERE status = 'done' ORDER BY id DESC LIMIT 1");
    return [
        'records' => (object)$recs,
        'links' => (object)$links,
        'emails' => (object)$emails,
        'template' => $tpl ?: ['subject' => '', 'body' => ''],
        'tokenSet' => booking_setting('push_token_hash') !== null,
        'noMatch' => booking_no_match(),
        'import' => $imp,
    ];
}

// ---------------------------------------------------------------- zápis (přihlášený uživatel)

function a_booking_status(): array
{
    require_user();
    $key = booking_key_in();
    $status = (string)(input()['status'] ?? '');
    if ($status === '') {
        q('DELETE FROM booking_outreach WHERE place_key = ?', [$key]); // historie se smaže kaskádou
        return ['key' => $key, 'record' => null];
    }
    if (!in_array($status, BOOKING_STATUSES, true)) {
        throw new HttpError(422, 'Neplatný stav.');
    }
    booking_ensure_record($key);
    q('UPDATE booking_outreach SET status = ?, updated_at = NOW(), updated_by = ? WHERE place_key = ?', [$status, booking_user(), $key]);
    return ['key' => $key, 'record' => booking_record($key)];
}

function a_booking_log_add(): array
{
    require_user();
    $key = booking_key_in();
    $in = input();
    $d = booking_date($in['d'] ?? null) ?? throw new HttpError(422, 'Neplatné datum.');
    $how = (string)($in['how'] ?? '');
    if (!in_array($how, BOOKING_METHODS, true)) {
        throw new HttpError(422, 'Neplatný způsob kontaktu.');
    }
    $who = booking_text($in['to'] ?? '', 255);
    $note = booking_text($in['note'] ?? '', 4000);

    booking_ensure_record($key);
    q('INSERT INTO booking_contacts (id, place_key, d, how, who, note, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)',
        [booking_contact_id(), $key, $d, $how, $who ?: null, $note ?: null, booking_user()]);
    // Stav jen dopředu, nikdy zpět (odpověď nevrátí „Domluveno“).
    q("UPDATE booking_outreach SET status = 'contacted' WHERE place_key = ? AND status = 'todo'", [$key]);
    booking_touch($key);
    return ['key' => $key, 'record' => booking_record($key)];
}

function a_booking_log_delete(): array
{
    require_user();
    $key = booking_key_in();
    q('DELETE FROM booking_contacts WHERE place_key = ? AND id = ?', [$key, (string)(input()['id'] ?? '')]);
    booking_touch($key);
    return ['key' => $key, 'record' => booking_record($key)];
}

/** E-mailové výjimky: komu psát, proč vynechat, jak oslovit ({{kde}}); nepovinně i Facebook (do found). */
function a_booking_mail_set(): array
{
    require_user();
    $key = booking_key_in();
    $in = input();
    $to = booking_text($in['mailTo'] ?? '', 255);
    if ($to !== '' && !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        throw new HttpError(422, 'Neplatná e-mailová adresa.');
    }
    $setFb = array_key_exists('facebook', $in);
    $fb = $setFb ? booking_facebook_url($in['facebook']) : null;
    booking_ensure_record($key);
    q('UPDATE booking_outreach SET mail_to = ?, mail_skip = ?, mail_kde = ? WHERE place_key = ?', [
        $to ?: null,
        booking_text($in['mailSkip'] ?? '', 255) ?: null,
        booking_text($in['mailKde'] ?? '', 255) ?: null,
        $key,
    ]);
    if ($setFb) {
        $found = json_decode(row('SELECT found FROM booking_outreach WHERE place_key = ?', [$key])['found'] ?? '', true) ?: [];
        if ($fb !== ($found['facebook'] ?? null)) {
            $found['facebook'] = $fb;
            q('UPDATE booking_outreach SET found = ? WHERE place_key = ?', [array_filter($found) ? booking_json($found) : null, $key]);
        }
    }
    booking_touch($key);
    return ['key' => $key, 'record' => booking_record($key)];
}

/** Ručně opravený e-mail místa; prázdný ho smaže a platí zase scrapovaný. */
function a_booking_email_set(): array
{
    require_user();
    $key = booking_key_in();
    $email = trim((string)(input()['email'] ?? ''));
    if ($email === '') {
        q('DELETE FROM booking_emails WHERE place_key = ?', [$key]);
        return ['key' => $key, 'email' => null];
    }
    if (strlen($email) > 255 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new HttpError(422, 'Neplatná e-mailová adresa.');
    }
    q('INSERT INTO booking_emails (place_key, email, updated_at, updated_by) VALUES (?, ?, NOW(), ?)
        ON DUPLICATE KEY UPDATE email = VALUES(email), updated_at = NOW(), updated_by = VALUES(updated_by)',
        [$key, $email, booking_user()]);
    $e = row('SELECT email, updated_at, updated_by FROM booking_emails WHERE place_key = ?', [$key]);
    return ['key' => $key, 'email' => ['email' => $e['email'], 'at' => $e['updated_at'], 'by' => $e['updated_by']]];
}

/** Propojení místa s naším klubem; club_id 0 propojení zruší. */
function a_booking_link(): array
{
    require_user();
    $key = booking_key_in();
    $club = id_in('club_id');
    if ($club === 0) {
        q('DELETE FROM booking_club_links WHERE place_key = ?', [$key]);
        return ['key' => $key, 'club_id' => null];
    }
    if (!row('SELECT id FROM clubs WHERE id = ?', [$club])) {
        throw new HttpError(422, 'Klub neexistuje.');
    }
    q('INSERT INTO booking_club_links (place_key, club_id, created_at, created_by) VALUES (?, ?, NOW(), ?)
        ON DUPLICATE KEY UPDATE club_id = VALUES(club_id), created_at = NOW(), created_by = VALUES(created_by)',
        [$key, $club, booking_user()]);
    return ['key' => $key, 'club_id' => $club];
}

/** Hromadné propojení z obrazovky „Propojit kluby“: [{key, club_id}, …] najednou. */
function a_booking_link_many(): array
{
    require_user();
    $items = input()['items'] ?? null;
    if (!is_array($items) || !$items || count($items) > 500) {
        throw new HttpError(422, 'Pošlete 1–500 propojení.');
    }
    $pairs = [];
    foreach ($items as $it) {
        $key = (string)($it['key'] ?? '');
        $club = (int)($it['club_id'] ?? 0);
        if (!preg_match('/^(club|festival|town):.{1,180}$/u', $key) || $club <= 0) {
            throw new HttpError(422, 'Neplatné propojení.');
        }
        $pairs[$key] = $club;
    }
    $ids = array_values(array_unique($pairs));
    $known = array_column(rows('SELECT id FROM clubs WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids), 'id');
    if (count($known) !== count($ids)) {
        throw new HttpError(422, 'Některý klub neexistuje.');
    }
    $user = booking_user();
    db()->begin_transaction();
    foreach ($pairs as $key => $club) {
        q('INSERT INTO booking_club_links (place_key, club_id, created_at, created_by) VALUES (?, ?, NOW(), ?)
            ON DUPLICATE KEY UPDATE club_id = VALUES(club_id), created_at = NOW(), created_by = VALUES(created_by)',
            [$key, $club, $user]);
    }
    db()->commit();
    return ['links' => (object)$pairs];
}

/** Naše kluby, které ve scrapovaných datech protějšek nemají (sdílený seznam pro všechny uživatele). */
function booking_no_match(): array
{
    $ids = json_decode(booking_setting('link_no_match') ?? '[]', true);
    return is_array($ids) ? array_values(array_map('intval', $ids)) : [];
}

function a_booking_no_match(): array
{
    require_user();
    $club = id_in('club_id');
    if ($club <= 0) {
        throw new HttpError(422, 'Chybí klub.');
    }
    $ids = array_values(array_diff(booking_no_match(), [$club]));
    if (!empty(input()['on'])) {
        $ids[] = $club;
    }
    booking_setting_set('link_no_match', json_encode($ids));
    return ['noMatch' => $ids];
}

/** Festival dostal v novém importu jiné id: záznam i s historií se přesune pod nový klíč. */
function a_booking_rekey(): array
{
    require_user();
    $from = booking_key_in('from');
    $to = booking_key_in('to');
    if (row('SELECT place_key FROM booking_outreach WHERE place_key = ?', [$to])) {
        throw new HttpError(409, 'Nový klíč už v seznamu je.');
    }
    q('UPDATE booking_outreach SET place_key = ? WHERE place_key = ?', [$to, $from]); // historie kaskádou
    q('UPDATE IGNORE booking_club_links SET place_key = ? WHERE place_key = ?', [$to, $from]);
    q('UPDATE IGNORE booking_emails SET place_key = ? WHERE place_key = ?', [$to, $from]);
    $s = booking_snapshot($to);
    if ($s['name'] !== '') {
        q('UPDATE booking_outreach SET name = ?, city = ?, start = ? WHERE place_key = ?', [$s['name'], $s['city'], $s['start'], $to]);
    }
    return ['from' => $from, 'to' => $to, 'record' => booking_record($to)];
}

function a_booking_template_save(): array
{
    require_user();
    $subject = booking_text(input()['subject'] ?? '', 250);
    $body = trim((string)(input()['body'] ?? ''));
    if ($subject === '' || $body === '') {
        throw new HttpError(422, 'Předmět i text jsou povinné.');
    }
    if (mb_strlen($body) > 20000) {
        throw new HttpError(422, 'Text je příliš dlouhý.');
    }
    // Text pro Facebook je nepovinný; když ho prohlížeč nepošle, zůstane uložený.
    $fb = array_key_exists('fb', input())
        ? trim((string)input()['fb'])
        : (string)(json_decode(booking_setting('mail_template') ?? 'null', true)['fb'] ?? '');
    if (mb_strlen($fb) > 20000) {
        throw new HttpError(422, 'Text pro Facebook je příliš dlouhý.');
    }
    booking_setting_set('mail_template', booking_json(['subject' => $subject, 'body' => $body, 'fb' => $fb]));
    return ['ok' => true];
}

/** Nový token pro `npm run push`. Ukáže se jednou, v DB je jen jeho hash. */
function a_booking_token_new(): array
{
    require_user();
    $token = 'rrb_' . bin2hex(random_bytes(24));
    booking_setting_set('push_token_hash', hash('sha256', $token));
    return ['token' => $token];
}

// ---------------------------------------------------------------- push ze scraperů (token)

function booking_require_token(): void
{
    $hash = booking_setting('push_token_hash');
    $given = (string)($_SERVER['HTTP_X_PUSH_TOKEN'] ?? '');
    if ($hash === null || $given === '' || !hash_equals($hash, hash('sha256', $given))) {
        usleep(random_int(200000, 500000));
        throw new HttpError(401, 'Neplatný token pro push. Vygenerujte nový v administraci (Booking → Import).');
    }
}

function a_push_begin(): array
{
    $meta = input()['meta'] ?? null;
    if (!is_array($meta) || !booking_date($meta['asOf'] ?? null) || !is_array($meta['genres'] ?? null)) {
        throw new HttpError(422, 'Chybí meta (asOf, genres…).');
    }
    q("UPDATE booking_imports SET status = 'aborted' WHERE status = 'running'");
    q('INSERT INTO booking_imports (started_at, meta) VALUES (NOW(), ?)', [booking_json($meta)]);
    return ['import_id' => (int)db()->insert_id];
}

function a_push_places(): array
{
    $imp = id_in('import_id');
    if (!row("SELECT id FROM booking_imports WHERE id = ? AND status = 'running'", [$imp])) {
        throw new HttpError(409, 'Import neběží (začal jiný?). Spusťte push znovu.');
    }
    $places = input()['places'] ?? null;
    if (!is_array($places) || count($places) > BOOKING_PUSH_MAX_PLACES) {
        throw new HttpError(422, 'Čekám pole places (max. ' . BOOKING_PUSH_MAX_PLACES . ').');
    }
    $stmt = db()->prepare('INSERT INTO booking_places (place_key, kind, name, city, region, lat, lng, data, import_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE kind = VALUES(kind), name = VALUES(name), city = VALUES(city), region = VALUES(region),
            lat = VALUES(lat), lng = VALUES(lng), data = VALUES(data), import_id = VALUES(import_id)');
    db()->begin_transaction();
    foreach ($places as $p) {
        $kind = $p['kind'] ?? '';
        $item = $p['item'] ?? null;
        $id = is_array($item) ? (string)($item['id'] ?? '') : '';
        if (!in_array($kind, BOOKING_KINDS, true) || $id === '' || mb_strlen($id) > 180) {
            db()->rollback();
            throw new HttpError(422, 'Neplatné místo: ' . mb_substr(json_encode($p['item']['id'] ?? null), 0, 60));
        }
        $key = "$kind:$id";
        $name = booking_text($kind === 'town' ? ($item['city'] ?? '') : ($item['name'] ?? ''), 255);
        $city = booking_text($item['city'] ?? '', 255);
        $region = booking_text($item['region'] ?? '', 64);
        $lat = is_numeric($item['lat'] ?? null) ? (float)$item['lat'] : null;
        $lng = is_numeric($item['lng'] ?? null) ? (float)$item['lng'] : null;
        $data = booking_json($item);
        $stmt->bind_param('sssssddsi', $key, $kind, $name, $city, $region, $lat, $lng, $data, $imp);
        $stmt->execute();
    }
    db()->commit();
    return ['ok' => true, 'count' => count($places)];
}

function a_push_commit(): array
{
    $imp = id_in('import_id');
    if (!row("SELECT id FROM booking_imports WHERE id = ? AND status = 'running'", [$imp])) {
        throw new HttpError(409, 'Import neběží.');
    }
    $n = (int)row('SELECT COUNT(*) c FROM booking_places WHERE import_id = ?', [$imp])['c'];
    $expected = id_in('count');
    if ($n !== $expected) {
        throw new HttpError(409, "Dorazilo $n míst z $expected, import se neuložil. Spusťte push znovu.");
    }
    db()->begin_transaction();
    q('DELETE FROM booking_places WHERE import_id <> ?', [$imp]);
    q("UPDATE booking_imports SET status = 'done', finished_at = NOW(), places = ? WHERE id = ?", [$n, $imp]);
    db()->commit();
    // stačí posledních 20 záznamů o importu
    q('DELETE FROM booking_imports WHERE id < ? - 20', [$imp]);
    return ['ok' => true, 'places' => $n, 'removed_old' => true];
}

/**
 * Jednorázový převod z cluuble: outreach.json + found-contacts / email-include / email-skip / email-kde
 * + šablona. Slučuje: existující záznamy a pole nepřepíše, kontakty přidá podle id.
 */
function a_push_outreach(): array
{
    $in = input();
    $records = is_array($in['records'] ?? null) ? $in['records'] : [];
    $stats = ['records' => 0, 'contacts' => 0, 'mail' => 0, 'skipped' => 0];
    db()->begin_transaction();
    foreach ($records as $key => $r) {
        if (!preg_match('/^(club|festival|town):.{1,180}$/u', (string)$key) || !is_array($r)) {
            $stats['skipped']++;
            continue;
        }
        $status = ($r['status'] ?? '') === 'talks' ? 'contacted' : (in_array($r['status'] ?? '', BOOKING_STATUSES, true) ? $r['status'] : 'todo');
        $updated = preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/', (string)($r['updated'] ?? ''))
            ? str_replace('T', ' ', substr($r['updated'], 0, 19)) : date('Y-m-d H:i:s');
        q('INSERT IGNORE INTO booking_outreach (place_key, status, name, city, start, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$key, $status, booking_text($r['name'] ?? '', 255), booking_text($r['city'] ?? '', 255), booking_date($r['start'] ?? null), $updated, 'import']);
        $stats['records'] += affected_rows();
        foreach (is_array($r['log'] ?? null) ? $r['log'] : [] as $e) {
            $d = booking_date($e['d'] ?? null);
            $how = in_array($e['how'] ?? '', BOOKING_METHODS, true) ? $e['how'] : 'other';
            $id = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($e['id'] ?? '')), 0, 32) ?: booking_contact_id();
            if (!$d) {
                continue;
            }
            q('INSERT IGNORE INTO booking_contacts (id, place_key, d, how, who, note, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [$id, $key, $d, $how, booking_text($e['to'] ?? '', 255) ?: null, booking_text($e['note'] ?? '', 4000) ?: null, $updated, 'import']);
            $stats['contacts'] += affected_rows();
        }
    }
    $fill = function (string $col, array $map, callable $conv) use (&$stats) {
        foreach ($map as $key => $v) {
            $val = $conv($v);
            if ($val === null || $val === '') {
                continue;
            }
            q("UPDATE booking_outreach SET `$col` = ? WHERE place_key = ? AND `$col` IS NULL", [$val, (string)$key]);
            $stats['mail'] += affected_rows();
        }
    };
    $fill('mail_to', is_array($in['include'] ?? null) ? $in['include'] : [], fn($v) => filter_var($v, FILTER_VALIDATE_EMAIL) ?: null);
    $fill('mail_skip', is_array($in['skip'] ?? null) ? $in['skip'] : [], fn($v) => booking_text($v === true ? 'vynechat' : $v, 255));
    $fill('mail_kde', is_array($in['kde'] ?? null) ? $in['kde'] : [], fn($v) => booking_text($v, 255));
    $fill('found', is_array($in['found'] ?? null) ? $in['found'] : [], fn($v) => is_array($v) ? booking_json($v) : null);
    db()->commit();

    $tpl = $in['template'] ?? null;
    if (is_array($tpl) && booking_setting('mail_template') === null && ($tpl['subject'] ?? '') !== '' && ($tpl['body'] ?? '') !== '') {
        booking_setting_set('mail_template', booking_json(['subject' => booking_text($tpl['subject'], 250), 'body' => (string)$tpl['body']]));
        $stats['template'] = true;
    }
    return $stats;
}
