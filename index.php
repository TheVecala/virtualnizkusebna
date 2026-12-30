<?php
declare(strict_types=1);
$maintenanceMode = false; // true = zapnuto, false = vypnuto
if ($maintenanceMode) {
    header('Location: maintenance.html', true, 302);
    exit;
}

require_once __DIR__ . '/php/inc/session.php';
app_session_start();
header('Cache-Control: no-store');
require_once __DIR__.'/config.php';
require_once __DIR__.'/php/inc/vz2_core.php';
require_once __DIR__.'/php/inc/card_help.php';
require_once __DIR__.'/php/inc/vz2_share.php';
try{
    vz2_ready();
    if (($_SESSION['logged_in_single'] ?? false) !== true ||
        ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && isset($_POST['submit_single'], $_POST['share_return'])) {
        require __DIR__.'/php/loginbox4.php';return;
    }
    vz2_login();
}catch(Vz2Error $e){http_response_code($e->status);echo '<p>'.auth_h($e->getMessage()).'</p><a href="index.php">Zpět do zkušebny</a>';return;}
$write=defined('VZ2_WRITES_ENABLED') && VZ2_WRITES_ENABLED === true && !empty($_SESSION['user_id']);
$config=['userId'=>(int)($_SESSION['user_id']??0),'csrf'=>auth_csrf_token(),'write'=>$write,'admin'=>auth_is_admin(),'canCreate'=>$write && (auth_is_admin() || ma_pravo('create_val')),
    'canUpload'=>$write && (auth_is_admin() || ma_pravo('upload')),'canReorder'=>$write && (auth_is_admin() || ma_pravo('reorder')),
    'cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'];
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>" class="vz2-booting"><head><meta charset="utf-8">
<script defer src="js/vz2-controls.js?v=<?=filemtime(__DIR__.'/js/vz2-controls.js')?>"></script>
<script defer src="js/vz2-list-order.js?v=<?=filemtime(__DIR__.'/js/vz2-list-order.js')?>"></script>
<script defer src="js/vz2-recording-dialog.js?v=<?=filemtime(__DIR__.'/js/vz2-recording-dialog.js')?>"></script>
<?php require __DIR__.'/php/inc/browser_compat.php'; ?>
<?php require __DIR__.'/php/inc/vz2_identity.php'; ?>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Zkušebna DK!</title>
<style><?php readfile(__DIR__ . '/css/themes.css'); ?></style>
<!-- Critical startup UI stays inline: it must paint before external CSS and JS arrive. -->
<style>
html.vz2-booting { background: var(--color-boot-bg); }
html.vz2-booting body { margin: 0; overflow: hidden; }
html.vz2-booting body > :not(#vz2-boot) { visibility: hidden; }
#vz2-boot { position: fixed; top: 0; right: 0; bottom: 0; left: 0; inset: 0; z-index: 100000; box-sizing: border-box; padding: max(28px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left)); background: var(--color-boot-bg); color: var(--color-boot-text); font: 14px/1.6 system-ui, sans-serif; overflow: auto; transition: opacity .16s ease; }
#vz2-boot [hidden] { display: none !important; }
#vz2-boot-inner { display: flex; flex-direction: column; width: min(100%, 420px); height: 100%; min-height: 360px; max-height: 720px; margin: auto; }
#vz2-boot-brand { display: flex; align-items: center; gap: 10px; color: var(--color-text-muted); font-size: 11px; font-weight: 650; letter-spacing: .12em; }
#vz2-boot-brand img { background: #292f2b; border-radius: 8px; }
#vz2-boot-brand span { border-left: 1px solid var(--color-divider); padding-left: 10px; }
#vz2-boot-center { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; padding: 30px 0; text-align: center; }
#vz2-boot-title { margin: 0; color: var(--color-boot-text); font: 700 clamp(36px, 10vw, 54px)/1.12 system-ui, sans-serif; letter-spacing: -.045em; }
#vz2-boot-title span { color: var(--color-primary); }
#vz2-boot-subtitle { margin: 20px 0 0; color: var(--color-text-muted); font: 14px/1.7 system-ui, sans-serif; }
#vz2-boot-wave { display: flex; align-items: center; gap: 6px; height: 52px; margin-bottom: 29px; }
#vz2-boot-wave span { width: 5px; height: 12px; border-radius: 4px; background: var(--color-primary); animation: vz2-boot-pulse 1.8s ease-in-out infinite; animation-delay: -.6s; }
#vz2-boot-wave span:nth-child(2), #vz2-boot-wave span:nth-child(6) { height: 24px; animation-delay: -.4s; }
#vz2-boot-wave span:nth-child(3), #vz2-boot-wave span:nth-child(5) { height: 38px; animation-delay: -.2s; }
#vz2-boot-wave span:nth-child(4) { height: 50px; animation-delay: 0s; }
#vz2-boot-footer { min-height: 44px; text-align: center; }
#vz2-boot-status { margin: 0; color: var(--color-text-muted); font: 12px/1.65 system-ui, sans-serif; }
#vz2-boot-retry { margin-top: 14px; min-height: 44px; padding: 8px 18px; border: 1px solid var(--color-primary); border-radius: 5px; background: var(--color-primary-bg); color: var(--color-boot-text); font: 14px/1.5 system-ui, sans-serif; cursor: pointer; }
#vz2-boot-retry:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; }
#vz2-boot.is-leaving { opacity: 0; pointer-events: none; }
#vz2-boot.is-failed #vz2-boot-wave span { animation: none; opacity: .5; }
@keyframes vz2-boot-pulse { 0%, 100% { transform: scaleY(.55); opacity: .6; } 50% { transform: scaleY(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { #vz2-boot { transition: none; } #vz2-boot-wave span { animation: none; } }
</style>
<script>
(function () {
    'use strict';
    let ready = false, failed = false, finished = false, revealing = false, delayed = false, retry = false;
    const $ = id => document.getElementById(id);
    function status() {
        if (finished || !$('vz2-boot')) return;
        $('vz2-boot').classList.toggle('is-failed', failed);
        $('vz2-boot-status').textContent = failed ? 'Zkušebnu se nepodařilo načíst. Zkus to prosím znovu.'
            : delayed ? 'Chvíli to trvá. Stále načítáme…' : 'Načítáme skladby a nahrávky…';
        $('vz2-boot-retry').hidden = !retry;
    }
    const slowTimer = setTimeout(() => { delayed = true; status(); }, 8000);
    // A stalled connection remains recoverable and may still finish on its own.
    const retryTimer = setTimeout(() => { retry = true; status(); }, 30000);
    function fail() {
        if (finished) return;
        failed = retry = true;
        clearTimeout(slowTimer); clearTimeout(retryTimer); status();
    }
    function reveal() {
        if (!ready || failed || finished || revealing) return;
        if ([...document.querySelectorAll('link[data-vz2-style]')].some(link => !link.dataset.loaded)) return;
        revealing = true;
        // Let styles and the responsive layout settle before exposing the app.
        requestAnimationFrame(() => requestAnimationFrame(() => {
            revealing = false;
            if (failed || finished) return;
            finished = true;
            clearTimeout(slowTimer); clearTimeout(retryTimer);
            document.documentElement.classList.remove('vz2-booting');
            $('app-shell').removeAttribute('aria-busy');
            const splash = $('vz2-boot'), hadFocus = splash.contains(document.activeElement);
            splash.setAttribute('aria-hidden', 'true'); splash.inert = true;
            splash.classList.add('is-leaving');
            if (hadFocus) {
                const picker = $('catalog-picker');
                const target = document.body.dataset.layout === 'mobile' && !document.body.hasAttribute('data-side')
                    ? ($('sidebar-open').hidden ? document.querySelector('.shell-menu > summary') : $('sidebar-open'))
                    : picker.hidden ? document.querySelector('#collections button[aria-pressed=true]')
                        || document.querySelector('#workspace-navigation button[aria-pressed=true]') : picker;
                target?.focus({ preventScroll: true });
            }
            setTimeout(() => splash.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
            document.removeEventListener('load', loaded, true);
            window.removeEventListener('error', startupError, true);
            window.removeEventListener('unhandledrejection', fail);
        }));
    }
    function loaded(event) {
        const link = event.target;
        if (!link.matches?.('link[data-vz2-style], link[data-vz2-icons]')) return;
        link.media = 'all'; link.dataset.loaded = 'true'; reveal();
    }
    function startupError(event) {
        if (event.target.matches?.('link[data-vz2-style], script[src]') || event.message) fail();
    }
    document.addEventListener('load', loaded, true);
    window.addEventListener('error', startupError, true);
    window.addEventListener('unhandledrejection', fail);
    document.addEventListener('DOMContentLoaded', status, { once: true });
    window.Vz2Boot = { ready() { ready = true; reveal(); }, fail };
}());
</script>
<link rel="stylesheet" href="css/vz2-song-map-symbol.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-song-map-symbol.css')?>">
<link rel="stylesheet" href="css/vz2-beat-score.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-beat-score.css')?>">
<link rel="stylesheet" data-vz2-style media="print" fetchpriority="high" href="css/multitrack.css?v=<?=filemtime(__DIR__.'/css/multitrack.css')?>"><link rel="stylesheet" data-vz2-style media="print" fetchpriority="high" href="css/vz2.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/card-help.css?v=<?=filemtime(__DIR__ . '/css/card-help.css')?>">
<link rel="stylesheet" data-vz2-icons media="print" onload="this.media='all'" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.19.0/dist/tabler-icons.min.css">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-plays-list.css?v=<?=filemtime(__DIR__.'/css/vz2-plays-list.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-playlists.css?v=<?=filemtime(__DIR__.'/css/vz2-playlists.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-matrix-page.css?v=<?=filemtime(__DIR__.'/css/vz2-matrix-page.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-workspaces.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-workspaces.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-recording-dialog.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-recording-dialog.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-list-order.css?v=<?=hash_file('sha256', __DIR__.'/css/vz2-list-order.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-segments.css?v=<?=filemtime(__DIR__.'/css/vz2-segments.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-overview-render.css?v=<?=filemtime(__DIR__.'/css/vz2-overview-render.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-overview.css?v=<?=filemtime(__DIR__.'/css/vz2-overview.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-ratings.css?v=<?=filemtime(__DIR__.'/css/vz2-ratings.css')?>">
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-car-mode.css?v=<?=filemtime(__DIR__.'/css/vz2-car-mode.css')?>">
<link rel="stylesheet" href="css/vz2-timestamp-editor.css?v=<?=filemtime(__DIR__.'/css/vz2-timestamp-editor.css')?>">
<link rel="stylesheet" href="css/vz2-select.css?v=<?=filemtime(__DIR__.'/css/vz2-select.css')?>">
<script defer src="js/vz2-select.js?v=<?=filemtime(__DIR__.'/js/vz2-select.js')?>"></script>
<link rel="stylesheet" data-vz2-style media="print" href="css/vz2-punk.css?v=<?=filemtime(__DIR__.'/css/vz2-punk.css')?>">
</head><body>
<section id="vz2-boot" aria-label="Načítání zkušebny"><div id="vz2-boot-inner">
<div id="vz2-boot-brand"><img src="meat/vz-punk/logo.png" width="48" height="48" alt=""><span>VIRTUÁLNÍ ZKUŠEBNA</span></div>
<div id="vz2-boot-center"><div id="vz2-boot-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
<h1 id="vz2-boot-title">Zkušebna<br><span>DK!</span></h1><p id="vz2-boot-subtitle">Už to najíždí.....</p></div>
<div id="vz2-boot-footer"><p id="vz2-boot-status" role="status" aria-live="polite">Načítáme skladby a nahrávky…</p><button id="vz2-boot-retry" type="button" hidden onclick="location.reload()">Zkusit znovu</button>
<noscript><style>#vz2-boot-status { display: none; } #vz2-boot-wave span { animation: none; }</style><p id="vz2-boot-noscript">Pro otevření zkušebny povol JavaScript v prohlížeči a obnov stránku.</p></noscript>
</div></div></section>
<header id="topbar"><a class="brand" href="index.php?v=2"><span>ZKUŠEBNA DK!</span></a>
<button id="car-mode-menu-open" class="vz-switch mode-switch" type="button" role="switch" aria-checked="false"><span>Simple mode</span></button>
<nav id="workspace-navigation" aria-label="Pracovní plochy">
<button type="button" data-workspace-target="songs" aria-pressed="true"><i class="punk punk-skladby workspace-nav-icon" aria-hidden="true"></i>Skladby</button>
<button type="button" data-workspace-target="rehearsals" aria-pressed="false"><i class="punk punk-zkousky workspace-nav-icon" aria-hidden="true"></i>Zkoušky</button>
<button type="button" data-workspace-target="playlists" aria-pressed="false"><i class="punk punk-playlisty workspace-nav-icon" aria-hidden="true"></i>Playlisty</button>
<div class="workspace-views" role="group" aria-label="Pohledy">
<button type="button" id="show-history" data-workspace-target="history" aria-pressed="false"><i class="punk punk-matice workspace-nav-icon" aria-hidden="true"></i>Matice</button>
<button type="button" data-workspace-target="segments" aria-pressed="false"><i class="punk punk-useky workspace-nav-icon" aria-hidden="true"></i>Úseky</button>
<button type="button" id="show-mixer" data-workspace-target="mixer" aria-pressed="false"><i class="punk punk-mixer workspace-nav-icon" aria-hidden="true"></i>Mixér</button>
</div>
</nav>
<span class="topbar-account" title="Přihlášený účet: <?=auth_h($_SESSION['user_name']??'Host')?>"><?=auth_h($_SESSION['user_name']??'Host')?></span>
<button type="button" id="show-ideas" class="car-entry" data-workspace-target="ideas" aria-pressed="false" aria-label="Nápady" title="Nápady"><i class="punk punk-napady" aria-hidden="true"></i></button>
<details class="shell-menu"><summary aria-label="Další možnosti" title="Další možnosti"><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span></summary><nav aria-label="Další možnosti">
<button type="button" data-workspace-target="overview" aria-pressed="false">Kompaktní přehled</button>
<?php $cardHelp = card_help_page_catalog(); ?>
<details class="shell-pages"><summary><?=auth_h($cardHelp['ui']->pages)?></summary>
<div class="shell-page-links"><button type="button" id="shell-pages-back">← Zpět do menu</button>
<?php require __DIR__ . '/php/inc/vz2_page_links.php'; ?>
<a class="shell-beta-link" href="help-map.php"><span><?=auth_h($cardHelp['ui']->map)?></span><small class="beta-badge">beta</small></a></div>
</details>
<button type="button" class="menu-group-start" data-guide aria-haspopup="dialog"><i class="ti ti-route" aria-hidden="true"></i> <?=auth_h($cardHelp['cards']->{$cardHelp['guide']['start']}['title'] ?? '')?></button>
<button type="button" data-card-help aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i> <?=auth_h($cardHelp['ui']->help)?></button>
<a href="help.php">Podrobný manuál</a>
<button id="show-offline" class="menu-group-start">Správa souborů v zařízení</button>
<?php if(auth_is_admin()):?><a href="admin.php">Správa účtů</a><button id="show-log">Deník změn</button><?php else:?><button type="button" class="permission-locked" disabled>Správa účtů</button><button type="button" class="permission-locked" disabled>Deník změn</button><?php endif;?>
<button id="logout" class="menu-group-start">Odhlásit</button></nav></details></header>
<svg class="section-icon-definitions" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
<symbol id="section-icon-recordings" viewBox="0 0 24 24"><path d="M3 10v4m4-8v12m4-15v18m4-13v8m4-11v14m3-9v4"/></symbol>
<symbol id="section-icon-refresh" viewBox="0 0 24 24"><path d="M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5"/></symbol>
<symbol id="section-icon-write" viewBox="0 0 24 24"><path d="m4 17 11-11 3 3L7 20H4v-3Zm9-9 3 3M4 5h7M4 20h16"/></symbol>
<symbol id="section-icon-draw" viewBox="0 0 24 24"><path d="M16 3c-3 5-8 8-8 13a4 4 0 0 0 8 0c0-2 2-5 4-8l-4-5ZM8 16c-3 0-5 2-5 5 3 0 5-1 6-3"/></symbol>
<symbol id="section-icon-speak" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/></symbol>
<?php require __DIR__.'/php/inc/vz2_history_icons.php'; ?>
</defs></svg>
<main id="app-shell" aria-busy="true">
<div class="layout"><div id="sidebar-slot"><div id="sidebar-drawer-header"><button id="sidebar-close" class="sidebar-toggle" type="button" aria-label="Zavřít levý panel" title="Zavřít levý panel"><svg class="section-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><aside id="sidebar" aria-label="Výběr skladby nebo zkoušky"><div class="catalog-header"><h2 id="catalog-heading-mobile">Skladby</h2>
<button id="create-collection-open" type="button">+ Nová skladba</button>
<button id="catalog-close" type="button" aria-label="Zavřít výběr" title="Zavřít výběr">×</button></div>
<h2 id="catalog-heading">Skladby</h2>
<div id="collections"></div>
</aside><aside id="pl-sidebar" aria-label="Playlisty" hidden></aside><div id="history-sidebar-slot" hidden></div><div id="tool-sidebar-slot" hidden></div></div><div id="workspace" role="region" aria-label="Hlavní panel" data-player-position="bottom">
<div id="workspace-notices"><p id="message" role="status" aria-live="polite"></p><p id="connection-status" class="notice" role="status" aria-live="polite" hidden></p>
<?php if(!$write):?><span id="readonly-status" class="notice" title="Režim pouze pro čtení"><span>Režim pouze pro čtení.</span><span>Jen čtení</span></span><?php endif;?>
</div>
<section id="player-shell" aria-label="Looper" data-mode="empty">
<div class="player-header"><div class="player-ident"><i class="punk punk-looper player-emblem" aria-hidden="true"></i><span class="player-mode-label"><strong id="player-mode">Přehrávač</strong></span><button id="player-title" type="button" title="Přejít ke zdroji nahrávky" disabled><span id="player-title-full"></span><span id="player-title-mobile"></span></button></div>
<div class="looper-header-controls" role="group" aria-label="Ovládání přehrávání">
<button id="looper-restart" type="button" title="Na začátek" aria-label="Na začátek"><i class="ti ti-player-track-prev" aria-hidden="true"></i></button>
<button id="looper-back" type="button" title="Zpět o 5 sekund" aria-label="Zpět o 5 sekund"><i class="ti ti-player-skip-back" aria-hidden="true"></i></button>
<button id="looper-play" type="button" title="Přehrát" aria-label="Přehrát"><i class="ti ti-player-play-filled" aria-hidden="true"></i></button>
<button id="looper-forward" type="button" title="Vpřed o 5 sekund" aria-label="Vpřed o 5 sekund"><i class="ti ti-player-skip-forward" aria-hidden="true"></i></button>
<div class="looper-volume-control"><button id="looper-mute" type="button" title="Ztlumit zvuk" aria-label="Ztlumit zvuk" aria-pressed="false"><i class="ti ti-volume" aria-hidden="true"></i></button><input id="looper-volume" aria-label="Hlasitost" type="range" min="0" max="1" step="0.01" value="1"><output id="looper-volume-value">100%</output></div>
</div>
<button id="player-play" type="button" aria-label="Přehrát" disabled>▶</button>
<div class="player-layout-controls">
<button id="player-help" class="card-help-trigger" type="button" data-card-help="recordings" aria-haspopup="dialog" aria-label="Nápověda přehrávače" title="Nápověda přehrávače"><i class="ti ti-help-circle" aria-hidden="true"></i></button>
<button id="player-collapse" type="button" aria-label="Sbalit přehrávač" aria-expanded="true" disabled><i class="ti ti-chevron-up" aria-hidden="true"></i></button>
<details id="looper-options"><summary aria-label="Otevřít nabídku editoru" title="Další možnosti" aria-controls="looper-menu"><i class="ti ti-dots-vertical" aria-hidden="true"></i></summary><div id="looper-menu">
<div id="looper-menu-actions" class="looper-menu-section"><button id="looper-offline" type="button"><i id="looper-offline-icon" class="ti ti-wifi-off" aria-hidden="true"></i><span><span id="looper-offline-label">Podržet v zařízení</span></span></button><button id="looper-copy-link" type="button"><i class="ti ti-share" aria-hidden="true"></i><span>Sdílet</span></button><a id="looper-export"><i class="ti ti-file-export" aria-hidden="true"></i><span>Export časových značek</span></a></div>
<div class="looper-menu-section"><button id="looper-close" class="looper-menu-danger" type="button"><i class="ti ti-x" aria-hidden="true"></i><span>Zavřít editor</span></button></div>
</div></details>
<button class="player-position-button" type="button" data-player-position="top" aria-label="Nahoře" title="Nahoře" aria-pressed="false"><span aria-hidden="true">↑</span></button>
<button class="player-position-button" type="button" data-player-position="bottom" aria-label="Dole" title="Dole" aria-pressed="true"><span aria-hidden="true">↓</span></button>
<button id="player-fullscreen" class="panel-fullscreen-button" type="button" aria-label="Celá obrazovka: Looper a Mixér" title="Celá obrazovka" aria-pressed="false" disabled><i class="ti ti-maximize" aria-hidden="true"></i></button>
</div>
<button id="player-close" type="button" aria-label="Zavřít přehrávač" disabled>×</button></div>
<div id="player-body" hidden>
<section id="looper-panel" hidden aria-label="Editor">
<div id="looper-visuals">
<div id="looper-wave-scroll" hidden><div id="looper-wave-track"><canvas id="looper-wave" aria-label="Průběh nahrávky; kliknutím lze nastavit čas"></canvas><div id="looper-rating-track"></div><div id="looper-wave-markers"></div></div><span id="looper-wave-name" aria-hidden="true"></span></div>
<div id="looper-segments" hidden></div>
<div id="looper-view-controls">
<div id="looper-range" role="group" aria-label="Smyčka">
<div class="loop-boundary">
<button type="button" data-edge="start" data-direction="-1" aria-label="Posunout A zpět">−</button>
<button type="button" id="looper-a" title="Nastavit začátek smyčky v aktuálním čase">A</button>
<button type="button" data-edge="start" data-direction="1" aria-label="Posunout A dopředu">+</button></div>
<div class="loop-boundary">
<button type="button" data-edge="end" data-direction="-1" aria-label="Posunout B zpět">−</button>
<button type="button" id="looper-b" title="Nastavit konec smyčky v aktuálním čase">B</button>
<button type="button" data-edge="end" data-direction="1" aria-label="Posunout B dopředu">+</button></div>
<button id="looper-loop" type="button" title="Opakovat smyčku" aria-label="Opakovat smyčku" aria-pressed="false"><i class="ti ti-repeat" aria-hidden="true"></i><span>Smyčka</span></button>
<button type="button" id="looper-clear" aria-label="Zrušit hranice smyčky" title="Zrušit hranice smyčky">×</button></div>
<div id="looper-zoom-controls" class="timeline-zoom-controls" role="group" aria-label="Přiblížení časové osy" hidden><button id="looper-zoom-out" type="button" title="Oddálit" aria-label="Oddálit">−</button><button id="looper-zoom-in" type="button" title="Přiblížit" aria-label="Přiblížit">+</button><button id="looper-zoom-reset" type="button">Celá nahrávka</button></div>
<div class="looper-view-switch" role="group" aria-label="Zobrazení nahrávky"><button id="looper-view-slider" type="button" aria-pressed="true">posuvník</button><button id="looper-view-wave" type="button" aria-pressed="false">značky</button><button id="looper-view-segments" type="button" aria-pressed="false">úseky</button><button id="looper-compare-segments" type="button">Porovnat úseky</button><label id="looper-wave-option" hidden><input id="looper-show-wave" type="checkbox"> Wave</label><label id="looper-rating-option" hidden><input id="looper-show-ratings" type="checkbox" checked> Palce</label></div>
</div>
<div class="timeline"><output id="looper-time">00:00</output><input id="looper-seek" aria-label="Čas v editoru" type="range" min="0" max="0" step="0.01" value="0"><output id="looper-duration">00:00</output></div>
</div>
<small id="looper-offline-status">přehrávám ze sítě</small><div id="looper-wave-feedback">
<p id="looper-storage-error" hidden></p>
<p id="looper-boundary-warning" hidden></p>
<p id="looper-error" hidden></p>
<p id="looper-status" role="status"></p><small id="looper-transfer-status" role="status" hidden></small><button id="looper-wave-retry" type="button" hidden>Zkusit znovu</button><button id="looper-wave-create" type="button" title="Vytvořit křivku z audia. Pokud není v zařízení, stáhne se celá nahrávka." hidden>Vytvořit křivku</button></div>
<div id="looper-action-row"></div>
<div id="looper-timestamps"></div></section>
</div></section>
<div id="workspace-frame">
<div id="index-recordings-now" aria-label="Přehrávání v Nahrávkách"></div>
<div id="mobile-dock"></div>
<div class="workspace-content"><div id="workspace-surfaces">
<header id="collection-header" class="workspace-header">
<div class="workspace-heading"><span id="collection-kind-label">Skladby</span><div class="collection-heading-row"><button id="sidebar-open" class="sidebar-toggle" type="button" aria-label="Otevřít levý panel" title="Otevřít levý panel" aria-haspopup="dialog" aria-controls="catalog-dialog" aria-expanded="false"><svg class="section-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m4-8h5m-2-2 2 2-2 2"/></svg></button><h1 id="collection-title"><button id="catalog-picker" type="button" aria-haspopup="dialog" aria-controls="catalog-dialog" aria-expanded="false" title="Vybrat skladbu"><span id="collection-kind-inline">Skladba:</span><i id="collection-kind-icon" class="punk punk-skladby" aria-hidden="true"></i><span id="collection-title-name">Načítám…</span><span class="catalog-chevron" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m4 8 8 8 8-8"/></svg></span></button></h1><button id="collection-help" class="card-help-trigger card-help-context" type="button" data-card-help="songs" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button></div><div id="song-details" class="song-details" hidden></div></div>
<nav id="desktop-panels" class="workspace-controls" aria-label="Zobrazené panely"><button data-desktop-panel="recordings" aria-pressed="true" title="Nahrávky"><i class="punk punk-nahravky section-icon" aria-hidden="true"></i><span class="section-button-label">Nahrávky</span></button><button data-desktop-panel="lyrics" aria-pressed="true" title="Text a akordy"><i class="punk punk-text-akordy section-icon" aria-hidden="true"></i><span class="section-button-label">Text</span></button><button data-desktop-panel="tablature" aria-pressed="true" title="Tabelatura"><i class="punk punk-tabelatura section-icon" aria-hidden="true"></i><span class="section-button-label">Tabelatura</span></button><button data-desktop-panel="discussion" aria-pressed="false" title="Diskuse"><i class="punk punk-diskuse section-icon" aria-hidden="true"></i><span class="section-button-label">Diskuse</span></button></nav>
</header>
<section id="song-workspace" data-workspace="panels" aria-label="Pracovní plocha skladby">
<div id="content-area">
<section id="panel-recordings" class="panel" data-panel="recordings" aria-label="Nahrávky"><div class="panel-header"><i class="punk punk-nahravky section-icon panel-section-icon" aria-hidden="true"></i><h2>Nahrávky</h2><div class="panel-header-actions"><button id="upload-open" type="button" aria-haspopup="dialog" aria-controls="upload-dialog" title="Vložit soubor" aria-label="Vložit soubor" hidden><i class="ti ti-upload" aria-hidden="true"></i><span>Vložit soubor</span></button></div></div><div class="panel-body"><div id="rehearsal-files"></div>
<div id="recordings-views" hidden>
<details id="song-files"><summary>Masterované verze (<span>0</span>)</summary></details>
<button type="button" id="recordings-filters" aria-expanded="false" aria-controls="index-plays"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i> Filtry a hledání</button>
</div>
<div id="index-plays" hidden></div>
<section id="content"><p>Načítám…</p></section>
<section id="operations" hidden><h2 class="card-help-section-heading">Nedokončené operace<button id="file-operations-help" class="card-help-trigger card-help-context" type="button" data-card-help="file_operations" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button></h2><div></div></section>
</div></section>
<section id="panel-lyrics" class="panel" data-panel="lyrics" aria-label="Text a akordy"><div class="panel-header"><i class="punk punk-text-akordy section-icon panel-section-icon" aria-hidden="true"></i><h2>Text a akordy</h2><button id="lyrics-help" class="card-help-trigger card-help-context" type="button" data-card-help="lyrics" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><div id="lyrics-actions" class="panel-header-actions"></div></div><div id="lyrics-content" class="panel-body"></div></section>
<section id="panel-tablature" class="panel" data-panel="tablature" aria-label="Tabelatura"><div class="panel-header"><i class="punk punk-tabelatura section-icon panel-section-icon" aria-hidden="true"></i><h2>Tabelatura</h2><button id="songmap-help" class="card-help-trigger card-help-context" type="button" data-card-help="songmap" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><div id="tablature-actions" class="panel-header-actions"></div></div><div id="tablature-content" class="panel-body"><div id="song-map-content"></div><div id="rehearsal-timestamps" hidden></div></div></section>
<section id="panel-discussion" class="panel" data-panel="discussion" aria-label="Diskuse"><div class="panel-header"><i class="punk punk-diskuse section-icon panel-section-icon" aria-hidden="true"></i><h2>Diskuse</h2><button id="discussion-help" class="card-help-trigger card-help-context" type="button" data-card-help="discussion" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><div id="discussion-actions" class="panel-header-actions"></div></div><div id="discussion-content" class="panel-body"></div></section>
</div></section>
<section id="playlists-workspace" class="pl-scope" data-workspace="playlists" aria-labelledby="playlist-heading" hidden>
<h2 id="playlist-heading" hidden>Playlisty</h2>
<?php require __DIR__.'/php/inc/vz2_playlist_view.php'; ?>
</section>
<?php require __DIR__.'/php/inc/vz2_history_view.php'; ?>
<section id="ideas-workspace" data-workspace="ideas" hidden aria-label="Nápady" aria-labelledby="ideas-title"><header class="panel-header workspace-header"><h2 id="ideas-title">Nápady</h2><div id="ideas-controls-slot"><nav id="ideas-controls" class="workspace-controls" aria-label="Sekce nápadů"><button type="button" data-idea-section="write" aria-pressed="true" title="Piš"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-write"/></svg><span>Piš</span></button><button type="button" data-idea-section="draw" aria-pressed="false" title="Kresli"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-draw"/></svg><span>Kresli</span></button><button type="button" data-idea-section="speak" aria-pressed="false" title="Mluv"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-speak"/></svg><span>Mluv</span></button><button id="ideas-help" class="card-help-trigger card-help-context" type="button" data-card-help="ideas" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button></nav></div></header><div id="ideas-write" class="panel-body content-editor" data-idea-panel="write"></div><div id="ideas-draw" class="panel-body idea-future" data-idea-panel="draw" hidden><h3>Kresli</h3><p>Prostor pro kresby a náčrty připravujeme.</p></div><div id="ideas-speak" class="panel-body idea-future" data-idea-panel="speak" hidden><h3>Mluv</h3><p>Prostor pro hlasové nápady připravujeme.</p></div><div id="ideas-shared" class="panel-body content-editor" aria-label="Společná fronta nápadů"></div></section>
<section id="segments-workspace" class="tool-workspace" data-workspace="segments" aria-labelledby="segments-title" hidden>
<header class="panel-header workspace-header"><h2 id="segments-title">Úseky nahrávek</h2></header>
<div class="panel-body segments-page"><?php require __DIR__ . '/php/inc/vz2_segments_view.php'; ?></div>
</section>
<section id="overview-workspace" class="tool-workspace" data-workspace="overview" aria-labelledby="overview-title" hidden>
<header class="panel-header workspace-header"><h2 id="overview-title">Kompaktní přehled</h2></header>
<div class="panel-body"><?php require __DIR__ . '/php/inc/vz2_overview_view.php'; ?></div>
</section>
</div></div>
<div id="mobile-sections-dock">
<nav id="mobile-panels" class="workspace-controls" aria-label="Sekce skladby nebo zkoušky">
<button data-mobile-panel="recordings" aria-pressed="true" aria-label="Nahrávky" title="Nahrávky"><img class="panel-character-icon" src="meat/ikona_nahravky.png" alt=""><span class="section-button-label">Nahrávky</span></button>
<button data-mobile-panel="lyrics" aria-pressed="false" aria-label="Text a akordy" title="Text a akordy"><img class="panel-character-icon" src="meat/ikona_text.png" alt=""><span class="section-button-label">Text</span></button>
<button data-mobile-panel="tablature" aria-pressed="false" aria-label="Tabelatura" title="Tabelatura"><img class="panel-character-icon" src="meat/ikona_skladby.png" alt=""><span class="section-button-label">Tabelatura</span></button>
<button data-mobile-panel="discussion" aria-pressed="false" aria-label="Diskuse" title="Diskuse"><img class="panel-character-icon" src="meat/ikona_diskuse.png" alt=""><span class="section-button-label">Diskuse</span></button>
</nav>
</div></div></div></div>
<section id="activity" class="utility-panel" hidden aria-label="Deník změn"><div class="dialog-header"><h2>Deník změn</h2>
<button class="card-help-trigger" type="button" data-card-help="activity" aria-haspopup="dialog" aria-label="Nápověda Deníku změn" title="Nápověda Deníku změn">Nápověda</button>
<button class="modal-close" type="button" data-close-utility="activity" aria-label="Zavřít deník" title="Zavřít deník">×</button></div>
<div class="log-modes" role="group" aria-label="Zobrazení deníku">
    <button type="button" data-mode="timeline" aria-pressed="true">Časová osa</button>
    <button type="button" data-mode="table" aria-pressed="false">Tabulka</button>
    <button type="button" data-mode="summary" aria-pressed="false">Souhrny</button>
    <button type="button" data-mode="charts" aria-pressed="false">Grafy</button>
</div>
<form class="log-filters" role="search">
    <div class="log-search">
        <input type="search" name="q" maxlength="200" aria-label="Hledat v celé historii" placeholder="Hledat v historii…" autocomplete="off">
        <button type="button" id="log-toggle" aria-controls="log-options" aria-expanded="false">Filtry</button>
        <button type="button" id="log-clear" hidden>Zrušit</button>
    </div>
    <div id="log-options" hidden>
        <select name="actor" aria-label="Uživatel"><option value="">Všichni uživatelé</option></select>
        <select name="period" aria-label="Období">
            <option value="">Celá historie</option><option value="today">Dnes</option><option value="yesterday">Včera</option>
            <option value="week">Posledních 7 dní</option><option value="month">Posledních 30 dní</option><option value="custom">Vlastní období</option>
        </select>
        <select name="object" aria-label="Typ objektu"><option value="">Všechny objekty</option></select>
        <select name="category" aria-label="Druh operace"><option value="">Všechny operace</option></select>
        <select name="song" aria-label="Skladba"><option value="">Všechny skladby</option></select>
        <select name="rehearsal" aria-label="Zkouška"><option value="">Všechny zkoušky</option></select>
        <select name="environment" aria-label="Prostředí"><option value="">Alfa i Beta</option><option value="alpha">Alfa</option><option value="beta">Beta</option></select>
        <div class="log-dates" hidden><label>Od <input type="date" name="from"></label><label>Do <input type="date" name="to"></label></div>
    </div>
</form>
<div class="log-scroll"><div class="log-entries"></div><div class="log-status" role="status"></div><button type="button" id="log-more" hidden>Starší změny</button></div></section>
<section id="offline-files" class="utility-panel" hidden aria-label="Správa souborů v zařízení"><div class="dialog-header"><h2>Správa souborů v zařízení</h2><button class="card-help-trigger" type="button" data-card-help="offline" aria-haspopup="dialog" aria-label="Nápověda offline úložiště" title="Nápověda offline úložiště"><i class="ti ti-help-circle" aria-hidden="true"></i></button><button class="modal-close" type="button" data-close-utility="offline-files" aria-label="Zavřít správu souborů" title="Zavřít správu souborů">×</button></div><div class="offline-files-list"></div><div class="offline-footer"><button id="offline-clear" class="danger">Odebrat vše</button></div></section>
<dialog id="track-name-dialog" aria-labelledby="track-name-title">
<form method="dialog" class="dialog-header"><h2 id="track-name-title">Název stopy</h2><button class="modal-close" aria-label="Zavřít">×</button></form>
<p></p></dialog>
<section id="mixer-panel" class="mt-shell" hidden aria-label="Mixér">
<div class="toolbar mixer-selection">
<button type="button" id="mixer-back" class="workspace-back" aria-label="Zpět z Mixéru" title="Zpět z Mixéru"><span aria-hidden="true">←</span></button>
<i class="punk punk-mixer" aria-hidden="true"></i><strong>Mixér</strong><small class="beta-badge">beta</small>
<strong id="mixer-context"></strong>
<button type="button" id="mixer-close" hidden aria-controls="mixer-library" aria-expanded="false">Výběr</button>
<button type="button" data-card-help="mixer" aria-label="Nápověda Mixéru">?</button></div>
<div id="mixer-storage" role="status"></div>
<div id="mt-notice" role="status" hidden></div>
<div id="mt-loading-panel" hidden><p id="mt-load-summary"></p><div id="mt-track-statuses"></div><button id="mt-loading-cancel">Zrušit načítání</button></div>
<section id="mixer-library" aria-label="Vícestopé nahrávky">
<h2>Vícestopé nahrávky</h2>
<ul id="mixer-list"></ul>
</section>
<div id="mixer-console" hidden>
<div class="mt-internal-transport toolbar" role="group" aria-label="Přehrávání mixu">
<div class="mix-playback">
<button id="mt-restart" title="Na začátek" aria-label="Na začátek"></button>
<button id="mt-backward">−5 s</button>
<button id="mt-play" aria-label="Přehrát"></button>
<button id="mt-forward">+5 s</button>
</div>
<div class="mix-volume">
<button id="mt-mute" aria-label="Ztlumit zvuk"></button>
<input id="mt-master-volume" aria-label="Hlasitost mixu" type="range" min="0" max="100" value="100">
<output id="mt-master-value" for="mt-master-volume">100 %</output>
</div>
<details id="mixer-options"><summary>Možnosti</summary><div class="toolbar">
<button id="mt-offline" aria-pressed="false"><i id="mt-offline-icon" class="ti ti-wifi-off" aria-hidden="true"></i><span><span id="mt-offline-label">Podržet v zařízení</span><small id="mt-offline-status"></small></span></button>
<button id="mixer-export" type="button" disabled><i class="ti ti-file-export" aria-hidden="true"></i><span>Export časových značek</span></button>
<button id="mixer-copy-link" type="button"><i class="ti ti-share" aria-hidden="true"></i><span>Sdílet</span></button>
</div></details>
</div>
<div class="timeline"><output id="mt-current-time">00:00</output><input id="mt-seek" aria-label="Pozice v nahrávce" type="range" min="0" max="0" step="0.01" value="0"><output id="mt-total-time">00:00</output></div>
<div id="mixer-action-row"><button id="mt-mixer-toggle" type="button" aria-label="Rozbalit mix" aria-expanded="false" aria-controls="mt-mixer" hidden>Mix</button></div>
<div id="mt-mixer" hidden><div id="mt-tracks"></div></div>
<div id="mixer-timestamps"></div>
</div>
</section></main>
<dialog id="catalog-dialog" aria-label="Skladby a zkoušky"><div id="catalog-dialog-slot"></div></dialog>
<?php if($config['canCreate']):?><dialog id="create-collection-dialog" aria-labelledby="create-collection-title"><form id="create-collection"><div class="dialog-header"><h2 id="create-collection-title">Nová skladba</h2><button id="collection-management-help" class="card-help-trigger card-help-context" type="button" data-card-help="collection_management" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><button id="create-collection-cancel" class="modal-close" type="button" aria-label="Zavřít vytvoření skladby nebo zkoušky" title="Zavřít">×</button></div><label>Nový název<input name="title" maxlength="200" required></label><p class="edit-error" role="alert"></p><div class="toolbar"><button>Vytvořit</button></div></form></dialog><?php endif;?>

<?php require __DIR__.'/php/inc/vz2_history_dialogs.php'; ?>
<?php if($config['canUpload']):?><dialog id="upload-dialog" aria-labelledby="upload-title"></dialog><?php endif;?>
<dialog id="editor"><form id="edit-form"><div class="dialog-header"><h2>Upravit</h2><button type="button" id="edit-cancel" class="modal-close" aria-label="Zavřít úpravu" title="Zavřít">×</button></div><label>Název<input name="title" maxlength="200" required></label><label id="summary-label">Popisek<textarea name="summary" maxlength="10000" rows="5"></textarea></label><p class="edit-error" role="alert"></p><div class="toolbar"><button>Uložit</button><button type="button" id="edit-reload" hidden>Načíst aktuální verzi k porovnání</button><button type="button" id="edit-rebase" hidden>Použít aktuální revizi</button></div><pre id="edit-current" hidden></pre></form></dialog>
<dialog id="move-dialog" aria-labelledby="move-title"><form id="move-form"><div class="dialog-header"><h2 id="move-title">Přesunout <span id="move-item-title"></span></h2><button type="button" id="move-cancel" class="modal-close" aria-label="Zavřít přesun" title="Zavřít">×</button></div><p id="move-links-info" class="muted" hidden></p><label>Cílová skladba nebo zkouška<select name="collection_id" required></select></label><p class="edit-error" role="alert"></p><div class="toolbar"><button type="submit">Potvrdit přesun</button></div></form></dialog>
<dialog id="logout-dialog" aria-labelledby="logout-title"><span class="logout-icon" aria-hidden="true">🎸</span><p id="logout-title">Opravdu chceš opustit zkušebnu?</p><p id="logout-error" class="edit-error" role="alert" hidden></p><button id="logout-confirm" type="button">zpět do reálného světa</button><button id="logout-cancel" type="button">zůstat ve zkušebně</button></dialog>
<?php require __DIR__.'/php/inc/vz2_car_view.php'; ?>
<dialog id="car-picker" aria-labelledby="car-picker-title">
  <header><h2 id="car-picker-title">Vybrat zkoušku</h2><button class="modal-close" type="button" id="car-picker-close" aria-label="Zavřít výběr">×</button></header>
  <div id="car-options"></div>
</dialog>
<dialog id="car-links" aria-label="Sdílet nahrávku">
  <form method="dialog"><header><h2>Sdílet</h2><button class="modal-close" aria-label="Zavřít">×</button></header>
    <button type="button" id="car-whole">Celá nahrávka</button>
    <button type="button" id="car-at">Aktuální čas</button>
    <input id="car-url" readonly hidden aria-label="Odkaz">
    <p id="car-copy-status" role="status"></p>
  </form>
</dialog>
<dialog id="time-link-dialog" aria-labelledby="time-link-title"><form method="dialog"><div class="dialog-header"><h2 id="time-link-title">Odkaz na pozici</h2><button type="button" id="time-link-close" class="modal-close" aria-label="Zavřít">×</button></div><label class="time-link-option"><input id="time-link-car" type="checkbox"> Otevřít v režimu Rychlý poslech</label><p>Odkaz otevře nahrávku na aktuálním čase. Přehrávání se spustí stiskem Play.</p><p id="time-link-status" role="status"></p><div class="toolbar"><button id="time-link-copy" type="button">Kopírovat odkaz</button></div></form></dialog>
<script type="application/json" id="card-help-data"><?=card_help_json_for_page()?></script>
<script defer src="js/card-help.js?v=<?=filemtime(__DIR__ . '/js/card-help.js')?>"></script>
<?php vz2_share_assets(); ?>
<script>window.VZ2=<?=json_encode($config,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_QUOT|JSON_HEX_APOS)?>;
window.MULTITRACK_CONFIG={listUrl:'php/ajax/vz2.php?action=mixer',detailUrl:'php/ajax/vz2.php?action=mixer&id={id}',cacheDb:'zkusebna-vz2-cache',cacheStore:'audio',cachePrefix:window.VZ2.cachePrefix,requireFreshMetadata:true};</script>
<script defer src="js/vz2-plays-model.js?v=<?=filemtime(__DIR__.'/js/vz2-plays-model.js')?>"></script>
<script defer src="js/vz2-play-preview.js?v=<?=filemtime(__DIR__.'/js/vz2-play-preview.js')?>"></script>
<script defer src="js/vz2-play-source.js?v=<?=filemtime(__DIR__.'/js/vz2-play-source.js')?>"></script>
<script defer src="js/vz2-notices.js?v=<?=filemtime(__DIR__.'/js/vz2-notices.js')?>"></script>
<script defer src="js/vz2-playback.js?v=<?=filemtime(__DIR__.'/js/vz2-playback.js')?>"></script>
<script defer src="js/vz2-cache.js?v=<?=filemtime(__DIR__ . '/js/vz2-cache.js')?>"></script><script defer src="js/vz2-downloads.js?v=<?=filemtime(__DIR__.'/js/vz2-downloads.js')?>"></script><script defer src="js/vz2-downloads-panel.js?v=<?=filemtime(__DIR__.'/js/vz2-downloads-panel.js')?>"></script><script defer src="js/multitrack.js?v=<?=filemtime(__DIR__.'/js/multitrack.js')?>"></script><script defer src="js/vz2-song-colors.js?v=<?=filemtime(__DIR__.'/js/vz2-song-colors.js')?>"></script><script defer src="js/vz2-timestamp-model.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-model.js')?>"></script><script defer src="js/vz2-ratings.js?v=<?=filemtime(__DIR__ . '/js/vz2-ratings.js')?>"></script><script defer src="js/vz2-timestamp-store.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-store.js')?>"></script><script defer src="js/vz2-timestamp-playback.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-playback.js')?>"></script><script defer src="js/vz2-note-editor.js?v=<?=filemtime(__DIR__.'/js/vz2-note-editor.js')?>"></script><script defer src="js/vz2-timestamp-controls.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-controls.js')?>"></script><script defer src="js/vz2-timestamp-editor.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamp-editor.js')?>"></script><script defer src="js/vz2-timestamps.js?v=<?=filemtime(__DIR__.'/js/vz2-timestamps.js')?>"></script><script defer src="js/vz2-song-map-model.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-song-map-model.js')?>"></script><script defer src="js/vz2-song-map-svg.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-song-map-svg.js')?>"></script><script defer src="js/vz2-bar-detail.js?v=<?=filemtime(__DIR__.'/js/vz2-bar-detail.js')?>"></script><script defer src="js/vz2-beat-score.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-beat-score.js')?>"></script><script defer src="js/vz2-song-map-editor.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-song-map-editor.js')?>"></script><script defer src="js/vz2-song-map.js?v=<?=hash_file('sha256', __DIR__.'/js/vz2-song-map.js')?>"></script><script defer src="js/vz2-content.js?v=<?=filemtime(__DIR__.'/js/vz2-content.js')?>"></script><script defer src="js/vz2-layout.js?v=<?=filemtime(__DIR__.'/js/vz2-layout.js')?>"></script><script defer src="js/vz2-segments-model.js?v=<?=filemtime(__DIR__.'/js/vz2-segments-model.js')?>"></script><script defer src="js/vz2-timeline.js?v=<?=filemtime(__DIR__.'/js/vz2-timeline.js')?>"></script><script defer src="js/vz2-segments-panel.js?v=<?=filemtime(__DIR__.'/js/vz2-segments-panel.js')?>"></script><script defer src="js/vz2-plays-list.js?v=<?=filemtime(__DIR__.'/js/vz2-plays-list.js')?>"></script>
<script defer src="js/vz2-local-player.js?v=<?=filemtime(__DIR__.'/js/vz2-local-player.js')?>"></script>
<dialog id="pl-add" class="pl-scope" aria-labelledby="pl-add-title">
<header class="pl-dialog-head"><h2 id="pl-add-title">Přidat do playlistu</h2><button type="button" id="pl-add-close" aria-label="Zavřít výběr">×</button></header>
<p id="pl-add-message" role="status"></p><div id="pl-add-options" class="pl-playlists"></div>
</dialog>
<script defer src="js/vz2-playlist-store.js?v=<?=filemtime(__DIR__.'/js/vz2-playlist-store.js')?>"></script>
<script defer src="js/vz2-playlist-queue.js?v=<?=filemtime(__DIR__.'/js/vz2-playlist-queue.js')?>"></script>
<script defer src="js/vz2-playlist-workspace.js?v=<?=filemtime(__DIR__.'/js/vz2-playlist-workspace.js')?>"></script>
<script defer src="js/vz2-index-playlists.js?v=<?=filemtime(__DIR__.'/js/vz2-index-playlists.js')?>"></script>
<script defer src="js/vz2-index-recordings.js?v=<?=filemtime(__DIR__.'/js/vz2-index-recordings.js')?>"></script>
<script defer src="js/vz2-player.js?v=<?=filemtime(__DIR__.'/js/vz2-player.js')?>"></script><script defer src="js/vz2-audio.js?v=<?=filemtime(__DIR__.'/js/vz2-audio.js')?>"></script><script defer src="js/vz2-song-details.js?v=<?=filemtime(__DIR__ . '/js/vz2-song-details.js')?>"></script><script defer src="js/vz2-track-labels.js?v=<?=filemtime(__DIR__.'/js/vz2-track-labels.js')?>"></script>
<script defer src="js/vz2-activity.js?v=<?=filemtime(__DIR__.'/js/vz2-activity.js')?>"></script>
<script defer src="js/vz2.js?v=<?=filemtime(__DIR__.'/js/vz2.js')?>"></script>
<script defer src="js/vz2-matrix-cell.js?v=<?=filemtime(__DIR__.'/js/vz2-matrix-cell.js')?>"></script>
<script defer src="js/vz2-matrix-page.js?v=<?=filemtime(__DIR__.'/js/vz2-matrix-page.js')?>"></script>
<script defer src="js/vz2-history.js?v=<?=filemtime(__DIR__.'/js/vz2-history.js')?>"></script>
<script defer src="js/vz2-segments-source.js?v=<?=filemtime(__DIR__ . '/js/vz2-segments-source.js')?>"></script>
<script defer src="js/vz2-segments.js?v=<?=filemtime(__DIR__.'/js/vz2-segments.js')?>"></script>
<script defer src="js/vz2-overview-filter.js?v=<?=filemtime(__DIR__.'/js/vz2-overview-filter.js')?>"></script>
<script defer src="js/vz2-overview-render.js?v=<?=filemtime(__DIR__.'/js/vz2-overview-render.js')?>"></script>
<script defer src="js/vz2-overview.js?v=<?=filemtime(__DIR__.'/js/vz2-overview.js')?>"></script>
<script defer src="js/vz2-car-downloads.js?v=<?=filemtime(__DIR__.'/js/vz2-car-downloads.js')?>"></script>
<script defer src="js/vz2-car-mode.js?v=<?=filemtime(__DIR__.'/js/vz2-car-mode.js')?>"></script>
</body></html>
