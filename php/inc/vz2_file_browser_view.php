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
<section id="file-browser" class="file-browser-layout" aria-labelledby="file-browser-title">
    <aside id="file-settings-sidebar" class="file-settings-sidebar" aria-label="Nastavení zobrazení">
        <div id="file-settings-controls" class="file-settings-controls">
            <label for="file-filter">Typ souboru</label>
            <select id="file-filter">
                <option value="all">Vše</option>
                <option value="audio">Nahrávky</option>
                <option value="text">Texty</option>
                <option value="image">Obrázky</option>
                <option value="pdf">PDF</option>
                <option value="other">Ostatní</option>
            </select>
            <label for="file-availability">Dostupnost</label>
            <select id="file-availability">
                <option value="all">Vše</option>
                <option value="offline">V zařízení</option>
                <option value="web">Pouze na webu</option>
            </select>
            <div class="file-folder-actions" role="group" aria-label="Složky">
                <button type="button" data-fold="expand">Rozbalit vše</button>
                <button type="button" data-fold="collapse">Sbalit vše</button>
                <button type="button" data-fold="subfolders">Sbalit podsložky</button>
            </div>
            <p id="file-count" aria-live="polite"></p>
        </div>
    </aside>
    <section class="file-browser-content" aria-label="Seznam souborů">
        <p id="file-empty" role="status" hidden>Žádné soubory k zobrazení.</p>
        <ul id="file-tree" aria-label="Soubory podle složek"><?php vz2_file_browser_nodes($tree); ?></ul>
    </section>
    <dialog id="file-settings-drawer" class="file-settings-drawer" aria-labelledby="file-settings-title">
        <header><h2 id="file-settings-title">Nastavení zobrazení</h2><form method="dialog"><button aria-label="Zavřít nastavení">×</button></form></header>
        <div id="file-settings-slot"></div>
    </dialog>
    <dialog id="file-preview" aria-labelledby="file-preview-title">
        <header><h2 id="file-preview-title"></h2><form method="dialog"><button>Zavřít</button></form></header>
        <div id="file-preview-content"></div>
    </dialog>
</section>
