<?php
declare(strict_types=1);

require_once __DIR__.'/../inc/session.php';
app_session_start();
require_once __DIR__.'/../../config.php';
require_once __DIR__.'/../inc/vz2_plays.php';
require_once __DIR__.'/../inc/vz2_playlists.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

try {
    vz2_ready();
    vz2_login();
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        header('Allow: GET');
        throw new Vz2Error('Nepodporovaná metoda.', 405);
    }
    $context = $_GET['context'] ?? 'recordings';
    if (!in_array($context, ['recordings', 'playlists', 'segments', 'matrix'], true)) {
        throw new Vz2Error('Neplatný kontext nahrávky.');
    }
    $identity = null;
    if (isset($_GET['id'])) {
        if (!is_string($_GET['id']) || !preg_match('/\A(play|recording):([1-9][0-9]{0,9})\z/', $_GET['id'], $match)) {
            throw new Vz2Error('Neplatný identifikátor položky.');
        }
        $identity = [$match[1], vz2_id($match[2])];
    }
    $canEditPlaylist = vz2_playlists_can_edit();
    session_write_close();
    echo json_encode(['ok'=>true, 'userId'=>(int)($_SESSION['user_id'] ?? 0)] + vz2_plays_read(vz2_db(), $context, $identity, $canEditPlaylist),
        JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Vz2Error $e) {
    http_response_code($e->status);
    echo json_encode(['ok'=>false, 'error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('VZ2 plays failed: '.get_class($e).' '.$e->getMessage());
    http_response_code(500);
    echo '{"ok":false,"error":"Nahrávky se nepodařilo načíst."}';
}
