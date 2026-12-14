<?php
declare(strict_types=1);
require_once __DIR__.'/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';
try { vz2_ready(); vz2_login(); }
catch (Vz2Error $e) {
    if ($e->status === 401) {
        $query = ['v'=>'2','continue'=>'playlisty'];
        if (is_string($_GET['playlist_id'] ?? null)) $query['playlist_id'] = $_GET['playlist_id'];
        header('Location: index.php?'.http_build_query($query), true, 302); exit;
    }
    http_response_code($e->status);
    echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php?v=2">Zpět do zkušebny</a>'; exit;
}
$config = ['csrf'=>auth_csrf_token(), 'cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'];
?>
<!doctype html>
<html lang="cs" data-theme="<?=site_theme()?>">
<head>
<meta charset="utf-8">
<?php require __DIR__.'/php/inc/browser_compat.php'; ?><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Playlisty · Zkušebna DK!</title>
<?php foreach (['themes','vz2-playlists','vz2-plays-list'] as $name): ?>
<link rel="stylesheet" href="css/<?=$name?>.css?v=<?=filemtime(__DIR__.'/css/'.$name.'.css')?>">
<?php endforeach; ?>
<script>window.VZ2=<?=json_encode($config,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_QUOT|JSON_HEX_APOS)?>;</script>
<?php foreach (['vz2-playback','vz2-cache','vz2-downloads','vz2-playlist-store','vz2-playlist-queue','vz2-song-colors','vz2-plays-model','vz2-plays-list','vz2-play-preview','vz2-playlists'] as $name): ?>
<script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
<?php endforeach; ?>
</head>
<body>
<header class="pl-topbar"><a class="pl-brand" href="index.php?v=2">ZKUŠEBNA DK!</a><?php $standalonePage = 'playlisty.php'; require __DIR__ . '/php/inc/vz2_page_menu.php'; ?></header>
<aside id="pl-sidebar" aria-label="Playlisty"></aside>
<main class="pl-main">
<section id="pl-player" class="pl-player" aria-label="Přehrávač playlistu">
    <div class="pl-player-body">
    <div class="pl-playlist-heading"><h1 id="pl-title">Playlisty</h1><button id="pl-menu-open" type="button" aria-controls="pl-picker" aria-haspopup="dialog" aria-expanded="false">Playlisty</button></div>
    <p id="pl-description" hidden></p>
    <p id="pl-snapshot" class="pl-muted" hidden>Playlist je uložený. Rozehraná fronta pokračuje v původním pořadí; nové pořadí načteš opětovným výběrem playlistu.</p>
    <div class="pl-now"><span class="pl-player-mark" aria-hidden="true">♫</span><div><small id="pl-position">PŘEHRÁVAČ</small><strong id="pl-now-title">Žádná vybraná nahrávka</strong><span id="pl-now-source" class="pl-muted">Vyber playlist nahoře</span></div></div>
    <div class="pl-transport"><button id="pl-prev" type="button" aria-label="Předchozí nahrávka" disabled>❮❮</button><button id="pl-back" type="button" aria-label="Zpět o 10 sekund" disabled>−10</button><button id="pl-play" class="pl-primary pl-play" type="button" aria-label="Přehrát" disabled>▶︎</button><button id="pl-forward" type="button" aria-label="Vpřed o 10 sekund" disabled>+10</button><button id="pl-next" type="button" aria-label="Další nahrávka" disabled>❯❯</button></div>
    <div class="pl-timeline"><output id="pl-time">0:00</output><input id="pl-seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Pozice přehrávání" disabled><output id="pl-duration">0:00</output></div>
    <p id="pl-player-status" role="status" aria-live="polite"></p></div>
    <button id="pl-queue-toggle" class="pl-queue-toggle" type="button" aria-expanded="true" aria-controls="pl-queue-panel"><span><span id="pl-meta" class="pl-muted"></span><span id="pl-status" role="status" aria-live="polite">Načítám playlisty…</span><span id="pl-queue-count" hidden>0</span></span><span id="pl-queue-arrow" aria-hidden="true">⌄</span></button>
    <div id="pl-queue-panel" class="pl-queue-panel"><ol id="pl-queue"></ol><p id="pl-queue-empty" class="pl-muted">Nejprve vyber playlist.</p></div>
    <div id="pl-audio-host" hidden></div>
