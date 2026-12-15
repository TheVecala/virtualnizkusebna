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

<div id="segments-open-recordings" aria-label="Otevřené nahrávky" hidden></div>

<p id="segments-status" class="segments-status" role="status" aria-live="polite">Načítám nahrávky…</p>
<div id="segments-empty" class="segments-presets"></div>
<div id="segments-panel"></div>
<div id="segments-legend" class="segments-legend" aria-label="Legenda barev"></div>
<p class="segments-help">Kliknutím nastavíte čas v nahrávce a vyberete úsek, dvojklikem přehrajete celý úsek. Délky pásů odpovídají času. Bod značí poznámku nebo neúplný úsek.</p>
<section class="segments-selection" id="segments-selection" aria-label="Vybraný úsek" hidden>
<strong id="segments-mode"></strong><div class="segments-selection-heading"><div><p class="segments-kicker">VYBRANÝ ÚSEK</p><h2 id="segments-selected-title"></h2><p id="segments-selected-info"></p></div><span id="segments-selected-time"></span></div>
<p id="segments-selected-body"></p>
<div class="segments-player-actions"><button id="segments-edit" type="button">Upravit úsek</button><button id="segments-finish" type="button">Doplnit konec</button><button id="segments-delete" type="button">Smazat úsek</button><button id="segments-new-take" type="button">Nový úsek</button><button id="segments-new-note" type="button">Nová poznámka</button><button id="segments-new-passage" type="button">Nová pasáž</button><button id="segments-play" type="button">▶ Přehrát úsek</button><button id="segments-restart" type="button" hidden>Od začátku úseku</button><label><input id="segments-loop" type="checkbox">Opakovat úsek</label><a id="segments-open">Otevřít v editoru</a></div>
<div id="segments-transport" hidden><output id="segments-position">00:00</output><label>Posun přehrávání <input id="segments-seek" type="range" min="0" max="0" step="0.1" value="0" disabled></label><button id="segments-mute" type="button" aria-pressed="false">Ztlumit</button><label>Hlasitost <input id="segments-volume" type="range" min="0" max="1" step="0.05" value="1"></label></div><audio id="segments-audio" preload="none" hidden></audio><p id="segments-audio-status" role="status"></p>
</section>
<noscript>Pro zobrazení úseků je potřeba JavaScript.</noscript>
