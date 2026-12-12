<dialog id="history-list" aria-labelledby="history-list-title"><div class="dialog-header"><h2 id="history-list-title"></h2><button type="button" class="modal-close" data-history-close aria-label="Zavřít seznam">×</button></div><?php if ($matrixStandalone): ?>
<div id="history-player" class="matrix-player" aria-label="Přehrávač zahrání" hidden>
    <div class="matrix-transport">
        <button id="history-play" type="button" aria-label="Přehrát">▶︎</button>
        <strong id="history-now"></strong>
    </div>
    <div class="matrix-position">
        <output id="history-time">0:00</output>
        <input id="history-seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Pozice v zahrání">
        <output id="history-duration">0:00</output>
    </div>
    <p id="history-player-status" role="status" hidden></p>
    <div id="history-audio" hidden></div>
</div>
<div id="history-plays"></div>
<p id="history-download-status" role="status"></p>
<p id="history-cell-empty" class="history-list-empty" hidden>V této buňce nejsou žádná zahrání odpovídající filtrům.</p>
<h3 id="history-multitracks-heading" hidden>Vícestopé nahrávky</h3>
<?php endif; ?><ul class="history-attempts"></ul><div class="history-list-footer"><button id="history-list-add" type="button">Zařadit existující úsek nebo výstřižek</button></div></dialog>
<dialog id="history-unassigned" aria-labelledby="history-unassigned-title"><div class="dialog-header"><h2 id="history-unassigned-title">Nezařazené úseky a výstřižky</h2><button type="button" class="modal-close" data-history-close aria-label="Zavřít nezařazené položky">×</button></div><div id="history-unassigned-content"></div></dialog>
<dialog id="history-add" aria-labelledby="history-add-title"><div class="dialog-header"><h2 id="history-add-title">Přidat úsek</h2><button type="button" data-history-back>Zpět</button><button type="button" class="modal-close" data-history-close aria-label="Zavřít přidávání úseků">×</button></div><p class="history-context"></p><div class="history-candidates"></div><p class="error" role="alert"></p><p class="history-add-status" role="status" aria-live="polite"></p><div class="toolbar"><button type="button" data-history-back>Hotovo</button></div></dialog>
<dialog id="history-detail" aria-labelledby="history-detail-title"><div class="dialog-header"><div class="history-detail-heading"><p class="history-detail-context"></p><h2 id="history-detail-title"></h2></div><button type="button" class="modal-close" data-history-close aria-label="Zavřít detail a vrátit se k seznamu" title="Zpět k seznamu">×</button></div><div class="history-detail-body"></div></dialog>
