<div id="segments-controls-slot"><div id="segments-controls" class="segments-page" role="group" aria-label="Ovládání úseků">
<div id="segments-tabs" class="sidebar-tabs" role="tablist" aria-label="Úseky nahrávek" hidden>
<button id="segments-tab-recordings" type="button" role="tab" aria-controls="segments-recordings-pane" aria-selected="true">Výběr nahrávek</button>
<button id="segments-tab-settings" type="button" role="tab" aria-controls="segments-settings-pane" aria-selected="false" tabindex="-1">Nastavení</button>
</div>
<div id="segments-toolbar" class="segments-toolbar">
<div class="segments-switches"><label><input id="segments-wave" type="checkbox"> Wave</label><label><input id="segments-compact" type="checkbox" checked>Kompaktní</label></div>
<label>Zobrazení<select id="segments-view"><option value="single">Jedna nahrávka</option><option value="stack" selected>Nahrávky nad sebou</option></select></label>
<label>Barvy<select id="segments-color"><option value="type">Podle typu úseku</option><option value="song" selected>Podle skladby</option><option value="recording">Podle nahrávky</option><option value="mono">Jednobarevně</option></select></label>
<label>Časová osa<select id="segments-scale"><option value="shared">Stejné měřítko času</option><option value="fit">Relativně · každá na celou šířku</option></select></label>
</div>
<button type="button" id="segments-toggle-picker" aria-expanded="true" aria-controls="segments-recordings-pane">Výběr nahrávek</button>
<div id="segments-recordings-pane">
<div class="segments-presets"></div>
<button type="button" id="segments-clear">Vyprázdnit osy</button>
<div id="segments-plays"></div>
<details id="segments-multitracks"><summary>Vícestopé nahrávky</summary><div id="segments-multitrack-choices"></div></details>

<div id="segments-picker-count-slot"></div>
<details class="segments-sources" id="segments-sources"><summary>Všechny soubory a hromadný výběr <span id="segments-count"></span></summary>
<div id="segments-source-tools" class="segments-source-tools">
<details class="search-disclosure">
<summary aria-label="Hledat nahrávky" title="Hledat nahrávky"><span class="search-icon" aria-hidden="true"></span></summary>
<input id="segments-search" type="search" aria-label="Hledat nahrávky" placeholder="Název nahrávky nebo zkoušky">
</details>
<div class="segments-collection-field"><span id="segments-collection-label">Skladby a zkoušky</span><button id="segments-collection" class="vz2-select-button" type="button" aria-haspopup="dialog" aria-controls="segments-collection-dialog" aria-labelledby="segments-collection-label segments-collection-value"><span id="segments-collection-value">Všechny</span></button></div>
<button id="segments-select-all" type="button" hidden>Vybrat zobrazené</button><button id="segments-select-none" type="button" hidden>Zrušit výběr</button>
</div><div id="segments-recordings" class="segments-recordings"></div></details>

</div>
<div id="segments-display-options" class="segments-display-options" role="group" aria-label="Viditelné druhy značek"><label><input id="segments-takes" type="checkbox" checked>Úseky / skladby</label><label><input id="segments-passages" type="checkbox" checked>Pasáže</label><label><input id="segments-notes" type="checkbox" checked>Poznámky a hranice</label><label><input id="segments-labels" type="checkbox" checked>Popisky</label></div>
<div id="segments-settings-pane" hidden></div>
</div></div>
