<dialog id="car-mode" aria-label="Poslech v autě">
  <header class="car-header">
    <button id="car-close" aria-label="Zavřít Poslech" data-icon="x"></button>
    <strong>Poslech v autě</strong>
    <button id="car-recording" aria-label="Vybrat zkoušku" title="Vybrat zkoušku" data-icon="calendar"></button>
    <button id="car-share" aria-label="Sdílet" title="Sdílet" data-icon="share"></button>
  </header>
  <div class="car-screen">
    <section class="car-transport" aria-label="Přehrávání">
      <small id="car-recording-name"></small>
      <h2 id="car-title"><span id="car-name"></span></h2>
      <div id="car-caption"></div>
      <div class="car-bands">
        <div id="car-map" aria-hidden="true"></div>
        <div class="car-progress"><span></span></div>
        <input id="car-seek" type="range" min="0" max="0" step="0.001" aria-label="Pozice přehrávání">
      </div>
      <div id="car-ratings"></div>
      <div class="car-time"><output id="car-position"></output> / <output id="car-duration"></output></div>
      <div class="car-controls">
        <button id="car-back" aria-label="Zpět o 10 sekund" data-icon="rewind-backward-10"></button>
        <button id="car-play" aria-label="Přehrát" data-icon="player-play"></button>
        <button id="car-forward" aria-label="Vpřed o 10 sekund" data-icon="rewind-forward-10"></button>
      </div>
      <div class="car-votes">
        <button id="car-up" aria-label="Pozitivní hodnocení" data-icon="thumb-up"></button>
        <button id="car-down" aria-label="Negativní hodnocení" data-icon="thumb-down"></button>
      </div>
      <div id="car-status" role="status"></div>
      <button id="car-undo" hidden>Vrátit hodnocení</button>
    </section>
    <section id="car-chapters">
      <button id="car-expand" aria-controls="car-chapter-list"><span></span></button>
      <div id="car-chapter-list"></div>
    </section>
  </div>
  <div id="car-audio" hidden></div>
</dialog>
