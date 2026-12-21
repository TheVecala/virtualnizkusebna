<?php
declare(strict_types=1);

function vz2_file_browser_size(int $bytes): string {
    $value = $bytes;
    $unit = 'B';
    foreach (['KiB', 'MiB', 'GiB', 'TiB'] as $next) {
        if ($value < 1024) break;
        $value /= 1024;
        $unit = $next;
    }
    return number_format($value, $unit === 'B' ? 0 : 1, ',', ' ')."\u{00A0}".$unit;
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
        <div class="file-actions" data-audio="<?= auth_h(json_encode($node['audio'], JSON_THROW_ON_ERROR)) ?>">
            <button type="button" aria-haspopup="dialog"><span class="file-icon" aria-hidden="true"></span><span class="file-name"><?= auth_h($node['name']) ?></span><span class="file-menu-indicator" aria-hidden="true">•••</span></button>
            <div hidden class="file-action-list" role="group" aria-label="Akce souboru">
                <?php if (isset($node['open'])): ?>
                    <a href="<?= auth_h($node['open']) ?>"><?= auth_h($node['open_label']) ?></a>
                <?php endif; ?>
                <a href="<?= auth_h($node['url']) ?>">Stáhnout</a>
                <button type="button" class="file-keep">Podržet v zařízení</button>
                <small class="file-action-status" role="status" hidden></small>
            </div>
        </div>
    <?php elseif (isset($node['document']) || isset($node['preview'])): ?>
        <button type="button" class="file-name file-direct" data-preview="<?= auth_h($node['document'] ?? $node['preview']) ?>"<?= isset($node['document']) ? ' data-document' : '' ?>><span class="file-icon" aria-hidden="true"></span><?= auth_h($node['name']) ?></button>
    <?php else: ?>
        <a class="file-name file-direct" href="<?= auth_h($node['url']) ?>"><span class="file-icon" aria-hidden="true"></span><?= auth_h($node['name']) ?></a>
    <?php endif; ?>
    <small class="file-meta">
        <span><?= auth_h($node['type']) ?></span>
        <span class="file-size" title="<?= $node['byte_size'] ?> B"><?= auth_h(vz2_file_browser_size($node['byte_size'])) ?></span>
    </small>
    <?php if (isset($node['preview'])): ?>
        <a href="<?= auth_h($node['url']) ?>" aria-label="<?= auth_h('Stáhnout '.$node['name']) ?>">Stáhnout</a>
    <?php endif; ?>
</li>
        <?php }
    }
}

?>
<section id="file-browser" class="standalone-layout" aria-labelledby="file-browser-title">
    <?php require __DIR__.'/vz2_options_panel.php'; ?>
    <section class="file-browser-content" aria-label="Seznam souborů">
        <p id="file-empty" role="status" hidden>Žádné soubory k zobrazení.</p>
        <ul id="file-tree" aria-label="Soubory podle složek"><?php vz2_file_browser_nodes($tree); ?></ul>
    </section>
    <dialog id="file-preview" aria-labelledby="file-preview-title">
        <header><h2 id="file-preview-title"></h2><form method="dialog"><button>Zavřít</button></form></header>
        <div id="file-preview-content"></div>
    </dialog>
</section>
