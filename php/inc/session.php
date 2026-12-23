<?php
declare(strict_types=1);

/** Start every application session with the same cookie policy, before output. */
function app_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;

    // Session začíná před config.php. Alfa a Beta mají vlastní instalační adresáře.
    $params = session_get_cookie_params();
    $installation = dirname(__DIR__, 2);
    if (is_file($installation . '/config.php')) {
        session_name('VZ2SID' . substr(hash('sha256', $installation), 0, 16));
        ini_set('session.use_strict_mode', '1');
        $params['domain'] = '';
        $params['path'] = '/';
        $params['lifetime'] = 0;
    }
    $https = strtolower((string) ($_SERVER['HTTPS'] ?? ''));
    $params['secure'] = $params['secure'] || !in_array($https, ['', 'off', '0'], true);
    $params['httponly'] = true;
    if (empty($params['samesite'])) $params['samesite'] = 'Lax';
    session_set_cookie_params($params);
    if (!session_start()) throw new RuntimeException('Session could not be started.');
    // Sdílený PHP save_path nesmí umožnit přenos ID mezi instalacemi.
    if ($_SESSION && ($_SESSION['vz2_installation'] ?? null) !== $installation) {
        session_abort();
        $_SESSION = [];
        unset($_COOKIE[session_name()]);
        session_id('');
        if (!session_start()) throw new RuntimeException('Session could not be isolated.');
    }
    $_SESSION['vz2_installation'] = $installation;
}
