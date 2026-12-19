<?php $matrixStandalone = $matrixStandalone ?? false; $historyHeading = $matrixStandalone ? 'h1' : 'h2'; ?>
<section id="history-workspace" data-workspace="history"<?=$matrixStandalone ? '' : ' hidden'?> aria-label="Matice zkoušek" aria-labelledby="history-title"><header class="history-header panel-header workspace-header"><div class="history-heading"><span class="history-emblem" aria-hidden="true"><i class="punk punk-matice" aria-hidden="true"></i></span><div><<?=$historyHeading?> id="history-title">Matice zkoušek</<?=$historyHeading?>><p>Skladby napříč jednotlivými zkouškami</p></div></div><div id="history-controls-slot"><div id="history-controls" class="history-toolbar workspace-controls"><?php if ($matrixStandalone): ?><button id="history-reload" type="button">Obnovit</button><a class="matrix-help-link" href="help.php#matice">Nápověda</a><?php else: ?><button id="matrix-help" class="card-help-trigger card-help-context" type="button" data-card-help="matrix" aria-haspopup="dialog"><i class="ti ti-help-circle" aria-hidden="true"></i></button><?php endif; ?>
<button id="history-orientation" type="button" aria-pressed="false" title="Prohodit osy"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-direction"/></svg><span class="desktop-label">Prohodit osy</span></button>
<label class="history-check" title="Jen s dostupným audiem"><input id="history-audio-filter" type="checkbox"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-audio"/></svg><span class="desktop-label">S dostupným audiem</span></label>
<button id="history-unassigned-open" type="button" aria-haspopup="dialog" aria-controls="history-unassigned" title="Nezařazené úseky a výstřižky"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-lyrics"/></svg><span class="desktop-label">Nezařazené</span></button>
<details id="history-filter">
<summary title="Filtr skladeb a zkoušek"><svg class="section-icon" aria-hidden="true"><use href="#section-icon-filter"/></svg><span id="history-filter-label">Všechny skladby a zkoušky</span><span aria-hidden="true">⌄</span></summary>
<div class="history-filter-menu">
<div class="history-filter-actions"><button id="history-song-filter-close" type="button">Zavřít</button></div>
<section aria-labelledby="history-song-filter-title">
<div class="history-filter-heading"><h3 id="history-song-filter-title">Skladby</h3><button id="history-song-filter-all" type="button" aria-label="Všechny skladby">Vše</button></div>
<div id="history-song-filter" class="history-filter-list" role="group" aria-labelledby="history-song-filter-title"></div>
</section>
<section aria-labelledby="history-rehearsal-filter-title">
<div class="history-filter-heading"><h3 id="history-rehearsal-filter-title">Zkoušky</h3><button id="history-rehearsal-filter-all" type="button" aria-label="Všechny zkoušky">Vše</button></div>
<div id="history-rehearsal-filter" class="history-filter-list" role="group" aria-labelledby="history-rehearsal-filter-title"></div>
</section>
</div></details>
</div></div></header><p id="history-status" role="status" aria-live="polite"></p><div id="history-matrix" tabindex="0" aria-label="Matice historie zkoušení"></div></section>
