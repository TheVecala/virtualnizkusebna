<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_file_browser.php';

try {
    vz2_ready();
    vz2_login();
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        header('Allow: GET, HEAD');
        throw new Vz2Error('Nepodporovaná metoda.', 405);
    }
    session_write_close();
    $db = vz2_db();
    $db->begin_transaction(MYSQLI_TRANS_START_READ_ONLY | MYSQLI_TRANS_START_WITH_CONSISTENT_SNAPSHOT);
    try {
        $tree = vz2_file_browser_tree($db);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
} catch (Vz2Error $e) {
    if ($e->status === 401) { header('Location: index.php?v=2&continue=soubory', true, 302); exit; }
    http_response_code($e->status);
    $error = $e->getMessage();
} catch (Throwable $e) {
    http_response_code(500);
    error_log('VZ2 file browser failed: '.get_class($e));
    $error = 'Soubory se nepodařilo načíst.';
}

$config = isset($tree) ? ['cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'] : null;
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
<meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Soubory · Zkušebna DK!</title>
<?php foreach (['themes', 'vz2-beat-score', 'vz2-file-browser', 'vz2-recording-dialog'] as $name): ?>
<link rel="stylesheet" href="css/<?= $name ?>.css?v=<?= filemtime(__DIR__.'/css/'.$name.'.css') ?>">
<?php endforeach; ?>
<script>window.VZ2=<?= json_encode($config, JSON_HEX_TAG | JSON_THROW_ON_ERROR) ?>;</script>
<?php if ($config !== null) { require_once __DIR__.'/php/inc/vz2_share.php'; vz2_share_assets(); } ?>
<?php if ($config !== null) require __DIR__ . '/php/inc/card_help_assets.php'; ?>
<?php if ($config !== null) foreach (['vz2-bar-detail', 'vz2-beat-score', 'vz2-cache', 'vz2-downloads', 'vz2-recording-dialog', 'vz2-file-browser'] as $name): ?>
<script defer src="js/<?= $name ?>.js?v=<?= filemtime(__DIR__.'/js/'.$name.'.js') ?>"></script>
<?php endforeach; ?>
<?php $optionsPage = 'file'; require __DIR__.'/php/inc/vz2_options_assets.php'; ?>
</head>
<body class="file-browser">
<header class="file-browser-header">
    <?php if (!isset($error)): ?>
        <?php require __DIR__.'/php/inc/vz2_options_button.php'; ?>
    <?php endif; ?>
    <a class="file-browser-brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <h1 id="file-browser-title">Soubory</h1>
    <?php if ($config !== null): ?><button id="file-browser-help" class="card-help-trigger card-help-context" type="button" data-card-help="files" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><?php endif; ?>
    <?php $standalonePage = 'soubory.php'; require __DIR__.'/php/inc/vz2_page_menu.php'; ?>
</header>
<?php if (isset($error)): ?>
    <main class="file-browser-error"><p role="alert"><?= auth_h($error) ?></p></main>
<?php else: ?>
    <main><?php require __DIR__.'/php/inc/vz2_file_browser_view.php'; ?></main>
<?php endif; ?>
</body>
</html>
