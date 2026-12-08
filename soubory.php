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

function vz2_file_browser_nodes(array $nodes, int $depth = 0): void {
    foreach ($nodes as $node) {
        if (isset($node['children'])) { ?>
<li data-file-folder>
    <details<?= $depth === 0 ? ' open' : '' ?>>
        <summary class="file-folder-name"><span class="folder-icon" aria-hidden="true"></span><?= auth_h($node['name']) ?></summary>
        <ul><?php vz2_file_browser_nodes($node['children'], $depth + 1); ?></ul>
    </details>
</li>
        <?php } else { ?>
<li class="file-entry" data-file-kind="<?= auth_h($node['kind']) ?>">
    <?php if (isset($node['audio'])): ?>
        <details class="file-actions" data-audio="<?= auth_h(json_encode($node['audio'], JSON_THROW_ON_ERROR)) ?>">
            <summary><span class="file-icon" aria-hidden="true"></span><span class="file-name"><?= auth_h($node['name']) ?></span><span class="file-menu-indicator" aria-hidden="true">⋯</span></summary>
            <div class="file-action-list" role="group" aria-label="Akce souboru">
                <?php if (isset($node['open'])): ?>
                    <a href="<?= auth_h($node['open']) ?>"><?= auth_h($node['open_label']) ?></a>
                <?php endif; ?>
                <a href="<?= auth_h($node['url']) ?>">Stáhnout</a>
                <button type="button" class="file-keep">Podržet v zařízení</button>
                <small class="file-action-status" role="status" hidden></small>
            </div>
        </details>
    <?php elseif (isset($node['document']) || isset($node['preview'])): ?>
        <button type="button" class="file-name file-direct" data-preview="<?= auth_h($node['document'] ?? $node['preview']) ?>"<?= isset($node['document']) ? ' data-document' : '' ?>><span class="file-icon" aria-hidden="true"></span><?= auth_h($node['name']) ?></button>
    <?php else: ?>
        <a class="file-name file-direct" href="<?= auth_h($node['url']) ?>"><span class="file-icon" aria-hidden="true"></span><?= auth_h($node['name']) ?></a>
    <?php endif; ?>
    <small><?= auth_h($node['type']) ?></small>
    <?php if (isset($node['preview'])): ?>
        <a href="<?= auth_h($node['url']) ?>" aria-label="<?= auth_h('Stáhnout '.$node['name']) ?>">Stáhnout</a>
    <?php endif; ?>
</li>
        <?php }
    }
}

$config = isset($tree) ? ['cachePrefix'=>'vz2:'.VZ2_DATASET_KEY.':'.VZ2_ENVIRONMENT.':'] : null;
?>
<!doctype html>
<html lang="cs" data-theme="<?= site_theme() ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Soubory · Zkušebna DK!</title>
<?php foreach (['themes', 'vz2-file-browser'] as $name): ?>
<link rel="stylesheet" href="css/<?= $name ?>.css?v=<?= filemtime(__DIR__.'/css/'.$name.'.css') ?>">
<?php endforeach; ?>
<script>window.VZ2=<?= json_encode($config, JSON_HEX_TAG | JSON_THROW_ON_ERROR) ?>;</script>
<?php if ($config !== null) foreach (['vz2-cache', 'vz2-downloads', 'vz2-file-browser'] as $name): ?>
<script defer src="js/<?= $name ?>.js?v=<?= filemtime(__DIR__.'/js/'.$name.'.js') ?>"></script>
<?php endforeach; ?>
</head>
<body class="file-browser">
<header class="file-browser-header">
    <a class="file-browser-brand" href="index.php?v=2">ZKUŠEBNA DK!</a>
    <?php $standalonePage = 'soubory.php'; require __DIR__.'/php/inc/vz2_page_menu.php'; ?>
</header>
<main>
    <h1>Soubory</h1>
    <?php if (isset($error)): ?>
        <p role="alert"><?= auth_h($error) ?></p>
    <?php else: ?>
    <div class="file-browser-tools">
        <label for="file-filter">Zobrazit</label>
        <select id="file-filter">
            <option value="all">Vše</option>
            <option value="audio">Nahrávky</option>
            <option value="text">Texty</option>
            <option value="image">Obrázky</option>
            <option value="pdf">PDF</option>
            <option value="other">Ostatní</option>
        </select>
        <div class="file-folder-actions" role="group" aria-label="Složky">
            <button type="button" data-fold="expand">Rozbalit vše</button>
            <button type="button" data-fold="collapse">Sbalit vše</button>
            <button type="button" data-fold="subfolders">Sbalit podsložky</button>
        </div>
    </div>
    <p id="file-count" aria-live="polite"></p>
    <ul id="file-tree" aria-label="Soubory podle složek"><?php vz2_file_browser_nodes($tree); ?></ul>
    <dialog id="file-preview" aria-labelledby="file-preview-title">
        <header><h2 id="file-preview-title"></h2><form method="dialog"><button>Zavřít</button></form></header>
        <div id="file-preview-content"></div>
    </dialog>
    <?php endif; ?>
</main>
</body>
</html>
