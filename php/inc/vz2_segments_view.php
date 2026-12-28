<div class="segments-content">
<?php if (empty($segmentsStandalone)) require __DIR__.'/vz2_segments_controls.php'; ?>

<dialog id="segments-collection-dialog" class="segments-page" aria-labelledby="segments-collection-title">
<div class="segments-collection-dialog-header"><h2 id="segments-collection-title">Skladby a zkoušky</h2><button id="segments-collection-close" type="button" aria-label="Zavřít filtr nahrávek" title="Zavřít">×</button></div>
<div class="segments-collection-presets" role="group" aria-label="Výběr skupiny">
<button type="button" data-collection-filter-kind="all" aria-pressed="true">Všechny</button>
<button type="button" data-collection-filter-kind="song" aria-pressed="false">Všechny skladby</button>
<button type="button" data-collection-filter-kind="rehearsal" aria-pressed="false">Všechny zkoušky</button>
</div>
<div class="segments-collection-lists">
<fieldset><legend>Skladby</legend><div id="segments-song-choices"></div></fieldset>
<fieldset><legend>Zkoušky</legend><div id="segments-rehearsal-choices"></div></fieldset>
</div>
</dialog>


<p id="segments-status" class="segments-status" role="status" aria-live="polite">Načítám nahrávky…</p>
<div id="segments-empty" class="segments-presets"></div>
<div id="segments-panel"></div>
<div id="segments-legend" class="segments-legend" aria-label="Legenda barev"></div>
<p class="segments-help">Kliknutím nastavíte čas v nahrávce a vyberete úsek, dvojklikem přehrajete celý úsek. Délky pásů odpovídají času. Bod značí poznámku nebo neúplný úsek.</p>
</div>
<section class="segments-selection" id="segments-selection" aria-label="Vybraný úsek" hidden>
<div class="segments-selection-heading">
<strong id="segments-mode"></strong>
<h2 id="segments-selected-title"></h2>
<p id="segments-selected-info"></p>
<span id="segments-selected-time"></span>
</div>
<p id="segments-selected-body"></p>
<div class="segments-player-actions" role="group" aria-label="Přehrávání">
<button id="segments-play" type="button">▶ Přehrát úsek</button>
<button id="segments-restart" type="button" hidden>Od začátku úseku</button>
<label><input id="segments-loop" type="checkbox">Opakovat úsek</label>
<div id="segments-transport" hidden>
<output id="segments-position">00:00</output>
<input id="segments-seek" aria-label="Posun přehrávání" type="range" min="0" max="0" step="0.1" value="0" disabled>
</div>
</div>
<div class="segments-player-actions segments-edit-actions" role="group" aria-label="Úpravy úseků">
<button id="segments-new-take" type="button">Nový úsek</button>
<button id="segments-new-passage" type="button">Nová pasáž</button>
<button id="segments-new-note" type="button">Nová poznámka</button>
<button id="segments-edit" type="button">Upravit úsek</button>
<button id="segments-finish" type="button">Doplnit konec</button>
<button id="segments-delete" type="button">Smazat úsek</button>
<a id="segments-open">Otevřít v editoru</a>
</div>
<audio id="segments-audio" preload="none" hidden></audio>
<p id="segments-audio-status" role="status"></p>
</section>
<noscript>Pro zobrazení úseků je potřeba JavaScript.</noscript>
