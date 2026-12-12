(function () {
    'use strict';
    const $ = id => document.getElementById(id), M = window.Vz2SegmentsModel;
    const make = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
    let catalog = null, selectedIds = new Set(), selection = null, loadedAudio = null, loadSerial = 0, playSerial = 0, animation = null;
    let audioSource = null, expectedSource, unwatchPlay;
    function updatePlaySource() {
        window.Vz2Downloads.playSource($('segments-play'), adapter.source());
    }
    function watchPlaySource(file) {
        unwatchPlay?.(); expectedSource = null;
        unwatchPlay = window.Vz2Downloads.watchFiles([file], $('segments-play'), source => {
            expectedSource = source; updatePlaySource();
        });
        updatePlaySource();
    }
    const audio = $('segments-audio'), workspace = $('segments-workspace');
    if (!audio) return;
    const collectionDialog = $('segments-collection-dialog');
    const filterKinds = collectionDialog.querySelectorAll('[data-collection-filter-kind]');
    const selectedCollectionIds = new Set();
    let collections = new Map(), collectionKind = 'all';
    const panel = window.Vz2SegmentsPanel.mount($('segments-panel'), {
        emptyMessage: workspace ? undefined : 'Vyberte nahrávku',
        onSelect: value => select(value, false, true),
        onSeek: seekPosition,
        onActivate(value) { select(value); if (!$('segments-play').disabled) play(); }
    });
    if (!workspace) {
        const tabs = $('segments-tabs');
        const picker = $('segments-recordings-pane');
        const settings = $('segments-settings-pane');
        const pickerTab = $('segments-tab-recordings');
        const settingsTab = $('segments-tab-settings');
        pickerTab.textContent = 'Výběr skladeb';
        picker.append($('segments-source-tools'), $('segments-recordings'));
        $('segments-picker-count-slot').append($('segments-count'));
        $('segments-sources').hidden = true;
        settings.append($('segments-toolbar'), $('segments-display-options'));
        for (const [tab, pane] of [[pickerTab, picker], [settingsTab, settings]]) {
            pane.setAttribute('role', 'tabpanel');
            pane.setAttribute('aria-labelledby', tab.id);
        }
        tabs.hidden = false;

        function selectTab(selected) {
            for (const tab of [pickerTab, settingsTab]) {
                const active = tab === selected;
                tab.setAttribute('aria-selected', String(active));
                tab.tabIndex = active ? 0 : -1;
                $(tab.getAttribute('aria-controls')).hidden = !active;
            }
        }
        pickerTab.onclick = () => selectTab(pickerTab);
        settingsTab.onclick = () => selectTab(settingsTab);
        tabs.addEventListener('keydown', event => {
            let target;
            if (event.key === 'Home') target = pickerTab;
            else if (event.key === 'End') target = settingsTab;
            else if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
                target = event.target === pickerTab ? settingsTab : pickerTab;
            } else return;
            event.preventDefault();
            selectTab(target);
            target.focus();
        });
    }
    function status(text, error = false) { $('segments-status').textContent = text; $('segments-status').classList.toggle('is-error', error); }
    async function get(url) {
        const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
        let data; try { data = await r.json(); } catch (_) { throw Error('Server nevrátil data. Ověřte přihlášení.'); }
        if (!r.ok || !data.ok) throw Error(data.error || 'Data nelze načíst.');
        return data;
    }
    function available() {
        return (catalog?.recordings || []).filter(r => r.lifecycle === 'active' && ['active', 'archived'].includes(collections.get(String(r.collection_id))?.lifecycle));
    }
    function matches(r) {
        const id = String(r.collection_id), collection = collections.get(id);
        const matchesCollection = selectedCollectionIds.size ? selectedCollectionIds.has(id)
            : collectionKind === 'all' || collection?.kind === collectionKind;
        const query = $('segments-search').value.trim().toLocaleLowerCase('cs');
        return matchesCollection && (!query || [M.name(r), r.title, collection?.title].join(' ').toLocaleLowerCase('cs').includes(query));
    }
    function updateCollectionFilter() {
        let label;
        for (const button of filterKinds) {
            const active = !selectedCollectionIds.size && button.dataset.collectionFilterKind === collectionKind;
            button.setAttribute('aria-pressed', String(active));
            if (active) label = button.textContent;
        }
        if (selectedCollectionIds.size === 1) label = collections.get([...selectedCollectionIds][0])?.title;
        else if (selectedCollectionIds.size > 1) label = 'Vybráno ' + selectedCollectionIds.size;
        $('segments-collection-value').textContent = label;
        for (const input of collectionDialog.querySelectorAll('input[type=checkbox]')) input.checked = selectedCollectionIds.has(input.value);
    }
    function loadCollectionChoices(rows) {
        const ids = new Set(rows.map(r => String(r.collection_id)));
        for (const id of selectedCollectionIds) if (!ids.has(id)) selectedCollectionIds.delete(id);
        const groups = { song: $('segments-song-choices'), rehearsal: $('segments-rehearsal-choices') };
        Object.values(groups).forEach(group => group.replaceChildren());
        for (const [id, collection] of collections) {
            if (!ids.has(id) || !groups[collection.kind]) continue;
            const label = make('label'), input = make('input');
            input.type = 'checkbox'; input.value = id;
            label.append(input, make('span', collection.title));
            groups[collection.kind].append(label);
        }
        for (const group of Object.values(groups)) {
            if (!group.childElementCount) group.append(make('p', 'Žádné položky s nahrávkami.'));
        }
        updateCollectionFilter();
    }
    function stopRange() {
        if (window.Vz2TimestampPlayback.state()?.adapter === adapter) window.Vz2TimestampPlayback.stop();
    }
    function stop() { stopRange(); ++playSerial; audio.pause(); cancelAnimationFrame(animation); animation = null; }
    function clearSelection() {
        stop(); selection = null; loadedAudio = null; audioSource?.release(); audioSource = null; audio.removeAttribute('src'); audio.load();
        $('segments-selection').hidden = true; panel.clearSelection(); watchPlaySource(null);
    }
    function list() {
        const host = $('segments-recordings'); host.replaceChildren();
        const stack = $('segments-view').value === 'stack';
        $('segments-select-all').hidden = $('segments-select-none').hidden = !stack;
        for (const r of available().filter(matches)) {
            const label = make('label'); label.className = 'segments-recording-option'; label.title = M.name(r);
            const input = make('input'); input.type = stack ? 'checkbox' : 'radio'; input.name = 'segment-recording'; input.value = r.id; input.checked = selectedIds.has(String(r.id));
            input.onchange = () => {
                if (!stack) selectedIds = new Set([String(r.id)]);
                else if (input.checked) selectedIds.add(String(r.id)); else selectedIds.delete(String(r.id));
                if (selection && !selectedIds.has(String(selection.recording_id))) clearSelection();
                render();
            };
            const text = make('span'); text.append(make('strong', M.name(r)), make('small', (collections.get(String(r.collection_id))?.title || '') + ' · ' + (r.duration_ms == null ? 'délka neznámá' : M.format(r.duration_ms))));
            window.Vz2Downloads.markLocal(text.firstElementChild, r.files || []);
            label.append(input, text); host.append(label);
        }
        if (!host.childElementCount) host.append(make('p', 'Žádná nahrávka neodpovídá filtru.'));
        $('segments-count').textContent = selectedIds.size + ' vybráno / ' + available().length;
    }
    function options() {
        return { color: $('segments-color').value, scale: $('segments-scale').value,
            wave: $('segments-wave').checked, compact: $('segments-compact').checked,
            labels: $('segments-labels').checked, takes: $('segments-takes').checked, passages: $('segments-passages').checked, notes: $('segments-notes').checked };
    }
    function legend(recordings) {
        const host = $('segments-legend'); host.replaceChildren(); const mode = $('segments-color').value;
        const entries = new Map();
        if (mode === 'type') for (const [kind, title] of [['recording', 'Celá nahrávka'], ['take', 'Úsek / skladba'], ['passage', 'Pasáž'], ['note', 'Poznámka'], ['boundary', 'Nespárovaný konec']]) entries.set(title, M.color({ kind }, 0, mode));
        else if (mode === 'mono') entries.set('Jednotná barva · význam určuje popisek a řádek', M.color({}, 0, mode));
        else for (const r of recordings) {
            if (mode === 'recording') entries.set(M.name(r), M.color({}, r.id, mode));
            else for (const s of M.build(r, catalog).segments) entries.set(s.song_title || 'Bez přiřazené skladby', M.color(s, r.id, mode));
        }
        for (const [title, color] of entries) { const item = make('span'), swatch = make('i'); swatch.className = 'segments-swatch'; swatch.style.setProperty('--segment-color', color); item.append(swatch, make('span', title)); host.append(item); }
    }
    async function loadWaves(recordings) {
        // Existing peaks only: enabling this view never downloads or decodes whole recordings.
        const queue = [...recordings];
        async function worker() {
            while (queue.length && $('segments-wave').checked) {
                const r = queue.shift(), file = r.files?.[0];
                if (r.kind === 'multitrack') { panel.setWaveform(r.id, { message: 'Křivka společného mixu není k dispozici; jednotlivé stopy otevřete v mixéru.' }); continue; }
                if (!file?.url || !file.sha256) { panel.setWaveform(r.id, { message: 'Křivka není k dispozici.' }); continue; }
                const data = await window.Vz2TimestampControls.fileWaveform(file, null, { decode: false }).catch(e => ({ message: e.message }));
                // Ignore a response for a file replaced during a catalogue refresh.
                if (available().find(item => String(item.id) === String(r.id))?.files?.[0]?.sha256 === file.sha256) panel.setWaveform(r.id, data || { message: 'Křivka není k dispozici.' });
            }
        }
        await Promise.all([worker(), worker(), worker()]);
    }
    function render() {
        if (!catalog) return;
        list(); const recordings = available().filter(r => selectedIds.has(String(r.id)));
        panel.setOptions(options()); panel.setData(recordings, catalog); legend(recordings);
        if ($('segments-wave').checked) void loadWaves(recordings);
    }
    function selectedFile() { return selection?.recording.kind === 'single' ? selection.recording.files?.[0] : null; }
    function select(value, refresh = false, keepPlayback = false) {
        if (!refresh) {
            if (keepPlayback && String(selection?.recording_id) === String(value.recording_id)) stopRange();
            else stop();
        } selection = value; const { recording: r, segment: s } = value;
        const file = selectedFile();
        if (!refresh && loadedAudio !== file?.url) { audio.removeAttribute('src'); audio.load(); audioSource?.release(); audioSource = null; loadedAudio = null; }
        else if (!refresh && audio.readyState > 0) audio.currentTime = s.start_ms / 1000;
        $('segments-selection').hidden = false;
        $('segments-selected-title').textContent = s.label;
        $('segments-selected-info').textContent = [M.name(r), s.song_title].filter(Boolean).join(' · ');
        $('segments-selected-time').textContent = s.kind === 'recording' && s.end_ms === null
            ? 'Délka neznámá' : M.format(s.start_ms) + (s.end_ms === null ? ' · bod' : ' – ' + M.format(s.end_ms));
        $('segments-selected-body').textContent = s.boundary === 'derived' ? 'Pasáž končí na následující hranici nebo na konci úseku či nahrávky.' : s.boundary === 'open' ? 'Začátek zatím nemá spárovaný konec.' : '';
        watchPlaySource(file);
        $('segments-play').disabled = $('segments-transport').hidden = !file?.url;
        updateTransport();
        $('segments-loop').disabled = s.end_ms === null; if (s.end_ms === null) $('segments-loop').checked = false;
        const params = new URLSearchParams({ v: '2', collection_id: r.collection_id, recording_id: r.id, view: r.kind === 'multitrack' ? 'mixer' : 'looper', time_ms: Math.round(s.start_ms) });
        if (workspace && r.kind === 'single') params.set('workspace', 'segments');
        $('segments-open').href = 'index.php?' + params;
        $('segments-open').textContent = r.kind === 'multitrack' ? 'Otevřít v mixéru' : 'Otevřít v editoru';
        $('segments-audio-status').textContent = r.kind === 'multitrack' ? 'Vícestopou nahrávku přehrajete v mixéru.' : file?.url ? loadedAudio ? 'Připraveno k přehrávání od vybrané značky.' : 'Audio se načte až po spuštění přehrávání.' : 'Audio není dostupné; značky zůstávají zobrazené.';
        $('segments-edit').textContent = s.kind === 'note' ? 'Upravit poznámku' : 'Upravit úsek';
        $('segments-edit').hidden = !s.can_edit || !['take', 'passage', 'note'].includes(s.kind);
        $('segments-finish').hidden = $('segments-edit').hidden || s.kind === 'note' || s.end_ms !== null;
        $('segments-delete').hidden = !s.can_delete;
        $('segments-new-take').hidden = $('segments-new-passage').hidden = $('segments-new-note').hidden = !window.VZ2.write;
        if (!refresh) {
            panel.setPlayhead(r.id, s.start_ms);
            window.Vz2TimestampStore.select({ recording_id: r.id, item_id: s.id });
        }
    }
    function seekPosition(value) {
        const { recording_id, recording, time_ms, segment_id } = value;
        const segment = selection?.segment;
        if (String(selection?.recording_id) !== String(recording_id) || !segment || !segment_id && (time_ms < segment.start_ms || segment.end_ms != null && time_ms >= segment.end_ms)) {
            select({ recording_id, recording, segment: M.wholeRecording(recording.duration_ms) }, false, true);
        }
        selection.time_ms = time_ms;
        stopRange();
        if (loadedAudio === selectedFile()?.url && audio.readyState > 0) audio.currentTime = time_ms / 1000;
        panel.setPlayhead(recording_id, time_ms);
    }
    function updateTransport() {
        const seek = $('segments-seek');
        const duration = Number.isFinite(audio.duration) && loadedAudio ? audio.duration : 0;
        seek.max = String(duration);
        seek.disabled = !duration;
        if (document.activeElement !== seek) seek.value = String(duration ? audio.currentTime : 0);
        $('segments-position').textContent = M.format(duration ? audio.currentTime * 1000 : 0);
    }
    $('segments-seek').oninput = e => {
        if (!selection || !loadedAudio) return;
        seekPosition({ ...selection, time_ms: Number(e.target.value) * 1000 });
    };
    $('segments-volume').oninput = e => { audio.volume = Number(e.target.value); };
    $('segments-mute').onclick = e => {
        audio.muted = !audio.muted;
        e.currentTarget.setAttribute('aria-pressed', String(audio.muted));
        e.currentTarget.textContent = audio.muted ? 'Zapnout zvuk' : 'Ztlumit';
    };
    function atBoundary() {
        updateTransport();
        if (selection) panel.setPlayhead(selection.recording_id, audio.currentTime * 1000);
    }
    function tick() { atBoundary(); if (!audio.paused) animation = requestAnimationFrame(tick); }
    async function play() {
        if (!selection || !selectedFile()?.url) return;
        if (!audio.paused) { stop(); return; }
        const token = ++playSerial, value = selection, file = selectedFile();
        try {
            if (loadedAudio !== file.url) {
                const source = await window.Vz2Downloads.source(file);
                if (token !== playSerial) { source.release(); return; }
                audioSource?.release(); audioSource = source;
                audio.src = source.url; loadedAudio = file.url; audio.load(); updatePlaySource();
            }
            await window.Vz2TimestampPlayback.play(adapter, { ...value.segment, recording_id: value.recording_id }, {
                repeat: $('segments-loop').checked, onError: text => { $('segments-audio-status').textContent = text; }
            });
            if (token !== playSerial) { if (audio.paused) stopRange(); return; }
            if (value.time_ms != null) audio.currentTime = value.time_ms / 1000;
            $('segments-audio-status').textContent = value.segment.end_ms === null ? 'Přehrávání od vybrané značky.' : 'Přehrávání vybraného úseku.';
            $('segments-audio-status').textContent += audioSource?.local ? ' Ze zařízení.' : ' Ze sítě.';
        } catch (e) { if (token === playSerial) $('segments-audio-status').textContent = 'Audio nelze přehrát. ' + e.message; }
    }
    audio.addEventListener('play', () => { $('segments-play').textContent = '❚❚ Pozastavit'; cancelAnimationFrame(animation); animation = requestAnimationFrame(tick); });
    audio.addEventListener('pause', () => { $('segments-play').textContent = '▶ Přehrát úsek'; cancelAnimationFrame(animation); });
    audio.addEventListener('timeupdate', atBoundary); audio.addEventListener('ended', atBoundary);
    audio.addEventListener('loadedmetadata', () => {
        updateTransport();
        if (selection && loadedAudio) audio.currentTime = Math.min((selection.time_ms ?? selection.segment.start_ms) / 1000, Number.isFinite(audio.duration) ? audio.duration : Infinity);
    });
    audio.addEventListener('error', () => { $('segments-audio-status').textContent = 'Audio se nepodařilo načíst. Zkuste ho otevřít v přehrávači.'; });
    $('segments-play').onclick = play;
    function openLinkedSegment(refreshOnMissing = false) {
        if (workspace?.hidden || !catalog) return false;
        const params = new URLSearchParams(location.search);
        const segmentId = params.get('segment_id'), recordingId = params.get('recording_id');
        if (!segmentId || !recordingId) return false;
        const recording = available().find(r => String(r.id) === recordingId);
        if (recording) {
            if ($('segments-view').value === 'single') selectedIds.clear();
            selectedIds.add(recordingId);
            render();
            if (panel.select(recordingId, segmentId)) {
                const rawTime = params.get('time_ms');
                if (segmentId === 'recording' && rawTime && /^\d{1,9}$/.test(rawTime)) {
                    const time_ms = Math.min(Number(rawTime), recording.duration_ms ?? 604800000);
                    seekPosition({ recording_id:recording.id, recording, segment_id:segmentId, time_ms });
                }
                if ($('segments-status').classList.contains('is-error')) status('');
                $('segments-selection').scrollIntoView({ block: 'nearest' });
                return true;
            }
        }
        if (refreshOnMissing && !$('segments-reload').disabled) {
            void load();
            return true;
        }
        clearSelection();
        status('Odkazovaný úsek už není dostupný.', true);
        return Boolean(recording);
    }
    async function load() {
        const serial = ++loadSerial; $('segments-reload').disabled = true; status('Načítám nahrávky…');
        try {
            const data = await get('php/ajax/vz2.php?action=catalog');
            if (serial !== loadSerial) return;
            const initialLoad = !catalog;
            clearSelection(); catalog = data; panel.clearWaveforms();
            collections = new Map(data.collections.map(collection => [String(collection.id), collection]));
            const rows = available(); selectedIds = new Set([...selectedIds].filter(id => rows.some(r => String(r.id) === id)));
            const requested = new URLSearchParams(location.search).get('recording_id');
            if (!selectedIds.size && (workspace || initialLoad)) {
                const linked = rows.find(r => String(r.id) === requested);
                const fallback = workspace && (rows.find(r => r.timestamps?.some(t => t.kind === 'song_start')) || rows[0]);
                const recording = linked || fallback;
                if (recording) selectedIds.add(String(recording.id));
            }
            loadCollectionChoices(rows);
            status(rows.length ? 'Společné časové značky · ' + rows.length + ' nahrávek' : 'Zatím nejsou žádné nahrávky.');
            if (!openLinkedSegment()) render();
        } catch (e) { if (serial === loadSerial) status(e.message + (catalog ? ' Zobrazená data jsou z předchozího načtení.' : ' Zkuste Obnovit data.'), true); }
        finally { if (serial === loadSerial) $('segments-reload').disabled = false; }
    }
    $('segments-reload').onclick = load;
    $('segments-view').onchange = () => {
        if ($('segments-view').value === 'single' && selectedIds.size > 1) selectedIds = new Set([[...selectedIds][0]]);
        if (selection && !selectedIds.has(String(selection.recording_id))) clearSelection(); render();
    };
    for (const key of ['color', 'scale', 'wave', 'compact', 'labels', 'takes', 'passages', 'notes']) $('segments-' + key).onchange = render;
    $('segments-search').oninput = list;
    $('segments-collection').onclick = () => collectionDialog.showModal();
    $('segments-collection-close').onclick = () => collectionDialog.close();
    collectionDialog.addEventListener('click', e => {
        const button = e.target.closest('[data-collection-filter-kind]');
        if (button) {
            collectionKind = button.dataset.collectionFilterKind;
            selectedCollectionIds.clear();
            updateCollectionFilter(); list();
        } else if (e.target === collectionDialog) {
            const { left, right, top, bottom } = collectionDialog.getBoundingClientRect();
            if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) collectionDialog.close();
        }
    });
    collectionDialog.addEventListener('change', e => {
        const input = e.target;
        if (!input.matches('input[type=checkbox]')) return;
        collectionKind = 'all';
        if (input.checked) selectedCollectionIds.add(input.value);
        else selectedCollectionIds.delete(input.value);
        updateCollectionFilter(); list();
    });
    $('segments-select-all').onclick = () => { available().filter(matches).forEach(r => selectedIds.add(String(r.id))); render(); };
    $('segments-select-none').onclick = () => { selectedIds.clear(); clearSelection(); render(); };
    document.addEventListener('vz2:timestamps-updated', e => {
        const r = available().find(item => String(item.id) === String(e.detail.recording_id));
        if (r) { r.timestamps = e.detail.entries; r.annotations = e.detail.annotations; r.annotation_version = e.detail.annotation_version; r.duration_ms = e.detail.duration_ms; if (String(selection?.recording_id) === String(r.id)) {
                const item = M.build(r, catalog).segments.find(i => i.id === selection.segment.id);
                if (item) select({ ...selection, recording: r, segment: item }, true);
                else if (selection.segment.kind !== 'recording') clearSelection();
            } render(); }
    });
    const adapter = {
        source: () => audioSource ? audioSource.local ? 'offline' : 'web' : expectedSource,
        canPlay: () => !!loadedAudio,
        isLoading: () => audio.readyState === 0 || audio.seeking,
        pause: () => audio.pause(),
        isPlaying: () => !audio.paused && !audio.ended,
        durationMs: () => Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : selection?.recording.duration_ms,
        get file() { return selectedFile(); },
        prepare: async () => {
            const file = selectedFile(), owner = selection;
            if (!file?.url || loadedAudio === file.url) return;
            const source = await window.Vz2Downloads.source(file);
            if (selection !== owner) { source.release(); return; }
            audioSource?.release(); audioSource = source; audio.src = source.url; loadedAudio = file.url; audio.load(); updatePlaySource();
        },
        play: () => audio.play(),
        playRange: async start => { audio.currentTime = start / 1000; await audio.play(); },
        currentTimeMs: () => Math.round(audio.currentTime * 1000),
        seek: ms => { audio.currentTime = ms / 1000; }
    };
    const edit = async (kind, existing = false, finish = false) => {
        if (!selection) return;
        try { await window.Vz2TimestampEditor.open({ recording_id: selection.recording_id, kind,
            item_id: existing ? selection.segment.id : null, finish, adapter,
            draft: { time_ms: selection.segment.start_ms, end_time_ms: selection.segment.end_ms } }); }
        catch (e) { status(e.message, true); }
    };
    $('segments-loop').onchange = () => {
        const state = window.Vz2TimestampPlayback.state();
        if (state?.adapter === adapter && selection) state.repeat = $('segments-loop').checked && selection.segment.end_ms !== null;
    };
    $('segments-edit').onclick = () => edit(selection?.segment.kind, true);
    $('segments-finish').onclick = () => edit(selection?.segment.kind, true, true);
    $('segments-new-take').onclick = () => edit('take');
    $('segments-new-passage').onclick = () => edit('passage');
    $('segments-new-note').onclick = () => edit('note');
    $('segments-delete').onclick = async () => {
        if (!selection || !confirm('Smazat vybrané časové značky? Nahrávka zůstane zachovaná.')) return;
        const chosen = selection;
        try {
            const list = await window.Vz2TimestampStore.load(chosen.recording_id);
            const current = window.Vz2TimestampModel.items(list).find(i => i.id === chosen.segment.id);
            if (!current || current.source.revision !== chosen.segment.source.revision) throw Error('Úsek byl změněn. Zkontrolujte aktuální údaje.');
            await window.Vz2TimestampStore.removeWithHistory(chosen.recording_id, current, list.timestamps_revision);
        } catch (e) { status(e.message, true); }
    };
    document.addEventListener('vz2:timestamp-selected', e => {
        if (workspace?.hidden) return;
        if (!e.detail || (String(selection?.recording_id) === String(e.detail.recording_id) && selection?.segment.id === e.detail.item_id)) return;
        panel.select(e.detail.recording_id, e.detail.item_id);
    });
    window.addEventListener('pagehide', () => { stop(); audioSource?.release(); });
    if (workspace) {
        document.addEventListener('vz2:segments-open-looper', stop);
        document.addEventListener('vz2:segments-route', () => openLinkedSegment(true));
        document.addEventListener('vz2:workspace-changed', e => {
            if (e.detail.workspace === 'segments') {
                if (!catalog && !$('segments-reload').disabled) void load();
            } else {
                if (collectionDialog.open) collectionDialog.close();
                if (!audio.paused || selection) stop();
            }
        });
        if (!workspace.hidden) void load();
    } else void load();
})();
