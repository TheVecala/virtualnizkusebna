<div id="segments-controls-slot"><div id="segments-controls" class="segments-page" role="group" aria-label="Ovládání úseků">
<div id="segments-tabs" class="sidebar-tabs" role="tablist" aria-label="Úseky nahrávek" hidden>
<button id="segments-tab-recordings" type="button" role="tab" aria-controls="segments-recordings-pane" aria-selected="true">Výběr nahrávek</button>
<button id="segments-tab-settings" type="button" role="tab" aria-controls="segments-settings-pane" aria-selected="false" tabindex="-1">Nastavení</button>
</div>
<div id="segments-toolbar" class="segments-toolbar">
<div class="segments-switches"><label><input id="segments-wave" type="checkbox"> Wave</label><label><input id="segments-compact" type="checkbox" checked>Kompaktní</label></div>
<label>Zobrazení<select id="segments-view"><option value="single">Jedna nahrávka</option><option value="stack" selected>Nahrávky nad sebou</option></select></label>
<label>Barvy<select id="segments-color"><option value="type">Podle typu úseku</option><option value="song" selected>Podle skladby</option><option value="recording">Podle nahrávky</option><option value="mono">Jednobarevně</option></select></label>
<label>Časová osa<select id="segments-scale"><option value="shared">Stejné měřítko času</option><option value="fit" selected>Každá na celou šířku</option></select></label>
</div>
<div id="segments-recordings-pane"><div id="segments-picker-count-slot"></div>
<details class="segments-sources" id="segments-sources" open><summary>Nahrávky <span id="segments-count"></span></summary>
<div id="segments-source-tools" class="segments-source-tools">
<label>Hledat<input id="segments-search" type="search" placeholder="Název nahrávky nebo zkoušky"></label>
<div class="segments-collection-field"><span id="segments-collection-label">Skladby a zkoušky</span><button id="segments-collection" class="vz2-select-button" type="button" aria-haspopup="dialog" aria-controls="segments-collection-dialog" aria-labelledby="segments-collection-label segments-collection-value"><span id="segments-collection-value">Všechny</span></button></div>
<button id="segments-select-all" type="button" hidden>Vybrat zobrazené</button><button id="segments-select-none" type="button" hidden>Zrušit výběr</button>
</div><div id="segments-recordings" class="segments-recordings"></div></details>
</div>
<div id="segments-display-options" class="segments-display-options" role="group" aria-label="Viditelné druhy značek"><label><input id="segments-takes" type="checkbox" checked>Úseky / skladby</label><label><input id="segments-passages" type="checkbox" checked>Pasáže</label><label><input id="segments-notes" type="checkbox" checked>Poznámky a hranice</label><label><input id="segments-labels" type="checkbox" checked>Popisky</label></div>
<div id="segments-settings-pane" hidden></div>
</div></div>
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
<div id="segments-panel"></div>
<div id="segments-legend" class="segments-legend" aria-label="Legenda barev"></div>
<p class="segments-help">Kliknutím nastavíte čas v nahrávce a vyberete úsek, dvojklikem přehrajete celý úsek. Délky pásů odpovídají času. Bod značí poznámku nebo neúplný úsek.</p>
<section class="segments-selection" id="segments-selection" aria-label="Vybraný úsek" hidden>
<div class="segments-selection-heading"><div><p class="segments-kicker">VYBRANÝ ÚSEK</p><h2 id="segments-selected-title"></h2><p id="segments-selected-info"></p></div><span id="segments-selected-time"></span></div>
<p id="segments-selected-body"></p>
<div class="segments-player-actions"><button id="segments-edit" type="button">Upravit úsek</button><button id="segments-finish" type="button">Doplnit konec</button><button id="segments-delete" type="button">Smazat úsek</button><button id="segments-new-take" type="button">Nový úsek</button><button id="segments-new-note" type="button">Nová poznámka</button><button id="segments-new-passage" type="button">Nová pasáž</button><button id="segments-play" type="button">▶ Přehrát úsek</button><label><input id="segments-loop" type="checkbox">Opakovat úsek</label><a id="segments-open">Otevřít v editoru</a></div>
<div id="segments-transport" hidden><output id="segments-position">00:00</output><label>Posun přehrávání <input id="segments-seek" type="range" min="0" max="0" step="0.1" value="0" disabled></label><button id="segments-mute" type="button" aria-pressed="false">Ztlumit</button><label>Hlasitost <input id="segments-volume" type="range" min="0" max="1" step="0.05" value="1"></label></div><audio id="segments-audio" preload="none" hidden></audio><p id="segments-audio-status" role="status"></p>
</section>
<noscript>Pro zobrazení úseků je potřeba JavaScript.</noscript>
