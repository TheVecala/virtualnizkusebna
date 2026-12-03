<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';
try {
    vz2_ready();
    vz2_login();
} catch (Vz2Error $e) {
    if ($e->status === 401) { header('Location: index.php?v=2', true, 302); exit; }
    http_response_code($e->status);
    echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php?v=2">Zpět do zkušebny</a>';
    exit;
}
$config = ['csrf'=>auth_csrf_token(), 'cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'];
?>
<!doctype html>
<html lang="cs" data-theme="<?=site_theme()?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Nejlepší zahrání · Zkušebna DK!</title>
<?php foreach (['themes', 'vz2', 'vz2-workspaces', 'vz2-segments', 'vz2-best-takes'] as $name): ?>
<link rel="stylesheet" href="css/<?=$name?>.css?v=<?=filemtime(__DIR__.'/css/'.$name.'.css')?>">
<?php endforeach; ?>
<script>window.VZ2=<?=json_encode($config, JSON_HEX_TAG | JSON_THROW_ON_ERROR)?>;
window.MULTITRACK_CONFIG={cachePrefix:window.VZ2.cachePrefix,requireFreshMetadata:true};</script>
<?php foreach (['vz2-cache', 'vz2-downloads', 'multitrack', 'vz2-audio', 'vz2-best-takes'] as $name): ?>
<script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
<?php endforeach; ?>
</head>
<body class="segments-page best-takes-page">
<header class="segments-topbar">
    <a class="segments-brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <nav aria-label="Navigace"><a href="useky.php">Úseky nahrávek</a><a href="index.php?v=2">← Zpět do zkušebny</a></nav>
</header>
<main>
    <header class="segments-intro"><h1>Nejlepší zahrání</h1></header>
    <div class="best-toolbar">
        <label for="best-song">Skladba</label>
        <select id="best-song" disabled></select>
        <div class="best-edit-controls">
            <button type="button" id="best-edit" hidden>Upravit pořadí</button>
            <button type="button" id="best-cancel" hidden>Zrušit úpravy</button>
            <button type="button" id="best-save" hidden>Uložit pořadí</button>
        </div>
    </div>
    <p id="best-status" class="segments-status" role="status">Načítám zahrání…</p>
    <section class="best-panel" aria-labelledby="best-ranking-title">
        <header class="best-panel-header"><h2 id="best-ranking-title">Nejlepší celkově</h2><span>Sdílený výběr</span></header>
        <p id="best-empty" class="best-empty" hidden>Výběr zatím neobsahuje žádné zahrání.</p>
        <ol id="best-ranking" class="best-list"></ol>
    </section>
    <section id="best-candidates-panel" class="best-panel" aria-labelledby="best-candidates-title" hidden>
        <header class="best-panel-header">
            <h2 id="best-candidates-title">Ostatní zahrání</h2>
            <input id="best-search" type="search" aria-label="Hledat v ostatních zahráních" placeholder="Hledat zahrání">
        </header>
        <p id="best-no-candidates" class="best-empty" hidden></p>
        <ul id="best-candidates" class="best-list"></ul>
    </section>
    <noscript>Pro zobrazení nejlepších zahrání je potřeba JavaScript.</noscript>
</main>
</body>
</html>
