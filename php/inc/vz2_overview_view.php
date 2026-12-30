<?php if (empty($overviewStandalone)) require __DIR__.'/vz2_overview_controls.php'; ?>
<div class="overview-actions">
<?php if (!empty($overviewStandalone)): ?><button id="overview-generate" type="button">Vytvořit výpis</button><?php endif; ?>
<span id="overview-status" role="status" aria-live="polite"><?= !empty($overviewStandalone) ? 'Výpis zatím není vytvořený.' : '' ?></span>
<button id="overview-retry" type="button" hidden>Zkusit znovu</button>
</div>
<div id="overview-output" hidden>
<label class="overview-unique" hidden><input type="checkbox" id="overview-unique" checked> Jen unikátní detaily</label>
<div id="overview-meta" class="overview-meta"></div>
<p id="overview-no-results" class="overview-empty" hidden>Zaškrtněte zkoušky nebo skladby, které chcete zobrazit.</p>
<nav class="overview-jump" aria-label="Oddíly přehledu"><a href="#overview-rehearsals">Zkoušky</a><a href="#overview-songs">Skladby</a></nav>
<section id="overview-rehearsals" class="overview-section" aria-labelledby="overview-rehearsals-title"><h2 id="overview-rehearsals-title">Zkoušky</h2><div id="overview-rehearsal-list" class="overview-list"></div></section>
<section id="overview-songs" class="overview-section" aria-labelledby="overview-songs-title"><h2 id="overview-songs-title">Skladby</h2><div id="overview-song-list" class="overview-list"></div></section>
</div>
