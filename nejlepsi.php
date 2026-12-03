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
    if ($e->status === 401) {
        $loginQuery = ['v'=>'2', 'continue'=>'nejlepsi'];
        if (is_string($_GET['song_id'] ?? null)) $loginQuery['song_id'] = $_GET['song_id'];
        header('Location: index.php?'.http_build_query($loginQuery), true, 302);
        exit;
    }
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
    <span class="topbar-account" title="Přihlášený účet: <?=auth_h($_SESSION['user_name']??'Host')?>"><?=auth_h($_SESSION['user_name']??'Host')?></span>
    <nav aria-label="Navigace"><a href="index.php?v=2">← Zpět do zkušebny</a></nav>
</header>
<main>
    <header class="segments-intro"><h1><img src="meat/ikona_diskuse.png" width="48" height="48" alt="">Nejlepší zahrání</h1></header>
    <p id="best-status" class="segments-status" role="status">Načítám zahrání…</p>
    <section id="best-overview" aria-label="Přehled skladeb" hidden>
        <div class="best-toolbar best-overview-toolbar">
            <label id="best-order-view" class="best-picker best-desktop-view"><span>Pořadí skladeb</span><select id="best-order-user"></select></label>
            <label id="best-mobile-view" class="best-picker best-mobile-view"><span>Výběr podle:</span><select id="best-mobile-user">
                <option value="shared">Dohodnuté pořadí</option>
            </select></label>
            <button type="button" id="best-order-edit" hidden>Upravit pořadí</button>
            <div class="best-edit-controls" id="best-order-controls" hidden>
                <button type="button" id="best-order-cancel">Zrušit úpravy</button>
                <button type="button" id="best-order-save">Uložit pořadí skladeb</button>
            </div>
        </div>
        <div id="best-winners-panel" class="best-panel best-overview-panel" role="region" aria-label="Vítězná zahrání podle skladeb" tabindex="0">
            <table class="best-overview-table" id="best-song-table">
                <thead><tr id="best-winner-head"></tr></thead>
                <tbody id="best-songs"></tbody>
            </table>
            <p id="best-no-songs" class="best-empty" hidden>V katalogu zatím nejsou žádné skladby.</p>
        </div>
        <section id="best-order-panel" class="best-panel best-order-panel" aria-labelledby="best-order-title" hidden>
            <header class="best-panel-header"><h2 id="best-order-title">Moje pořadí skladeb</h2></header>
            <ol id="best-order-list" class="best-list"></ol>
        </section>
    </section>
    <section id="best-detail" aria-labelledby="best-song-title" hidden>
        <div class="best-toolbar best-detail-toolbar">
            <a class="best-back-link" href="nejlepsi.php"><span aria-hidden="true">←</span> Všechny skladby</a>
            <h2 id="best-song-title"></h2>
        </div>
        <div id="best-boards" class="best-boards"></div>
        <dialog id="best-edit-dialog" class="best-ranking-dialog" aria-labelledby="best-edit-title">
            <header class="best-dialog-header">
                <h2 id="best-edit-title"></h2>
                <div class="best-edit-controls">
                    <button type="button" id="best-cancel">Zrušit úpravy</button>
                    <button type="button" id="best-save">Uložit pořadí</button>
                </div>
            </header>
            <p id="best-edit-status" class="segments-status best-dialog-status" role="status"></p>
            <div id="best-edit-scroll" class="best-dialog-columns">
                <section class="best-panel" aria-labelledby="best-selected-title">
                    <header class="best-panel-header"><h3 id="best-selected-title">Vybraná zahrání</h3></header>
                    <p id="best-no-selected" class="best-empty" hidden>Výběr zatím neobsahuje žádné zahrání.</p>
                    <ol id="best-selected" class="best-list"></ol>
                </section>
                <section class="best-panel" aria-labelledby="best-candidates-title">
                    <header class="best-panel-header">
                        <h3 id="best-candidates-title">Zahrání k přidání</h3>
                        <input id="best-search" type="search" aria-label="Hledat v ostatních zahráních" placeholder="Hledat zahrání">
                    </header>
                    <p id="best-no-candidates" class="best-empty" hidden></p>
                    <ul id="best-candidates" class="best-list"></ul>
                </section>
            </div>
        </dialog>
    </section>
    <noscript>Pro zobrazení nejlepších zahrání je potřeba JavaScript.</noscript>
</main>
</body>
</html>
