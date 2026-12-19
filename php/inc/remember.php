<?php
declare(strict_types=1);

const AUTH_DEVICE_TTL = 90 * 86400;

function auth_device_enabled(): bool {
    return defined('VZ2_ENVIRONMENT') && in_array(VZ2_ENVIRONMENT, ['alpha','beta'], true)
        && !in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['', 'off', '0'], true);
}

function auth_device_name(): string {
    return '__Host-vz2-' . VZ2_ENVIRONMENT . '-remember';
}

function auth_device_token(): ?string {
    if (!auth_device_enabled()) return null;
    $value = $_COOKIE[auth_device_name()] ?? null;
    return is_string($value) && preg_match('/\A[a-f0-9]{64}\z/', $value) ? $value : null;
}

function auth_device_cookie(string $token, int $expires): void {
    setcookie(auth_device_name(), $token, [
        'expires'=>$expires, 'path'=>'/', 'domain'=>'', 'secure'=>true,
        'httponly'=>true, 'samesite'=>'Lax',
    ]);
}

function auth_device_query(mysqli $db, string $sql, array $params): mysqli_stmt {
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

// Volá se uvnitř transakce přihlášení nebo jako jediný zápis při odhlášení.
function auth_device_revoke(mysqli $db): void {
    $token = auth_device_token();
    $id = $_SESSION['auth_device'] ?? 0;
    if (!$token && !$id) return;
    $hash = $token ? hash('sha256', $token) : null;
    auth_device_query($db, 'DELETE FROM auth_devices WHERE environment=? AND
        (id=? OR token_hash=? OR (previous_hash=? AND previous_until>?))',
        [VZ2_ENVIRONMENT, $id, $hash, $hash, time()]);
}

function auth_device_issue(mysqli $db, array $user): array {
    $csrf = bin2hex(random_bytes(32));
    $token = bin2hex(random_bytes(32));
    $expires = time() + AUTH_DEVICE_TTL;
    $db->query('DELETE FROM auth_devices WHERE expires_at <= UNIX_TIMESTAMP() LIMIT 100');
    auth_device_query($db, 'INSERT INTO auth_devices
        (environment,user_id,fingerprint,token_hash,expires_at,csrf) VALUES (?,?,?,?,?,?)',
        [VZ2_ENVIRONMENT, $user['id'], auth_fingerprint($user['password_hash'], (int)$user['auth_generation']),
         hash('sha256', $token), $expires, $csrf]);
    return [$db->insert_id, $token, $expires, $csrf];
}

function auth_device_refresh(): void {
    // config.php a kontroly oprávnění mohou obnovu volat několikrát v jednom požadavku.
    static $checked = false;
    if ($checked) return;
    $checked = true;
    $restore = empty($_SESSION['logged_in_single']);
    if (!$restore && !isset($_SESSION['auth_device'])) return;
    $token = auth_device_token();
    if (!$token) {
        if (!$restore) auth_forget_identity();
        return;
    }
    $hash = hash('sha256', $token);
    $db = auth_db();
    $db->begin_transaction();
    try {
        $row = auth_device_query($db, 'SELECT * FROM auth_devices WHERE environment=?
            AND (token_hash=? OR previous_hash=?) FOR UPDATE',
            [VZ2_ENVIRONMENT, $hash, $hash])->get_result()->fetch_assoc();
        $now = time();
        if (!$row || (!$restore && (int)$row['id'] !== (int)$_SESSION['auth_device'])) {
            $db->rollback();
            auth_forget_identity();
            return;
        }
        $user = auth_device_query($db, 'SELECT id,name,role,password_hash,auth_generation
            FROM users WHERE id=? AND active=1', [$row['user_id']])->get_result()->fetch_assoc();
        if (!$user || $row['expires_at'] <= $now ||
            !hash_equals($row['fingerprint'], auth_fingerprint($user['password_hash'], (int)$user['auth_generation']))) {
            auth_device_query($db, 'DELETE FROM auth_devices WHERE id=?', [$row['id']]);
            $db->commit();
            auth_forget_identity();
            return;
        }
        $current = hash_equals($row['token_hash'], $hash);
        if (!$current && $row['previous_until'] <= $now) {
            $db->rollback();
            auth_forget_identity();
            return;
        }
        $expires = $now + AUTH_DEVICE_TTL;
        // Jen vítěz obnovy otáčí token. Dobíhající požadavky nesmějí přepsat cookie.
        $send = false;
        if ($current && $restore && $row['previous_until'] <= $now) {
            $token = bin2hex(random_bytes(32));
            auth_device_query($db, 'UPDATE auth_devices SET previous_hash=token_hash,
                previous_until=?,token_hash=?,expires_at=? WHERE id=?',
                [$now+30, hash('sha256', $token), $expires, $row['id']]);
            $send = true;
        } elseif ($current && $expires > $row['expires_at']) {
            auth_device_query($db, 'UPDATE auth_devices SET expires_at=? WHERE id=?', [$expires, $row['id']]);
            $send = true;
        }
        $db->commit();
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
    if ($restore) {
        auth_set_identity($user, (int)$row['id']);
        // I dříve otevřené záložky musí po obnově projít ochranou CSRF.
        $_SESSION['auth_csrf'] = $row['csrf'];
    }
    if ($send) auth_device_cookie($token, $expires);
    if (random_int(1, 100) === 1) {
        $db->query('DELETE FROM auth_devices WHERE expires_at <= UNIX_TIMESTAMP() LIMIT 100');
    }
}
