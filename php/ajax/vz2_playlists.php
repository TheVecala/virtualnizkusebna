<?php
declare(strict_types=1);
require_once __DIR__.'/../inc/session.php';
app_session_start();
require_once __DIR__.'/../../config.php';
require_once __DIR__.'/../inc/vz2_playlists.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
try {
    vz2_ready(); vz2_login();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') $result = vz2_playlists_read($_GET);
    elseif ($method === 'POST') {
        try { auth_check_csrf(['csrf'=>$_SERVER['HTTP_X_CSRF_TOKEN'] ?? null]); }
        catch (InvalidArgumentException $e) { throw new Vz2Error('Neplatný bezpečnostní token.', 403); }
        try { $input = json_decode(file_get_contents('php://input'), true, 32, JSON_THROW_ON_ERROR); }
        catch (JsonException $e) { throw new Vz2Error('Neplatný požadavek.'); }
        if (!is_array($input)) throw new Vz2Error('Neplatný požadavek.');
        $result = vz2_playlists_write($input);
    } else { header('Allow: GET, POST'); throw new Vz2Error('Nepodporovaná metoda.', 405); }
    echo json_encode(['ok'=>true,'userId'=>(int)($_SESSION['user_id'] ?? 0)]+$result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Vz2Error $e) {
    http_response_code($e->status); echo json_encode(['ok'=>false,'error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('VZ2 playlists failed: '.$e->getMessage());
    $migration = $e instanceof mysqli_sql_exception && in_array($e->getCode(), [1146,1054], true);
    http_response_code($migration ? 503 : 500);
    echo json_encode(['ok'=>false,'error'=>$migration ? 'Playlisty vyžadují databázovou migrace 014 a 015.' : 'Playlist se nepodařilo načíst nebo uložit.'], JSON_UNESCAPED_UNICODE);
}
