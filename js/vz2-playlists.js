(function () {
    'use strict';
    const $ = id => document.getElementById('pl-' + id), store = window.Vz2PlaylistStore;
    const clock = seconds => { const n = Math.max(0, Math.floor(seconds || 0)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
    const countLabel = n => `${n} ${n === 1 ? 'nahrávka' : n >= 2 && n <= 4 ? 'nahrávky' : 'nahrávek'}`;
    const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    const button = (text, fn, label) => { const b = node('button', text); b.type = 'button'; b.onclick = fn; if (label) b.setAttribute('aria-label', label); return b; };
    let selected = null, canEdit = false, draft = null, sources = [], saving = false, dirty = false;
    let loadSerial = 0, editorSerial = 0, pickerSerial = 0, queueVersion = '', queueRows = [];
    const player = new window.Vz2PlaylistQueue({ host: $('audio-host'), resolve: store.resolve,
        source: (...args) => window.Vz2Downloads.source(...args), onChange: renderPlayer });
    function message(value) { $('status').textContent = value; }
    const itemKey = item => item.item_kind === 'play' ? 'play:' + item.play_id : 'recording:' + item.recording_id;
    function sourceLabel(item) {
        let type = { segment: 'Úsek', clip: 'Výstřižek', file: 'Samostatný soubor' }[item.playback_kind] || 'Samostatný soubor';
        if (item.playback_kind === 'segment' && item.end_ms != null) type += ' ' + clock(item.start_ms / 1000) + '–' + clock(item.end_ms / 1000);
        const status = !item.available ? item.status === 'deleted' ? 'Smazáno' : 'Nedostupné' : '';
        return [item.file_name, type, item.source, status].filter(Boolean).join(' · ');
    }
    function rowCopy(item) {
        const copy = node('div', undefined, 'pl-row-copy');
        const title = node('strong', undefined, 'pl-file-line');
        title.append(node('span', item.file_name || item.title, 'pl-file-name'));
        if (item.song_title) title.append(node('span', item.song_title, 'pl-kind-badge'));
        if (item.available) window.Vz2Downloads.markLocal(title, [item.file]);
        copy.classList.toggle('is-unavailable', !item.available);
        copy.append(title, node('small', [item.title, {segment:'Úsek',clip:'Výstřižek',file:'Samostatný soubor'}[item.playback_kind], item.source, !item.available ? item.status === 'deleted' ? 'Smazáno' : 'Nedostupné' : ''].filter(Boolean).join(' · '))); return copy;
    }
    function renderSelected() {
        $('title').textContent = selected?.title || 'Co si dnes pustíme?';
        $('description').textContent = selected?.description || (selected ? 'Společný playlist kapely.' : 'Vyber společný playlist nebo sestav nový z nahrávek ve zkušebně.');
        const items = selected?.items || [], known = items.every(i => i.duration_ms !== null);
        $('meta').textContent = selected ? `${countLabel(items.length)} · ${known ? '' : 'nejméně '}${clock(items.reduce((sum, i) => sum + (i.duration_ms || 0), 0) / 1000)} · ${selected.author}` : '';
        $('new').hidden = !canEdit;

    }
    function colorTransport(state) {
        const first = state.items.findIndex(item => item.available);
        const row = queueRows[state.index < 0 ? first : state.index];
        const fromRow = row?.dataset.audioSource;
        window.Vz2Downloads.playSource($('play'), state.source || fromRow);
    }
    function renderPlayer(state) {
        const count = state.items.length;
        $('queue-count').textContent = count;
        $('position').textContent = state.index >= 0 ? `${state.index + 1} Z ${count}` : 'PŘEHRÁVAČ';
        $('now-title').textContent = state.item?.title || 'Žádná vybraná nahrávka';
        $('now-title').classList.toggle('is-unavailable', !!state.item && !state.item.available);
        $('now-source').textContent = state.item ? sourceLabel(state.item) : 'Vyber playlist nahoře';
        $('player-status').textContent = state.message;
        $('play').disabled = !count;
        const active = state.playing || state.wantsPlay;
        $('play').textContent = active ? 'Ⅱ' : '▶︎';
        $('play').setAttribute('aria-label', active ? 'Pozastavit' : 'Přehrát');
        $('prev').disabled = state.index <= 0;
        $('next').disabled = state.index + 1 >= count;
        $('seek').disabled = !['ready','ended'].includes(state.phase) || !state.duration;
        $('back').disabled = $('forward').disabled = $('seek').disabled;
        $('seek').max = state.duration;
        if (document.activeElement !== $('seek')) $('seek').value = state.position;
        $('time').textContent = clock(state.position); $('duration').textContent = clock(state.duration);
        const key = JSON.stringify(state.items.map(i => [i.id, i.title, i.source, i.available, i.duration_ms, i.file?.sha256, i.status, i.file_name, i.playback_kind, i.song_title]));
        if (key !== queueVersion) {
            queueVersion = key; queueRows = []; $('queue').replaceChildren();
            state.items.forEach((item, index) => {
                const li = node('li'), b = button('', () => { void player.select(index, true); }); b.className = 'pl-queue-row';
                b.append(node('span', String(index + 1)), rowCopy(item), node('span', item.duration_ms === null ? '—' : clock(item.duration_ms / 1000)));
                b.disabled = !item.available; li.append(b); $('queue').append(li); queueRows.push(b);
                window.Vz2Downloads.watchFiles([item.file], b, source => {
                    b.dataset.audioSource = source;
                    colorTransport(player.state());
                });
            });
        }
        colorTransport(state);
        queueRows.forEach((b, i) => b.setAttribute('aria-current', String(i === state.index)));
        $('queue-empty').hidden = !!count;
        $('queue-empty').textContent = selected ? 'Playlist zatím nemá žádné nahrávky.' : 'Nejprve vyber playlist.';
    }
    function setRoute(id, replace = false) {
        const url = new URL(location.href); url.search = id ? new URLSearchParams({ playlist_id: id }).toString() : '';
        history[replace ? 'replaceState' : 'pushState']({}, '', url);
    }
    async function openPlaylist(id, route = true) {
        const serial = ++loadSerial;
        message('Načítám playlist…');
        try {
            const result = await store.get(id);
            if (serial !== loadSerial) return;
            selected = result.playlist; canEdit = result.can_edit;
            if (route) setRoute(selected.id);
            $('snapshot').hidden = true; renderSelected();
            player.replace(selected.items);
            if (selected.items.length) void player.select(0);
            message(selected.items.length ? 'Připraveno k poslechu.' : 'Playlist je prázdný. Přidej do něj nahrávky.');
            if ($('picker').open) $('picker').close();
        } catch (error) { if (serial === loadSerial) message(error.message); }
    }
    function renderList(result) {
        canEdit = result.can_edit; renderSelected(); $('playlists').replaceChildren();
        $('picker-status').textContent = result.playlists.length ? '' : 'Zatím tu nejsou žádné playlisty.';
        for (const p of result.playlists) {
            const row = node('div', undefined, 'pl-playlist-entry');
            const choose = button('', () => void openPlaylist(p.id)); choose.className = 'pl-playlist-choice';
            choose.append(node('strong', p.title), node('small', `${countLabel(p.item_count)} · ${p.author}`)); row.append(choose);
            if (canEdit) row.append(button('✎', () => void edit(false, p.id), 'Upravit playlist: ' + p.title));
            const share = button('', () => void sharePlaylist(p), 'Sdílet playlist: ' + p.title);
            share.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4m-6 8 6 4"/></svg>';
            row.append(share);
            $('playlists').append(row);
        }
    }
    async function refreshList() {
        const serial = ++pickerSerial;
        try { const result = await store.list(); if (serial === pickerSerial) renderList(result); }
        catch (error) { if (serial === pickerSerial) $('picker-status').textContent = error.message; }
    }
    async function showPicker() {
        if (mobileMenu.matches) { $('picker').showModal(); $('menu-open').setAttribute('aria-expanded', 'true'); }
        else $('sidebar').querySelector('button')?.focus();
        await refreshList();
    }
    function renderDraft(focusIndex, action) {
        $('draft').replaceChildren(); $('draft-count').textContent = `(${draft.items.length})`;
        if (!draft.items.length) $('draft').append(node('li', 'Zatím prázdný playlist. Vyber nahrávky k přidání.', 'pl-muted'));
        draft.items.forEach((item, index) => {
            const row = node('li', undefined, 'pl-edit-row');
            const controls = node('div', undefined, 'pl-row-actions');
            const move = delta => { [draft.items[index],draft.items[index+delta]] = [draft.items[index+delta],draft.items[index]]; dirty = true; renderDraft(index + delta, delta < 0 ? 0 : 1); };
            const up = button('↑', () => move(-1), 'Posunout výše: ' + item.title), down = button('↓', () => move(1), 'Posunout níže: ' + item.title);
            up.disabled = index === 0 || saving; down.disabled = index === draft.items.length - 1 || saving;
            const remove = button('×', () => { draft.items.splice(index,1); dirty = true; renderDraft(Math.min(index,draft.items.length-1),2); renderSources(); }, 'Odebrat: ' + item.title); remove.disabled = saving;
            controls.append(up,down,remove); row.append(rowCopy(item),controls); $('draft').append(row);
        });
        if (focusIndex >= 0) {
            const buttons = $('draft').children[focusIndex]?.querySelectorAll('button');
            const target = buttons?.[action]?.disabled ? [...buttons].find(b => !b.disabled) : buttons?.[action]; target?.focus();
        }
    }
    const normalize = s => s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const openGroups = new Set();
    function renderSources() {
        $('sources').replaceChildren();
        const filter = normalize($('search').value);
        const visible = sources.filter(r => normalize(r.title + ' ' + r.source + ' ' + (r.file_name || '')).includes(filter));
        const groups = new Map();
        for (const item of visible) {
            const key = item.group_id || item.source;
            if (!groups.has(key)) {
                const group = node('details', undefined, 'pl-source-group');
                group.open = !!filter || openGroups.has(key);
                const kind = item.group_kind === 'song' ? 'Skladba' : item.group_kind === 'rehearsal' ? 'Zkouška' : 'Skupina';
                group.append(node('summary', kind + ' · ' + item.source));
                group.addEventListener('toggle', () => { if (!filter && group.isConnected) { if (group.open) openGroups.add(key); else openGroups.delete(key); } });
                groups.set(key, group); $('sources').append(group);
            }
            const row = node('div', undefined, 'pl-edit-row');
            const included = draft.items.some(i => itemKey(i) === itemKey(item));
            const add = button(included ? 'Přidáno' : '+ Přidat', () => {
                if (draft.items.length >= 500) { $('editor-status').textContent = 'Playlist může mít nejvýše 500 položek.'; return; }
                draft.items.push({ ...item }); dirty = true; renderDraft(); renderSources();
            }, (included ? 'Přidáno: ' : 'Přidat: ') + item.title);
            add.disabled = included || saving; row.append(rowCopy(item),add); groups.get(item.group_id || item.source).append(row);
        }
        if (!visible.length) $('sources').append(node('p', 'Žádné dostupné nahrávky nebo zahrání pro tento výběr.', 'pl-muted'));
    }
    async function edit(create = false, id = selected?.id) {
        if (!canEdit) return;
        const serial = ++editorSerial;
        let target;
        try { target = create ? null : (await store.get(id)).playlist; }
        catch (error) { $('picker-status').textContent = error.message; return; }
        if (serial !== editorSerial) return;
        if ($('picker').open) $('picker').close();
        draft = create ? { title:'', description:'', items:[] } : structuredClone(target);
        if (!draft) return;
        dirty = false; sources = []; openGroups.clear();
        $('search').hidden = true; $('search-toggle').setAttribute('aria-expanded', 'false');
        $('editor-title').textContent = create ? 'Nový playlist' : 'Změnit playlist';
        $('name').value = draft.title; $('desc').value = draft.description; $('search').value = '';
        $('delete').hidden = !draft.id; $('editor-status').textContent = 'Načítám dostupné nahrávky…';
        renderDraft(); renderSources(); $('editor').showModal(); $('name').focus();
        try {
            const result = await store.sources();
            if (serial !== editorSerial || !$('editor').open) return;
            sources = result.recordings; $('editor-status').textContent = ''; renderSources();
        } catch (error) { if (serial === editorSerial) $('editor-status').textContent = error.message; }
    }
    function closeEditor() {
        if (saving || (dirty && !confirm('Zahodit neuložené změny playlistu?'))) return;
        ++editorSerial; $('editor').close(); draft = null;
    }
    function busy(value) {
        saving = value;
        $('editor').querySelectorAll('input,textarea,button').forEach(e => { e.disabled = value; });
        renderDraft(); renderSources();
    }
    $('form').addEventListener('submit', async event => {
        event.preventDefault(); if (saving || !draft) return;
        busy(true); $('editor-status').textContent = 'Ukládám playlist…';
        try {
            const payload = { id:draft.id, revision:draft.revision, title:$('name').value, description:$('desc').value,
                items:draft.items.map(item => item.id ? { id:item.id } : item.item_kind === 'play' ? { play_id:item.play_id } : { recording_id:item.recording_id }) };
            const result = await store.save(payload);
            const same = selected?.id === result.playlist.id;
            const showSaved = same || !draft.id || !selected;
            if (showSaved) selected = result.playlist; canEdit = result.can_edit; dirty = false;
            $('editor').close(); ++editorSerial;
            renderSelected(); if (showSaved) setRoute(selected.id, same);
            if (showSaved && (!same || player.state().index < 0)) {
                player.replace(selected.items); if (selected.items.length) void player.select(0); $('snapshot').hidden = true;
            } else if (same) $('snapshot').hidden = false;
            void refreshList();
            message('Playlist je uložený a dostupný celé kapele.');
        } catch (error) {
            $('editor-status').textContent = error.status === 409 ? error.message + ' Tvoje změny zůstávají v editoru. Zavři jej a znovu vyber playlist pro načtení aktuální verze.' : error.message;
        } finally { busy(false); }
    });
    $('delete').onclick = async () => {
        if (saving || !draft?.id || !confirm('Odstranit tento společný playlist? Nahrávky zůstanou ve zkušebně.')) return;
        busy(true);
        try {
            await store.remove(draft.id,draft.revision); dirty = false; $('editor').close(); ++editorSerial;
            if (selected?.id === draft.id) { selected = null; player.replace([]); setRoute(null); $('snapshot').hidden = true; }
            renderSelected(); void refreshList();
            message('Playlist byl odstraněn.');
        } catch (error) { $('editor-status').textContent = error.message; }
        finally { busy(false); }
    };
    $('editor').addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });
    document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.dataset.close === 'pl-editor' ? closeEditor() : document.getElementById(b.dataset.close).close());
    $('name').oninput = $('desc').oninput = () => { dirty = true; };
    $('search').oninput = renderSources;
    $('search-toggle').onclick = () => { const show = $('search').hidden; $('search').hidden = !show; $('search-toggle').setAttribute('aria-expanded', String(show)); if (show) $('search').focus(); else { $('search').value = ''; renderSources(); } };
    $('new').onclick = () => void edit(true);
    $('queue-toggle').onclick = () => { const open = $('queue-panel').hidden; $('queue-panel').hidden = !open; $('queue-toggle').setAttribute('aria-expanded',String(open)); $('queue-arrow').textContent = open ? '⌄' : '›'; };
    $('play').onclick = () => player.toggle(); $('prev').onclick = () => void player.previous(); $('next').onclick = () => void player.next();
    $('back').onclick = () => player.seek(player.state().position-10); $('forward').onclick = () => player.seek(player.state().position+10);
    $('seek').oninput = () => player.seek(Number($('seek').value));
    async function sharePlaylist(playlist) {
        const url = new URL('playlisty.php', location.href); url.searchParams.set('playlist_id',playlist.id);
        if (navigator.share) {
            try { await navigator.share({ title:playlist.title, url:url.href }); return; }
            catch (e) { if (e.name === 'AbortError') return; }
        }
        $('share-url').value = url.href; $('share-status').textContent = ''; $('share-dialog').showModal(); $('share-url').select();
    };
    $('copy').onclick = async () => {
        try { await navigator.clipboard.writeText($('share-url').value); $('share-status').textContent = 'Odkaz zkopírován.'; }
        catch { $('share-url').select(); $('share-status').textContent = 'Zkopíruj označený odkaz ručně.'; }
    };
    window.addEventListener('beforeunload', event => { if (dirty && $('editor').open) { event.preventDefault(); event.returnValue = ''; } });
    window.addEventListener('popstate', () => {
        const id = new URLSearchParams(location.search).get('playlist_id');
        if (id) void openPlaylist(id,false);
        else { ++loadSerial; selected = null; player.replace([]); renderSelected(); message('Vyber playlist.'); }
    });
    const mobileMenu = matchMedia('(max-width: 700px)');
    function placeMenu() {
        if (!mobileMenu.matches && $('picker').open) $('picker').close();
        (mobileMenu.matches ? $('picker-slot') : $('sidebar')).append($('picker-content'));
    }
    $('menu-open').onclick = showPicker;
    $('picker').addEventListener('close', () => $('menu-open').setAttribute('aria-expanded', 'false'));
    mobileMenu.addEventListener('change', placeMenu); placeMenu();
    new ResizeObserver(([entry]) => document.documentElement.style.setProperty('--pl-topbar-height', entry.target.offsetHeight + 'px')).observe(document.querySelector('.pl-topbar'));
    async function init() {
        try {
            const result = await store.list(); renderList(result);
            const id = new URLSearchParams(location.search).get('playlist_id');
            if (id) await openPlaylist(id,false);
            else { message(result.playlists.length ? 'Vyber playlist a pusť si nahrávky za sebou.' : 'Zatím tu není žádný playlist.' + (canEdit ? ' Začni tlačítkem Nový playlist.' : '')); }
        } catch (error) { message(error.message); }
    }
    renderPlayer(player.state()); void init();
})();
