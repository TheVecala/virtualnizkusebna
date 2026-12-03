(() => {
  'use strict';
  const songs = JSON.parse(document.getElementById('song-data').textContent);
  const byId = new Map(songs.map(song => [song.id, song]));
  const $ = id => document.getElementById(id);
  // New layouts only need a registry entry, a button, and scoped CSS.
  const layouts = ['compact', 'overview', 'large'];
  const distances = ['normal', 'wall'];
  const desktop = window.matchMedia('(min-width: 1101px)');
  let currentId = null;
  let request = null;
  let listScroll = 0;
  let lastOpened = null;
  let songView = 'map';
  let songLoad = null;
  const mapVisibility = { bars: true, details: true };

  function remember(key, value) {
    try { localStorage.setItem(`hrani.${key}`, value); } catch (_) { /* Private browsing can disable storage. */ }
  }
  function preference(key, allowed, fallback) {
    try { const value = localStorage.getItem(`hrani.${key}`); return allowed.includes(value) ? value : fallback; }
    catch (_) { return fallback; }
  }
  function setView(key, value) {
    document.body.dataset[key] = key === 'distance' && !desktop.matches ? 'normal' : value;
    document.querySelectorAll(`button[data-${key}]`).forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset[key] === value));
    });
    remember(key, value);
  }
  ['layout', 'distance'].forEach(key => {
    const allowed = key === 'layout' ? layouts : distances;
    setView(key, preference(key, allowed, key === 'layout' ? 'overview' : 'normal'));
    document.querySelectorAll(`button[data-${key}]`).forEach(button => {
      button.addEventListener('click', () => setView(key, button.dataset[key]));
    });
  });

  desktop.addEventListener('change', () => {
    setView('distance', preference('distance', distances, 'normal'));
  });

  const menuToggle = $('header-menu-toggle');
  const headerMenu = $('header-menu');
  const mobileMenu = window.matchMedia('(max-width: 960px)');
  const menuIsOpen = () => menuToggle.getAttribute('aria-expanded') === 'true';
  function setMenu(open, restoreFocus = false) {
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Zavřít menu' : 'Otevřít menu');
    if (restoreFocus) menuToggle.focus();
  }
  menuToggle.addEventListener('click', () => setMenu(!menuIsOpen()));
  headerMenu.addEventListener('click', event => {
    if (menuIsOpen() && event.target.closest('button, a')) setMenu(false, true);
  });
  document.addEventListener('click', event => {
    if (menuIsOpen() && !headerMenu.contains(event.target) && !menuToggle.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuIsOpen()) setMenu(false, true);
  });
  mobileMenu.addEventListener('change', () => setMenu(false));

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function renderList() {
    const visible = songs;
    $('song-list').replaceChildren();
    visible.forEach(song => {
      const link = element('a', `song-row${song.id === lastOpened ? ' last-opened' : ''}`);
      link.href = `#song=${encodeURIComponent(song.id)}`;
      link.dataset.song = song.id;
      const name = element('span', 'song-name');
      name.append(element('span', 'song-number', String(songs.indexOf(song) + 1).padStart(2, '0')), element('strong', '', song.title));
      const assets = [];
      if (song.tempos?.length) assets.push(`${song.tempos.join(' / ')} BPM`);
      if (song.meters?.length) assets.push(song.meters.join(' / '));
      if (song.description) assets.push(song.description);
      const recordingCount = element('span', 'song-recordings');
      recordingCount.setAttribute('aria-label', `Nahrávky: ${song.recordings}`);
      recordingCount.append(element('span', 'recordings-label', 'Audio: '), document.createTextNode(String(song.recordings)));
      link.append(name, element('span', 'song-assets', assets.join(' · ') || '—'), recordingCount);
      link.addEventListener('click', () => { listScroll = window.scrollY; });
      $('song-list').append(link);
    });
    $('song-count').textContent = String(songs.length);
    $('list-empty').hidden = visible.length > 0;
    $('list-empty').textContent = 'Zatím tu nejsou žádné skladby. Přidejte je ve správě zkušebny.';
  }
  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    $('main').focus();
  });

  function stopAudio() {
    document.querySelectorAll('audio').forEach(audio => { audio.pause(); audio.removeAttribute('src'); audio.load(); });
  }
  function limitRecordingToRange(audio, start, end) {
    const finish = () => Number.isFinite(audio.duration) ? Math.min(end, audio.duration) : end;
    const beginning = () => Math.min(start, finish());
    const seek = time => {
      const ranges = audio.seekable;
      for (let index = 0; index < ranges.length; index++) {
        if (time >= ranges.start(index) && time <= ranges.end(index)) {
          audio.currentTime = time;
          return;
        }
      }
    };
    audio.addEventListener('loadedmetadata', () => { audio.currentTime = beginning(); });
    audio.addEventListener('seeking', () => {
      if (audio.currentTime < beginning() - .01) seek(beginning());
      if (audio.currentTime > finish() + .01) seek(finish());
    });
    audio.addEventListener('timeupdate', () => {
      if (!audio.paused && audio.currentTime >= finish()) {
        audio.pause();
        seek(finish());
      }
    });
    audio.addEventListener('play', () => {
      if (audio.currentTime < beginning() - .01 || audio.currentTime >= finish()) seek(beginning());
    });
  }
  function renderRecordings(files) {
    const recordings = files.filter(file => file.audio);
    $('recordings').replaceChildren();
    $('recording-count').textContent = String(recordings.length);
    if (!recordings.length) $('recordings').append(element('p', 'empty-state', 'Zatím žádné nahrávky.'));
    recordings.forEach(file => {
      const row = element('div', 'recording');
      const hasRange = Number.isFinite(file.startMs) && file.endMs > file.startMs;
      const label = file.label || file.name;
      row.append(element('p', 'recording-name', label));
      const filenames = (file.fileNames ?? [file.name]).filter(name => name && name !== label);
      if (filenames.length) row.append(element('p', 'recording-context', filenames.join(', ')));
      if (file.rehearsalTitle !== undefined) {
        const format = window.Vz2TimestampModel.format;
        const range = hasRange ? format(file.startMs) + '–' + format(file.endMs) : '';
        const context = [file.rehearsalTitle, range].filter(Boolean);
        row.append(element('p', 'recording-context', context.join(' · ')));
      }
      if (file.summary) row.append(element('p', 'recording-summary', file.summary));
      if (file.openUrl || !file.url) {
        if (file.openUrl) {
          const link = element('a', 'file-link', 'Otevřít vícestopou nahrávku ve zkušebně');
          link.href = file.openUrl;
          row.append(link);
        } else {
          row.append(element('p', 'empty-state', file.state === 'deleted' ? 'Zvukový soubor byl odstraněn.' : 'Zvukový soubor není dostupný.'));
        }
        $('recordings').append(row);
        return;
      }
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.preload = 'none';
      audio.playsInline = true;
      audio.src = file.url;
      audio.setAttribute('aria-label', label);
      if (hasRange) limitRecordingToRange(audio, file.startMs / 1000, file.endMs / 1000);
      const play = element('button', 'recording-play', 'Přehrát');
      play.type = 'button';
      play.setAttribute('aria-label', `Přehrát ${label}`);
      const fallback = element('a', 'audio-fallback', 'Otevřít zvukový soubor');
      fallback.href = hasRange ? `${file.url}#t=${file.startMs / 1000},${file.endMs / 1000}` : file.url;
      fallback.target = '_blank';
      fallback.rel = 'noopener';
      fallback.hidden = true;
      play.addEventListener('click', async () => {
        if (!audio.paused) { audio.pause(); return; }
        try { await audio.play(); } catch (_) { fallback.hidden = false; }
      });
      audio.addEventListener('play', () => {
        document.querySelectorAll('audio').forEach(other => { if (other !== audio) other.pause(); });
        play.textContent = 'Pozastavit';
        play.setAttribute('aria-label', `Pozastavit ${label}`);
      });
      audio.addEventListener('pause', () => { play.textContent = 'Přehrát'; play.setAttribute('aria-label', `Přehrát ${label}`); });
      audio.addEventListener('error', () => { fallback.hidden = false; });
      row.append(play, audio, fallback);
      $('recordings').append(row);
    });
  }
  function renderDetail(song) {
    $('song-text').textContent = song.text;
    $('text-panel').hidden = !song.text.trim();
    $('no-score').hidden = !$('text-panel').hidden;
    $('song-notes').replaceChildren();
    if (!song.notes.available) {
      $('song-notes').append(element('p', 'empty-state', 'Poznámky se nepodařilo načíst.'));
    } else if (!song.notes.items.length) {
      $('song-notes').append(element('p', 'empty-state', 'Zatím žádné poznámky.'));
    }
    song.notes.items.forEach(note => {
      const item = element('article', 'note');
      item.append(element('p', '', note.text));
      $('song-notes').append(item);
    });
  }
  function renderDocuments(files) {
    const documents = files.filter(file => !file.audio);
    $('documents-panel').hidden = !documents.length;
    $('documents').replaceChildren();
    documents.forEach(file => {
      if (!file.url) {
        $('documents').append(element('p', 'empty-state', `${file.name} — soubor není dostupný.`));
        return;
      }
      const link = element('a', 'file-link', file.name);
      link.href = file.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.setAttribute('aria-label', `${file.name} – otevřít v nové kartě`);
      $('documents').append(link);
    });
  }
  function setNeighbours(id) {
    const index = songs.findIndex(song => song.id === id);
    $('song-position').textContent = index < 0 ? '' : `Skladba ${index + 1} / ${songs.length}`;
    [['previous-song', songs[index - 1]], ['next-song', index < 0 ? null : songs[index + 1]]].forEach(([buttonId, song]) => {
      const button = $(buttonId);
      button.disabled = !song;
      button.querySelector('span').textContent = song ? song.title : '';
      button.onclick = () => { if (song) window.location.hash = `song=${encodeURIComponent(song.id)}`; };
    });
  }
  function detailStatus(message, retry = false) {
    $('detail-status').textContent = message;
    $('detail-status').hidden = !message;
    $('retry').hidden = !retry;
  }

  function renderSongInfo(snapshot) {
    renderRecordings(snapshot.files);
    renderDocuments(snapshot.files);
    const entries = snapshot.entries.filter(entry => entry.kind !== 'lyrics_chords'
      && !['map', 'map_detail', 'song_details'].includes(entry.type));
    $('song-overview').replaceChildren();
    if (entries.length) $('song-overview').append(renderSongEntries(snapshot, entries));
  }

  function renderSongEntries(snapshot, entries) {
    return window.Vz2OverviewRender.renderCollection({ ...snapshot, entries }, 'song', {}, undefined, { showHeading: false });
  }

  function renderSongMap(snapshot) {
    const host = element('div', 'simple-map');
    const info = snapshot.entries.filter(entry => entry.type === 'song_details');
    if (info.length) host.append(renderSongEntries(snapshot, info));
    const map = snapshot.entries.find(entry => entry.type === 'map');
    if (!map) {
      host.append(element('p', 'empty-state', 'Skladba zatím nemá mapu.'));
      return host;
    }
    const details = new Map(snapshot.entries.filter(entry => entry.type === 'map_detail').map(entry => [entry.bar_number, entry]));
    const controls = element('div', 'simple-map-options');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Zobrazení mapy skladby');
    for (const [key, text] of [['bars', 'Zobrazit takty'], ['details', 'Zobrazit detaily taktů']]) {
      const label = element('label');
      const input = element('input');
      input.type = 'checkbox';
      input.checked = mapVisibility[key];
      input.addEventListener('change', () => {
        mapVisibility[key] = input.checked;
        host.querySelectorAll(`[data-map-part="${key}"]`).forEach(part => { part.hidden = !input.checked; });
      });
      label.append(input, document.createTextNode(text));
      controls.append(label);
    }
    host.append(controls);
    const model = window.Vz2SongMapModel;
    for (const section of map.sections) {
      const group = element('section', 'panel');
      group.append(element('h2', '', section.name));
      const grid = element('div', 'simple-bars');
      grid.dataset.mapPart = 'bars';
      grid.hidden = !mapVisibility.bars;
      const annotations = element('div', 'simple-bar-details');
      annotations.dataset.mapPart = 'details';
      annotations.hidden = !mapVisibility.details;
      section.bars.forEach((bar, index) => {
        const number = section.first_bar + index;
        const detail = details.get(number);
        const name = 'Takt ' + number + ' · ' + model.label(bar);
        const cell = element('div', detail ? 'simple-bar has-detail' : 'simple-bar');
        cell.dataset.base = bar.base || '';
        cell.setAttribute('aria-label', name);
        cell.setAttribute('role', 'img');
        cell.title = name;
        cell.append(element('span', 'simple-bar-number', String(number)), window.Vz2SongMapSvg.render(bar));
        grid.append(cell);
        if (detail) {
          const annotation = element('div', 'simple-bar-detail');
          annotation.append(element('h3', '', 'Takt ' + number), element('pre', 'score', detail.body));
          annotations.append(annotation);
        }
      });
      group.append(grid);
      if (annotations.childElementCount) group.append(annotations);
      host.append(group);
    }
    return host;
  }

  async function readSongView(id, signal, info = false) {
    const params = new URLSearchParams({ data: '1', song: id });
    if (info) params.set('content', 'info');
    const response = await fetch('simple.php?' + params, { signal, headers: { Accept: 'application/json' } });
    const detail = await response.json();
    if (!response.ok) throw new Error(detail.error || 'Podklady se nepodařilo načíst.');
    return detail;
  }

  async function updateSongView() {
    const load = songLoad;
    if (!load) return;
    const view = songView;
    $('song-content').hidden = true;
    $('song-info').hidden = true;
    $('song-extra').hidden = true;
    detailStatus('Načítání podkladů…');
    try {
      if (view === 'default') {
        load.default ??= readSongView(load.id, load.signal);
        const detail = await load.default;
        if (load !== songLoad || view !== songView) return;
        if (!load.rendered) { renderDetail(detail); load.rendered = true; }
        $('song-content').hidden = false;
      } else {
        load.info ??= readSongView(load.id, load.signal, true);
        const snapshot = await load.info;
        if (load !== songLoad || view !== songView) return;
        if (view === 'map') {
          $('song-extra').replaceChildren(renderSongMap(snapshot));
          $('song-extra').hidden = false;
        } else {
          if (!load.infoRendered) { renderSongInfo(snapshot); load.infoRendered = true; }
          $('song-info').hidden = false;
        }
      }
      detailStatus('');
    } catch (error) {
      if (load !== songLoad || view !== songView || error.name === 'AbortError') return;
      detailStatus(error instanceof TypeError || error instanceof SyntaxError
        ? 'Podklady se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.' : error.message, true);
    }
  }

  document.querySelectorAll('[data-song-view]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.dataset.songView === songView) return;
      songView = button.dataset.songView;
      document.querySelectorAll('[data-song-view]').forEach(control => control.setAttribute('aria-pressed', String(control === button)));
      $('recordings').querySelectorAll('audio').forEach(audio => audio.pause());
      updateSongView();
    });
  });

  async function openSong(id) {
    if (request) request.abort();
    request = new AbortController();
    songLoad = null;
    stopAudio();
    currentId = id;
    document.body.dataset.screen = 'detail';
    lastOpened = id;
    $('list-view').hidden = true;
    $('detail-view').hidden = false;
    $('song-content').hidden = true;
    $('song-info').hidden = true;
    $('song-extra').hidden = true;
    $('detail-status').hidden = false;
    $('detail-status').textContent = 'Načítání podkladů…';
    $('retry').hidden = true;
    const song = byId.get(id);
    $('song-title').textContent = song ? song.title : 'Skladba není dostupná';
    document.title = `${song ? song.title : 'Skladba'} · zkušebna live!`;
    setNeighbours(id);
    window.scrollTo(0, 0);
    $('song-title').focus({ preventScroll: true });
    if (!song) { $('detail-status').textContent = 'Tuto skladbu v seznamu nemáme. Vraťte se do seznamu skladeb.'; return; }
    songLoad = { id, signal: request.signal };
    await updateSongView();
  }
  function route() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const id = params.get('song');
    songLoad = null;
    setMenu(false);
    $('song-view-controls').hidden = !byId.has(id);
    if (id) {
      openSong(id);
      return;
    }
    if (request) request.abort();
    request = null;
    const wasDetail = currentId !== null;
    currentId = null;
    document.body.dataset.screen = 'list';
    stopAudio();
    $('detail-view').hidden = true;
    $('list-view').hidden = false;
    document.title = 'zkušebna live!';
    renderList();
    if (wasDetail) {
      const selected = Array.from(document.querySelectorAll('.song-row')).find(row => row.dataset.song === lastOpened);
      if (selected) selected.focus({ preventScroll: true });
      window.scrollTo(0, listScroll);
    }
  }
  $('retry').addEventListener('click', () => { if (currentId) openSong(currentId); });
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', () => document.querySelectorAll('audio').forEach(audio => audio.pause()));
  if (document.fullscreenEnabled) {
    $('fullscreen').hidden = false;
    $('fullscreen').addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch (_) { $('fullscreen').textContent = 'Celá obrazovka není dostupná'; }
    });
    document.addEventListener('fullscreenchange', () => { $('fullscreen').textContent = document.fullscreenElement ? 'Ukončit celou obrazovku' : 'Celá obrazovka'; });
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  route();
})();
