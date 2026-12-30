<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';
require_once __DIR__.'/php/inc/vz2_share.php';
try {
    vz2_ready(); vz2_login();
} catch (Vz2Error $e) {
    if ($e->status === 401) vz2_share_login_redirect('useky');
    http_response_code($e->status);
    echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php?v=2">Zpět do zkušebny</a>';
    exit;
}
$config = ['userId'=>(int)($_SESSION['user_id']??0),'csrf'=>auth_csrf_token(),'write'=>defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true && !empty($_SESSION['user_id']),'cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'];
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
<title>Úseky nahrávek · Zkušebna DK!</title>
<link rel="stylesheet" href="css/themes.css?v=<?=filemtime(__DIR__.'/css/themes.css')?>">
<link rel="stylesheet" href="css/vz2.css?v=<?=filemtime(__DIR__.'/css/vz2.css')?>">
<link rel="stylesheet" href="css/vz2-segments.css?v=<?=filemtime(__DIR__.'/css/vz2-segments.css')?>">
<link rel="stylesheet" href="css/vz2-ratings.css?v=<?=filemtime(__DIR__.'/css/vz2-ratings.css')?>">
<link rel="stylesheet" href="css/vz2-plays-list.css?v=<?=filemtime(__DIR__.'/css/vz2-plays-list.css')?>">
<?php vz2_share_assets(); ?>
<script>window.VZ2=<?=json_encode($config,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES)?>;</script>
<script defer src="js/vz2-notices.js?v=<?=filemtime(__DIR__.'/js/vz2-notices.js')?>"></script>
<script defer src="js/vz2-playback.js?v=<?=filemtime(__DIR__.'/js/vz2-playback.js')?>"></script>
<script defer src="js/vz2-cache.js?v=<?=filemtime(__DIR__.'/js/vz2-cache.js')?>"></script>
<script defer src="js/vz2-downloads.js?v=<?=filemtime(__DIR__.'/js/vz2-downloads.js')?>"></script>
<script defer src="js/vz2-song-colors.js?v=<?=filemtime(__DIR__.'/js/vz2-song-colors.js')?>"></script><script defer src="js/vz2-timestamp-model.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-model.js')?>"></script><script src="js/vz2-segments-model.js?v=<?=filemtime(__DIR__.'/js/vz2-segments-model.js')?>" defer></script>
<script defer src="js/vz2-timestamp-store.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-store.js')?>"></script>
<script defer src="js/vz2-ratings.js?v=<?=filemtime(__DIR__.'/js/vz2-ratings.js')?>"></script>
<script defer src="js/vz2-timestamp-playback.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-playback.js')?>"></script><script defer src="js/vz2-note-editor.js?v=<?=filemtime(__DIR__.'/js/vz2-note-editor.js')?>"></script><script defer src="js/vz2-timestamp-controls.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-controls.js')?>"></script><script defer src="js/vz2-timestamp-editor.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-editor.js')?>"></script>
<script defer src="js/vz2-timeline.js?v=<?=filemtime(__DIR__.'/js/vz2-timeline.js')?>"></script><script src="js/vz2-segments-panel.js?v=<?=filemtime(__DIR__.'/js/vz2-segments-panel.js')?>" defer></script>
<?php foreach (['vz2-plays-model', 'vz2-play-source', 'vz2-local-player', 'vz2-plays-list', 'vz2-segments-source'] as $name): ?>
<script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
<?php endforeach; ?>
<script src="js/vz2-segments.js?v=<?=filemtime(__DIR__.'/js/vz2-segments.js')?>" defer></script>
<link rel="stylesheet" href="css/vz2-timestamp-editor.css?v=<?=filemtime(__DIR__.'/css/vz2-timestamp-editor.css')?>">
<?php $optionsPage = 'segments'; require __DIR__.'/php/inc/vz2_options_assets.php'; ?>
<link rel="stylesheet" href="css/vz2-punk.css?v=<?=filemtime(__DIR__.'/css/vz2-punk.css')?>">
</head>
<body class="segments-page">
<header class="segments-topbar"><?php require __DIR__.'/php/inc/vz2_options_button.php'; ?><a class="segments-brand" href="index.php?v=2">ZKUŠEBNA DK!</a><?php $standalonePage = 'useky.php'; require __DIR__ . '/php/inc/vz2_page_menu.php'; ?></header>
<div class="standalone-layout segments-standalone-layout">
<?php $segmentsStandalone = true; require __DIR__.'/php/inc/vz2_options_panel.php'; ?>
<main>
<header class="segments-intro"><div><h1><i class="punk punk-useky" aria-hidden="true"></i> Úseky nahrávek</h1></div><button id="segments-reload" type="button">Obnovit data</button></header>
<?php require __DIR__ . '/php/inc/vz2_segments_view.php'; ?>
</main>
</div>
</body>
</html>
