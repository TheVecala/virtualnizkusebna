(function () {
    'use strict';
    const $ = id => document.getElementById(id), M = window.Vz2SegmentsModel;
    const make = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
    let catalog = null, selectedIds = new Set(), selection = null, loadedAudio = null, loadSerial = 0, playSerial = 0, animation = null;
    let audioSource = null, expectedSource, unwatchPlay, loadedVersion;
    let openSerial = 0, openRequest, playRequest, sourcePicker;
    const sourceHost = $('segments-plays'), Source = window.Vz2SegmentsSource;
    const opened = new Map(), sourceActions = new Map(), waveVersions = new Map();
    const store = window.Vz2TimestampStore;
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
    const filterKinds = collectionDialog?.querySelectorAll('[data-collection-filter-kind]') || [];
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
        if (sourceHost) pickerTab.textContent = 'Výběr nahrávek';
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
        if (sourceHost) return [...opened.values()];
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
    function stop() {
        stopRange(); ++playSerial; playRequest?.abort(); window.Vz2Playback.pause(audio);
        cancelAnimationFrame(animation); animation = null;
    }
    function releaseAudio() {
        loadedAudio = loadedVersion = null;
        audio.removeAttribute('src');
        audio.load();
        audioSource?.release(); audioSource = null;
    }
    function clearSelection() {
        stop(); selection = null; releaseAudio();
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
    function renderOpened() {
        const host = $('segments-open-recordings');
        const focused = document.activeElement?.dataset.removeRecording;
        host.replaceChildren();
        host.hidden = !selectedIds.size;
        for (const id of selectedIds) {
            const recording = opened.get(id);
            if (!recording) continue;
            const name = M.name(recording);
            const remove = make('button', name + ' ×');
            remove.type = 'button';
            remove.title = name;
            remove.dataset.removeRecording = id;
            remove.setAttribute('aria-label', 'Odebrat z osy: ' + name);
            remove.onclick = async () => {
                if (String(selection?.recording_id) === id && !await window.Vz2TimestampEditor.leaveSource(adapter)) return;
                supersedeOpen();
                selectedIds.delete(id);
                if (String(selection?.recording_id) === id) clearSelection();
                render();
            };
            host.append(remove);
        }
        if (focused && document.activeElement === document.body) {
            ([...host.children].find(button => button.dataset.removeRecording === focused) || host.firstElementChild)?.focus();
        }
    }

    function supersedeOpen() {
        openRequest?.abort();
        return ++openSerial;
    }

    function adoptTimestamps(recording, list) {
        Object.assign(recording, { timestamps:list.entries, annotations:list.annotations, annotation_version:list.annotation_version,
            duration_ms:list.duration_ms, can_create:list.can_create });
    }

    function registerRecording(recording, collection) {
        opened.set(String(recording.id), recording);
        if (collection && !catalog.collections.some(c => String(c.id) === String(collection.id))) catalog.collections.push(collection);
    }

    async function openFromPlays(payload) {
        const serial = supersedeOpen();
        const controller = new AbortController();
        openRequest = controller;
        const live = () => serial === openSerial;
        try {
            const current = opened.get(String(payload.source.recording_id));
            const sameVersion = current && Source.fileVersion(current.files[0]) === Source.fileVersion(payload.file);
            const sameOpenSource = sameVersion && String(selection?.recording_id) === String(current.id) && !Source.isRevoked(payload);
            const choice = sameOpenSource ? payload : await Source.resolve(payload, controller.signal,
                sameVersion && !!store.peek(current.id));
            if (!live()) return;
            const { item, source, file } = choice;
            const id = String(source.recording_id);
            const previous = opened.get(id);
            const unchanged = previous && Source.fileVersion(previous.files[0]) === Source.fileVersion(file);
            const list = (unchanged && store.peek(id)) || await store.load(id);
            if (!live()) return;
            const collection = choice.rule.source === 'original' || item.kind === 'rehearsal_recording'
                ? { id:item.rehearsal_id, title:item.rehearsal_title, kind:'rehearsal' }
                : list.songs.find(song => song.id === list.default_song_id);
            const recording = unchanged ? previous : { id:source.recording_id, kind:'single', files:[file],
                title:list.title, collection_id:collection?.id };
            const start = Math.min(source.start_ms ?? 0, list.duration_ms ?? Infinity);
            const focused = choice.rule.source === 'original'
                ? list.entries.find(t => t.kind === 'song_start' && t.history_play_id === item.play_id) : null;
            await openRecording(recording, { serial, collection, list, start, focused, choice });
            if (live() && (choice.rule.source !== payload.rule.source || Source.fileVersion(choice.file) !== Source.fileVersion(payload.file))) {
                sourcePicker.changed();
            }
        } catch (error) {
            if (live()) status(error.message, true);
        }
    }

    async function openRecording(recording, { serial, collection, list, start = 0, focused, choice } = {}) {
        if (serial !== openSerial) return;
        const id = String(recording.id);
        const previous = opened.get(id);
        const versionChanged = !!previous && Source.fileVersion(previous.files[0]) !== Source.fileVersion(recording.files[0]);
        if (!await window.Vz2TimestampEditor.leaveSource(adapter)) return;
        if (serial !== openSerial) return;
        if (list) adoptTimestamps(recording, list);
        registerRecording(recording, collection);
        const redraw = !selectedIds.has(id) || versionChanged;
        if ($('segments-view').value === 'single') selectedIds.clear();
        selectedIds.add(id);
        if (choice) sourceActions.set(id, choice);
        else if (versionChanged) sourceActions.delete(id);
        if (redraw) {
            if (versionChanged) {
                waveVersions.delete(id);
                panel.clearWaveform(id);
            }
            render();
        }
        const segment = focused && M.build(recording, catalog).segments.find(s => s.timestamp_id === focused.id)
            || M.wholeRecording(recording.duration_ms);
        select({ recording_id:recording.id, recording, segment, time_ms: start, wholePlayback:!!choice || !focused,
            clip:choice?.rule.source === 'clip' });
        panel.select(recording.id, segment.id, false);
        $('segments-loop').checked = false;
        status('');
        if (choice) {
            audio.preload = 'metadata';
            if (!hasAudio(selectedFile())) $('segments-audio-status').textContent = 'Načítám informace o audiu…';
            prepareAudio(selectedFile(), playSerial).catch(error => {
                if (serial === openSerial) $('segments-audio-status').textContent = error.message;
            });
        }
        if (matchMedia('(max-width: 767px)').matches) {
            const drawer = $('segments-settings-drawer');
            if (drawer?.open) drawer.close();
        }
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
        const queue = sourceHost ? recordings.filter(r => {
            const id = String(r.id), version = Source.fileVersion(r.files?.[0]);
            if (waveVersions.get(id) === version) return false;
            waveVersions.set(id, version);
            return true;
        }) : [...recordings];
        async function worker() {
            while (queue.length && $('segments-wave').checked) {
                const r = queue.shift(), file = r.files?.[0];
                if (r.kind === 'multitrack') { panel.setWaveform(r.id, { message: 'Křivka společného mixu není k dispozici; jednotlivé stopy otevřete v mixéru.' }); continue; }
                if (!file?.url || !file.sha256) { panel.setWaveform(r.id, { message: 'Křivka není k dispozici.' }); continue; }
                const data = await window.Vz2TimestampControls.fileWaveform(file, null, { decode: false }).catch(e => ({ message: e.message }));
                // Ignore a response for a file replaced during a catalogue refresh.
                const current = available().find(item => String(item.id) === String(r.id))?.files?.[0];
                if (sourceHost ? Source.fileVersion(current) === Source.fileVersion(file) : current?.sha256 === file.sha256) {
                    panel.setWaveform(r.id, data || { message: 'Křivka není k dispozici.' });
                }
            }
        }
        await Promise.all([worker(), worker(), worker()]);
    }
    function render() {
        if (!catalog) return;
        if (sourceHost) renderOpened(); else list();
        const recordings = available().filter(r => selectedIds.has(String(r.id)));
        panel.setOptions(options()); panel.setData(recordings, catalog); legend(recordings);
        if ($('segments-wave').checked) void loadWaves(recordings);
    }
    function selectedFile() { return selection?.recording.kind === 'single' ? selection.recording.files?.[0] : null; }
    const hasAudio = file => !!loadedAudio && loadedAudio === file?.url
        && (!sourceHost || loadedVersion === Source.fileVersion(file));

    async function prepareAudio(file, token) {
        if (!file?.url || hasAudio(file)) return;
        const source = await window.Vz2Downloads.source(file);
        if (token !== playSerial) { source.release(); return; }
        audioSource?.release();
        audioSource = source;
        loadedAudio = file.url;
        loadedVersion = sourceHost ? Source.fileVersion(file) : null;
        audio.src = source.url;
        audio.load();
        updatePlaySource();
    }
    function select(value, refresh = false, keepPlayback = false) {
        if (!refresh) {
            if (keepPlayback && String(selection?.recording_id) === String(value.recording_id)) stopRange();
            else stop();
        } selection = value; const { recording: r, segment: s } = value;
        const file = selectedFile();
        const time = value.time_ms ?? s.start_ms;
        if (!refresh && loadedAudio && !hasAudio(file)) releaseAudio();
        else if (!refresh && audio.readyState > 0) audio.currentTime = time / 1000;
        $('segments-selection').hidden = false;
        $('segments-selected-title').textContent = s.label;
        $('segments-selected-info').textContent = [value.clip ? 'Výstřižek' : null, M.name(r), s.song_title].filter(Boolean).join(' · ');
        $('segments-selected-time').textContent = s.kind === 'recording' && s.end_ms === null
            ? 'Délka neznámá' : M.format(s.start_ms) + (s.end_ms === null ? ' · bod' : ' – ' + M.format(s.end_ms));
        $('segments-selected-body').textContent = s.boundary === 'derived' ? 'Pasáž končí na následující hranici nebo na konci úseku či nahrávky.' : s.boundary === 'open' ? 'Začátek zatím nemá spárovaný konec.' : '';
        watchPlaySource(file);
        $('segments-play').disabled = $('segments-transport').hidden = !file?.url;
        if (audio.paused) $('segments-play').textContent = playLabel();
        updateTransport();
        $('segments-loop').disabled = s.end_ms === null || !!value.wholePlayback; if (s.end_ms === null) $('segments-loop').checked = false;
        const params = new URLSearchParams({ v: '2', recording_id: r.id, view: r.kind === 'multitrack' ? 'mixer' : 'looper', time_ms: Math.round(time) });
        if (r.collection_id != null) params.set('collection_id', r.collection_id);
        if (workspace && r.kind === 'single') params.set('workspace', 'segments');
        $('segments-open').href = 'index.php?' + params;
        $('segments-open').textContent = r.kind === 'multitrack' ? 'Otevřít v mixéru' : 'Otevřít v editoru';
        $('segments-audio-status').textContent = r.kind === 'multitrack' ? 'Vícestopou nahrávku přehrajete v mixéru.' : file?.url ? loadedAudio ? 'Připraveno k přehrávání od vybrané značky.' : 'Audio se načte až po spuštění přehrávání.' : 'Audio není dostupné; značky zůstávají zobrazené.';
        $('segments-edit').textContent = s.kind === 'note' ? 'Upravit poznámku' : 'Upravit úsek';
        $('segments-edit').hidden = !s.can_edit || !['take', 'passage', 'note'].includes(s.kind);
        $('segments-finish').hidden = $('segments-edit').hidden || s.kind === 'note' || s.end_ms !== null;
        $('segments-delete').hidden = !s.can_delete;
        $('segments-new-take').hidden = $('segments-new-passage').hidden = $('segments-new-note').hidden = !(r.can_create ?? window.VZ2.write);
        if (!refresh) {
            panel.setPlayhead(r.id, time);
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
        if (hasAudio(selectedFile()) && audio.readyState > 0) audio.currentTime = time_ms / 1000;
        panel.setPlayhead(recording_id, time_ms);
    }
    function updateTransport() {
        const seek = $('segments-seek');
        const duration = Number.isFinite(audio.duration) && loadedAudio ? audio.duration : 0;
        seek.max = String(duration);
        seek.disabled = !duration;
        if (document.activeElement !== seek) seek.value = String(duration ? audio.currentTime : 0);
        $('segments-position').textContent = M.format(duration ? audio.currentTime * 1000 : selection?.time_ms ?? 0);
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
        if (selection && hasAudio(selectedFile()) && audio.readyState > 0) panel.setPlayhead(selection.recording_id, audio.currentTime * 1000);
    }
    function tick() { atBoundary(); if (!audio.paused) animation = requestAnimationFrame(tick); }
    async function validateSelected(file) {
        const choice = sourceActions.get(String(selection?.recording_id));
        if (!choice || Source.fileVersion(file) !== Source.fileVersion(choice.file)) return;
        playRequest?.abort();
        const request = new AbortController();
        playRequest = request;
        await Source.validate(choice, request.signal);
    }
    async function play() {
        if (!selection || !selectedFile()?.url) return;
        const transport = window.Vz2Playback.forMedia(audio);
        if (transport.current()) { stop(); return; }
        const ticket = transport.request();
        if (!ticket) return;
        const token = ++playSerial, value = selection, file = selectedFile();
        $('segments-play').textContent = '❚❚ Pozastavit';
        ticket.signal.addEventListener('abort', () => {
            if (!transport.current()) $('segments-play').textContent = playLabel();
        }, { once:true });
        try {
            await validateSelected(file);
            if (token !== playSerial || !ticket.current()) return;
            audio.preload = 'auto';
            await prepareAudio(file, token);
            if (token !== playSerial || !ticket.current()) return;
            if (value.wholePlayback) {
                if (audio.readyState > 0 && value.time_ms != null && audio.currentTime === 0) audio.currentTime = value.time_ms / 1000;
                await window.Vz2Playback.startMedia(audio, ticket);
            } else {
                await window.Vz2TimestampPlayback.play(adapter, { ...value.segment, recording_id: value.recording_id }, {
                    ticket, repeat: $('segments-loop').checked, onError: text => { $('segments-audio-status').textContent = text; }
                });
                if (token !== playSerial || !ticket.current()) return;
                if (value.time_ms != null) audio.currentTime = value.time_ms / 1000;
            }
            if (token !== playSerial || !ticket.current()) return;
            $('segments-audio-status').textContent = value.wholePlayback || value.segment.end_ms === null
                ? 'Přehrávání od vybrané značky.' : 'Přehrávání vybraného úseku.';
            $('segments-audio-status').textContent += audioSource?.local ? ' Ze zařízení.' : ' Ze sítě.';
        } catch (e) {
            if (token === playSerial && ticket.current()) {
                transport.pause();
                $('segments-audio-status').textContent = 'Audio nelze přehrát. ' + e.message;
            }
        }
    }
    audio.addEventListener('play', () => { $('segments-play').textContent = '❚❚ Pozastavit'; cancelAnimationFrame(animation); animation = requestAnimationFrame(tick); });
    const playLabel = () => selection?.wholePlayback ? '▶ Přehrát od značky' : '▶ Přehrát úsek';
    audio.addEventListener('pause', () => { $('segments-play').textContent = playLabel(); cancelAnimationFrame(animation); });
    audio.addEventListener('timeupdate', atBoundary); audio.addEventListener('ended', atBoundary);
    audio.addEventListener('loadedmetadata', () => {
        if (selection && hasAudio(selectedFile())) {
            audio.currentTime = Math.min((selection.time_ms ?? selection.segment.start_ms) / 1000, Number.isFinite(audio.duration) ? audio.duration : Infinity);
            if (selection.wholePlayback && audio.paused) $('segments-audio-status').textContent = 'Připraveno k přehrávání od vybrané značky.';
        }
        atBoundary();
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
    $('segments-reload').onclick = async () => {
        if (!sourceHost) { await load(); return; }
        status('');
        const id = selection?.recording_id;
        const refresh = id == null ? null : store.reload(id).catch(error => {
            if (String(selection?.recording_id) === String(id)) status(error.message, true);
        });
        await Promise.all([sourcePicker.reload(), refresh]);
    };
    $('segments-view').onchange = () => {
        if ($('segments-view').value === 'single' && selectedIds.size > 1) {
            const active = sourceHost && String(selection?.recording_id);
            selectedIds = new Set([selectedIds.has(active) ? active : selectedIds.values().next().value]);
        }
        if (selection && !selectedIds.has(String(selection.recording_id))) clearSelection(); render();
    };
    for (const key of ['color', 'scale', 'compact', 'labels', 'takes', 'passages', 'notes']) $('segments-' + key).onchange = render;
    $('segments-wave').onchange = () => {
        if (!$('segments-wave').checked) waveVersions.clear();
        render();
    };
    if (!sourceHost) {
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
    }
    document.addEventListener('vz2:timestamps-updated', e => {
        const r = available().find(item => String(item.id) === String(e.detail.recording_id));
        if (!r) return;
        adoptTimestamps(r, e.detail);
        if (String(selection?.recording_id) === String(r.id)) {
            const item = M.build(r, catalog).segments.find(i => i.id === selection.segment.id);
            if (item) select({ ...selection, recording:r, segment:item }, true);
            else if (selection.segment.kind !== 'recording') {
                if (sourceHost && selection.wholePlayback) {
                    select({ ...selection, recording:r, segment:M.wholeRecording(r.duration_ms) }, true);
                } else clearSelection();
            }
        }
        render();
    });
    const adapter = {
        source: () => audioSource ? audioSource.local ? 'offline' : 'web' : expectedSource,
        canPlay: () => !!loadedAudio,
        isLoading: () => audio.readyState === 0 || audio.seeking,
        pause: () => window.Vz2Playback.pause(audio),
        isPlaying: () => !audio.paused && !audio.ended,
        durationMs: () => Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : selection?.recording.duration_ms,
        get file() { return selectedFile(); },
        prepare: async () => {
            const file = selectedFile(), token = playSerial;
            await validateSelected(file);
            if (token === playSerial) await prepareAudio(file, token);
        },
        play: () => window.Vz2Playback.play(audio),
        playRange: async (start, end, ticket) => {
            audio.currentTime = start / 1000;
            await (ticket ? window.Vz2Playback.startMedia(audio, ticket) : window.Vz2Playback.play(audio));
        },
        currentTimeMs: () => Math.round(audio.currentTime * 1000),
        seek: ms => { audio.currentTime = ms / 1000; }
    };
    const edit = async (kind, existing = false, finish = false) => {
        if (!selection) return;
        const cursor = selection.wholePlayback && hasAudio(selectedFile()) && audio.readyState > 0
            ? Math.round(audio.currentTime * 1000) : selection.time_ms ?? selection.segment.start_ms;
        try { await window.Vz2TimestampEditor.open({ recording_id: selection.recording_id, kind,
            item_id: existing ? selection.segment.id : null, finish, adapter,
            draft: { time_ms: existing ? selection.segment.start_ms : cursor,
                end_time_ms: existing || !selection.wholePlayback ? selection.segment.end_ms : null } }); }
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
    window.addEventListener('pagehide', event => {
        supersedeOpen();
        stop();
        if (!event.persisted) {
            sourcePicker?.destroy();
            unwatchPlay?.();
            panel.destroy();
            releaseAudio();
        }
    });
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
    } else {
        catalog = { collections:[] };
        status('');
        render();
        sourcePicker = Source.mount(sourceHost, openFromPlays);
        document.addEventListener('vz2:timestamps-saved', () => sourcePicker.changed());
        const params = new URLSearchParams(location.search);
        if (params.get('recording_id')) void loadDirect(params);
        const multi = $('segments-multitracks');
        multi.addEventListener('toggle', async () => {
            const choices = $('segments-multitrack-choices');
            if (!multi.open || choices.childElementCount) return;
            choices.append(make('p', 'Načítám vícestopé nahrávky…'));
            try {
                const catalog = await get('php/ajax/vz2.php?action=catalog');
                const recordings = catalog.recordings.filter(r => r.kind === 'multitrack' && r.lifecycle === 'active'
                    && catalog.collections.some(c => c.id == r.collection_id && ['active', 'archived'].includes(c.lifecycle)));
                choices.replaceChildren();
                for (const recording of recordings) {
                    const choice = make('button', M.name(recording));
                    choice.type = 'button';
                    choice.onclick = () => void openLegacyRecording(recording, catalog.collections);
                    choices.append(choice);
                }
                if (!choices.childElementCount) choices.append(make('p', 'Žádné vícestopé nahrávky.'));
            } catch (error) {
                choices.replaceChildren();
                status(error.message, true);
            }
        });
    }
    async function openLegacyRecording(recording, collections, params) {
        const serial = supersedeOpen();
        const collection = collections.find(c => c.id == recording.collection_id);
        try {
            const list = await store.load(recording.id);
            const segmentId = params?.get('segment_id');
            const segment = segmentId && M.build(recording, { collections }).segments.find(s => s.id === segmentId);
            const rawTime = params?.get('time_ms');
            const start = rawTime && /^\d{1,9}$/.test(rawTime)
                ? Math.min(Number(rawTime), list.duration_ms ?? 604800000) : segment?.start_ms ?? 0;
            await openRecording(recording, { serial, collection, list, start,
                focused:segment ? { id:segment.timestamp_id } : null });
        } catch (error) { if (serial === openSerial) status(error.message, true); }
    }
    async function loadDirect(params) {
        const serial = openSerial;
        try {
            const data = await get('php/ajax/vz2.php?action=catalog');
            if (serial !== openSerial) return;
            const recording = data.recordings.find(r => String(r.id) === params.get('recording_id') && r.lifecycle === 'active'
                && data.collections.some(c => c.id == r.collection_id && ['active', 'archived'].includes(c.lifecycle)));
            if (!recording) throw Error('Odkazovaná nahrávka už není dostupná.');
            await openLegacyRecording(recording, data.collections, params);
        } catch (error) { if (serial === openSerial) status(error.message, true); }
    }
})();
