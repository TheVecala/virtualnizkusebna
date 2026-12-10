<aside class="standalone-options-sidebar" aria-label="Možnosti zobrazení">
    <div data-standalone-options>
        <?php require __DIR__.'/vz2_'.$optionsPage.($optionsPage === 'file' ? '_browser' : '').'_controls.php'; ?>
    </div>
</aside>
<dialog id="<?= $optionsPage ?>-settings-drawer" class="standalone-options-drawer" aria-labelledby="<?= $optionsPage ?>-settings-title">
    <header>
        <h2 id="<?= $optionsPage ?>-settings-title">Možnosti</h2>
        <form method="dialog"><button class="standalone-options-close" aria-label="Zavřít možnosti">×</button></form>
    </header>
    <div class="standalone-options-slot"></div>
</dialog>
