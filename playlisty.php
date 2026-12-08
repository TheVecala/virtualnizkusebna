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
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Playlisty · Zkušebna DK!</title>
<?php foreach (['themes','vz2-playlists'] as $name): ?>
<link rel="stylesheet" href="css/<?=$name?>.css?v=<?=filemtime(__DIR__.'/css/'.$name.'.css')?>">
<?php endforeach; ?>
<script>window.VZ2=<?=json_encode($config,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_QUOT|JSON_HEX_APOS)?>;</script>
<?php foreach (['vz2-cache','vz2-downloads','vz2-playlist-store','vz2-playlist-queue','vz2-playlists'] as $name): ?>
<script defer src="js/<?=$name?>.js?v=<?=filemtime(__DIR__.'/js/'.$name.'.js')?>"></script>
<?php endforeach; ?>
</head>
<body>
<header class="pl-topbar"><a class="pl-brand" href="index.php?v=2">ZKUŠEBNA DK!</a><span><?=auth_h($_SESSION['user_name']??'Host')?></span><?php $standalonePage = 'playlisty.php'; require __DIR__ . '/php/inc/vz2_page_menu.php'; ?></header>
<main class="pl-main">
    <header class="pl-heading"><div><p class="pl-eyebrow">SPOLEČNÝ POSLECH</p><h1>Playlisty</h1></div><div class="pl-actions">
        <button id="pl-select" type="button" class="pl-primary">Vybrat playlist</button>
        <button id="pl-edit" type="button" disabled>Změnit playlist</button>
        <button id="pl-new" type="button" hidden>+ Nový playlist</button>
    </div></header>
    <p id="pl-status" role="status" aria-live="polite">Načítám playlisty…</p>
    <section class="pl-cover" aria-labelledby="pl-title">
        <div class="pl-art" aria-hidden="true"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="47"/><circle cx="60" cy="60" r="34"/><circle cx="60" cy="60" r="21"/><circle cx="60" cy="60" r="6"/><path d="M94 15v43m0-31 16-5v28"/></svg></div>
        <div class="pl-cover-copy"><p class="pl-eyebrow">PLAYLIST KAPELY</p><h2 id="pl-title">Co si dnes pustíme?</h2>
        <p id="pl-description">Vyber společný playlist nebo sestav nový z nahrávek ve zkušebně.</p><p id="pl-meta" class="pl-muted"></p>
        <div class="pl-actions"><button id="pl-play-all" class="pl-primary" type="button" disabled>▶︎ Přehrát vše</button><button id="pl-share" type="button" disabled>Sdílet odkaz</button></div>
        <p id="pl-snapshot" class="pl-muted" hidden>Playlist je uložený. Rozehraná fronta pokračuje v původním pořadí; nové pořadí spustíš přes Přehrát vše.</p>
        </div>
    </section>
    <p class="pl-tip">Nahrávky hrají za sebou. Seznam rozbalíš ve spodním přehrávači.</p>
    <noscript>Pro přehrávání a úpravy playlistů povol JavaScript.</noscript>
</main>
<section id="pl-player" class="pl-player" aria-label="Přehrávač playlistu">
    <button id="pl-queue-toggle" class="pl-queue-toggle" type="button" aria-expanded="false" aria-controls="pl-queue-panel"><span>☷ &nbsp; Skladby v playlistu <span id="pl-queue-count">0</span></span><span id="pl-queue-arrow" aria-hidden="true">⌃</span></button>
    <div id="pl-queue-panel" class="pl-queue-panel" hidden><ol id="pl-queue"></ol><p id="pl-queue-empty" class="pl-muted">Nejprve vyber playlist.</p></div>
    <div class="pl-player-body"><div class="pl-now"><span class="pl-player-mark" aria-hidden="true">♫</span><div><small id="pl-position">PŘEHRÁVAČ</small><strong id="pl-now-title">Žádná vybraná nahrávka</strong><span id="pl-now-source" class="pl-muted">Vyber playlist nahoře</span></div></div>
    <div class="pl-transport"><button id="pl-prev" type="button" aria-label="Předchozí nahrávka" disabled>❮❮</button><button id="pl-back" type="button" aria-label="Zpět o 10 sekund" disabled>−10</button><button id="pl-play" class="pl-primary pl-play" type="button" aria-label="Přehrát" disabled>▶︎</button><button id="pl-forward" type="button" aria-label="Vpřed o 10 sekund" disabled>+10</button><button id="pl-next" type="button" aria-label="Další nahrávka" disabled>❯❯</button></div>
    <div class="pl-timeline"><output id="pl-time">0:00</output><input id="pl-seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Pozice přehrávání" disabled><output id="pl-duration">0:00</output></div>
    <p id="pl-player-status" role="status" aria-live="polite"></p></div>
    <div id="pl-audio-host" hidden></div>
</section>
<dialog id="pl-picker" aria-labelledby="pl-picker-title"><header class="pl-dialog-head"><h2 id="pl-picker-title">Vybrat playlist</h2><button type="button" data-close="pl-picker" aria-label="Zavřít výběr">×</button></header><p id="pl-picker-status" role="status"></p><div id="pl-playlists" class="pl-playlists"></div></dialog>
<dialog id="pl-editor" class="pl-editor" aria-labelledby="pl-editor-title"><form id="pl-form">
    <header class="pl-dialog-head"><h2 id="pl-editor-title">Změnit playlist</h2><button type="button" data-close="pl-editor" aria-label="Zavřít editor">×</button></header>
    <div class="pl-fields"><label>Název playlistu<input id="pl-name" maxlength="200" required autocomplete="off"></label><label>Popis <span class="pl-muted">(nepovinný)</span><textarea id="pl-desc" maxlength="4000" rows="2"></textarea></label></div>
    <p id="pl-editor-status" role="status" aria-live="polite"></p>
    <div class="pl-editor-columns"><section><h3>Pořadí nahrávek <span id="pl-draft-count"></span></h3><p class="pl-muted">Pořadí změníš šipkami. Odebrání nemaže nahrávku.</p><ol id="pl-draft" class="pl-draft"></ol></section>
    <section><h3>Nahrávky a úseky z matice</h3><input id="pl-search" type="search" placeholder="Nahrávka, úsek, skladba nebo zkouška…" aria-label="Hledat nahrávky"><div id="pl-sources" class="pl-sources"></div></section></div>
    <footer class="pl-dialog-footer"><button id="pl-delete" type="button" class="pl-danger" hidden>Odstranit playlist</button><button type="button" data-close="pl-editor">Zrušit</button><button id="pl-save" type="submit" class="pl-primary">Uložit playlist</button></footer>
</form></dialog>
<dialog id="pl-share-dialog" aria-labelledby="pl-share-title"><header class="pl-dialog-head"><h2 id="pl-share-title">Odkaz na playlist</h2><button type="button" data-close="pl-share-dialog" aria-label="Zavřít sdílení">×</button></header><p>Odkaz otevře aktuální playlist po přihlášení do zkušebny.</p><input id="pl-share-url" readonly aria-label="Odkaz ke zkopírování"><button id="pl-copy" class="pl-primary" type="button">Kopírovat odkaz</button><p id="pl-share-status" role="status"></p></dialog>
</body></html>
