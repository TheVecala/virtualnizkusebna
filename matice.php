<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';

require_once __DIR__.'/php/inc/vz2_share.php';
try { vz2_ready(); vz2_login(); }
catch (Vz2Error $e) {
    if ($e->status === 401) vz2_share_login_redirect('matice');
    http_response_code($e->status);
    echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php?v=2">Zpět do zkušebny</a>';
    exit;
}
$matrixStandalone = true;
$config = ['userId'=>(int)($_SESSION['user_id'] ?? 0), 'csrf'=>auth_csrf_token(), 'cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'];
?>
<!doctype html>
<html lang="cs" data-theme="<?=site_theme()?>">
<head>
<meta charset="utf-8">
<script defer src="js/vz2-controls.js?v=<?=filemtime(__DIR__.'/js/vz2-controls.js')?>"></script>
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>

<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Matice · Zkušebna DK!</title>
<?php foreach (['themes', 'vz2', 'vz2-workspaces', 'vz2-plays-list', 'vz2-matrix-page'] as $name): ?>
<link rel="stylesheet" href="css/<?=$name?>.css?v=<?=filemtime(__DIR__.'/css/'.$name.'.css')?>">
<?php endforeach; ?>
<?php vz2_share_assets(); ?>
<script>window.VZ2=<?=json_encode($config, JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_QUOT|JSON_HEX_APOS)?>;</script>
<?php foreach (['vz2-playback','vz2-notices','vz2-cache','vz2-downloads','vz2-song-colors','vz2-plays-model','vz2-timestamp-model','vz2-plays-list','vz2-play-preview','vz2-play-source','vz2-local-player','vz2-matrix-cell','vz2-matrix-page','vz2-history'] as $name): ?>
<script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
<?php endforeach; ?>
<link rel="stylesheet" href="css/vz2-punk.css?v=<?=filemtime(__DIR__.'/css/vz2-punk.css')?>">
</head>
<body class="matrix-page">
<header class="matrix-nav">
    <a class="brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <?php $standalonePage = 'matice.php'; require __DIR__.'/php/inc/vz2_page_menu.php'; ?>
</header>
<svg hidden xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
<?php require __DIR__.'/php/inc/vz2_history_icons.php'; ?>
</defs></svg>
<main class="matrix-main">
    <?php require __DIR__.'/php/inc/vz2_history_view.php'; ?>
    <noscript>Pro zobrazení a úpravu Matice povol JavaScript.</noscript>
</main>
<?php require __DIR__.'/php/inc/vz2_history_dialogs.php'; ?>
</body>
</html>