</section>
<noscript>Pro přehrávání a úpravy playlistů povol JavaScript.</noscript>
</main>
<dialog id="pl-picker" aria-labelledby="pl-picker-title"><div id="pl-picker-slot"><section id="pl-picker-content"><header class="pl-dialog-head"><h2 id="pl-picker-title">Vybrat playlist</h2><button id="pl-picker-close" type="button" data-close="pl-picker" aria-label="Zavřít výběr">×</button></header><p id="pl-picker-status" role="status"></p><div id="pl-playlists" class="pl-playlists"></div><button id="pl-new" type="button" hidden>+ Nový playlist</button></section></div></dialog>
<dialog id="pl-editor" class="pl-editor" aria-labelledby="pl-editor-title"><form id="pl-form">
    <header class="pl-dialog-head"><h2 id="pl-editor-title">Změnit playlist</h2><button type="button" data-close="pl-editor" aria-label="Zavřít editor">×</button></header>
    <div class="pl-fields"><label>Název playlistu<input id="pl-name" maxlength="200" required autocomplete="off"></label><label>Popis <span class="pl-muted">(nepovinný)</span><textarea id="pl-desc" maxlength="4000" rows="2"></textarea></label></div>
    <p id="pl-editor-status" role="status" aria-live="polite"></p><span id="pl-add-status" class="pl-add-status" role="status"></span>
    <div class="pl-editor-columns"><section><h3>Pořadí nahrávek <span id="pl-draft-count"></span></h3><p class="pl-muted pl-editor-hint">Pořadí změníš šipkami. Odebrání nemaže nahrávku.</p><ol id="pl-draft" class="pl-draft"></ol></section>
    <section>
        <h3 id="pl-sources-title">Nahrávky k přidání</h3>
        <div id="pl-preview" class="pl-preview" hidden>
            <div class="pl-preview-controls">
                <button id="pl-preview-play" type="button" aria-label="Přehrát náhled">▶︎</button>
                <div><small>Náhled</small><strong id="pl-preview-title"></strong></div>
                <button id="pl-preview-close" type="button" aria-label="Zavřít náhled">×</button>
            </div>
            <div class="pl-preview-controls">
                <output id="pl-preview-time">0:00</output>
                <input id="pl-preview-seek" type="range" min="0" max="0" value="0" step="0.1" aria-label="Pozice náhledu">
                <output id="pl-preview-duration">0:00</output>
            </div>
            <div id="pl-preview-status" role="status" hidden></div>
            <div id="pl-preview-audio" hidden></div>
        </div>
        <div id="pl-sources" class="pl-sources" role="region" aria-labelledby="pl-sources-title"></div>
    </section></div>
    <footer class="pl-dialog-footer"><button id="pl-delete" type="button" class="pl-danger" hidden>Odstranit playlist</button><button type="button" data-close="pl-editor">Zrušit</button><button id="pl-save" type="submit" class="pl-primary">Uložit playlist</button></footer>
</form></dialog>
<dialog id="pl-share-dialog" aria-labelledby="pl-share-title"><header class="pl-dialog-head"><h2 id="pl-share-title">Odkaz na playlist</h2><button type="button" data-close="pl-share-dialog" aria-label="Zavřít sdílení">×</button></header><p>Odkaz otevře aktuální playlist po přihlášení do zkušebny.</p><input id="pl-share-url" readonly aria-label="Odkaz ke zkopírování"><button id="pl-copy" class="pl-primary" type="button">Kopírovat odkaz</button><p id="pl-share-status" role="status"></p></dialog>
</body></html>
