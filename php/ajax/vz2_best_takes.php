<?php
declare(strict_types=1);
require_once __DIR__.'/../inc/session.php';
app_session_start();
require_once __DIR__.'/../../config.php';
require_once __DIR__.'/../inc/vz2_best_takes.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
try {
    vz2_ready();
    vz2_login();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        $songId = isset($_GET['song_id']) ? vz2_id($_GET['song_id']) : null;
        $db = vz2_db();
        $result = ($_GET['view'] ?? null) === 'overview' ? vz2_best_takes_overview($db) : vz2_best_takes_read($db, $songId);
    } elseif ($method === 'POST') {
        try { auth_check_csrf(['csrf'=>$_SERVER['HTTP_X_CSRF_TOKEN'] ?? null]); }
        catch (InvalidArgumentException $e) { throw new Vz2Error('Neplatný bezpečnostní token.', 403); }
        $input = json_decode(file_get_contents('php://input'), true);
        if (!is_array($input)) throw new Vz2Error('Neplatný požadavek.');
        $result = ($input['action'] ?? null) === 'song_order' ? vz2_best_take_save_song_order($input) : vz2_best_takes_save($input);
    } else {
        header('Allow: GET, POST');
        throw new Vz2Error('Nepodporovaná metoda.', 405);
    }
    echo json_encode(['ok'=>true]+$result, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Vz2Error $e) {
    http_response_code($e->status);
    echo json_encode(['ok'=>false,'error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('VZ2 best takes failed: '.$e->getMessage());
    $missingMigration = $e instanceof mysqli_sql_exception && $e->getCode() === 1146;
    http_response_code($missingMigration ? 503 : 500);
    echo json_encode(['ok'=>false,'error'=>$missingMigration ? 'Přehled vyžaduje migrace databáze 012 a 013.' : 'Seznam se nepodařilo načíst nebo uložit.'], JSON_UNESCAPED_UNICODE);
}
