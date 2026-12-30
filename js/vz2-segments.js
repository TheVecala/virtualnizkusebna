(function () {
    'use strict';
    const $ = id => document.getElementById(id), M = window.Vz2SegmentsModel;
    const make = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
    let catalog = null, selectedIds = new Set(), selection = null, loadedAudio = null, loadSerial = 0, playSerial = 0, animation = null;
    let audioSource = null, expectedSource, unwatchPlay, loadedVersion;
    let pendingFile, accessProbe;
    let openSerial = 0, openRequest, playRequest, sourcePicker;
    const Source = window.Vz2SegmentsSource, sourceHost = Source && $('segments-plays');
    const opened = new Map(), sourceActions = new Map(), waveVersions = new Map();
    const store = window.Vz2TimestampStore, share = window.Vz2Share;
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
    let audio = $('segments-audio');
    const workspace = $('segments-workspace');
    if (!audio) return;
    const collectionDialog = $('segments-collection-dialog');
    const filterKinds = collectionDialog?.querySelectorAll('[data-collection-filter-kind]') || [];
    const selectedCollectionIds = new Set();
    let collections = new Map(), collectionKind = 'all';
    // A single visible source can represent multiple picks from the song list.
    const pickedPlays = new Map();
    function rememberPick(id, choice) {
        if (choice?.item.play_id == null) return;
        if (!pickedPlays.has(id)) pickedPlays.set(id, new Map());
        pickedPlays.get(id).set(String(choice.item.play_id), choice);
    }
    function matchesPick(model, segment) {
        if (segment.kind !== 'take') return false;
        const picks = pickedPlays.get(String(model.id));
        if (!picks) return false;
        const entry = segment.source;
        if (entry?.history_play_id != null) return picks.has(String(entry.history_play_id));
        return [...picks.values()].some(({item, rule, source}) =>
            (item.song_id == null || segment.song_id == null || String(segment.song_id) === String(item.song_id)) &&
            segment.start_ms === (rule.source === 'clip' ? source.start_ms ?? 0 : item.range?.start_ms));
    }
    const panel = window.Vz2SegmentsPanel.mount($('segments-panel'), {
        emptyMessage: workspace ? undefined : 'Vyberte nahrávku',
        onResume: recording => chooseRow(restored(recording)),
        onSelect: value => chooseRow(value),
        matchesPick, touchSeek: true,
        followTake: () => selection?.wholePlayback,
        onSeek: seekPosition,
        expandableRatings(id) {
            const expansion = window.Vz2Ratings.preference('segments:' + id, false);
            return {
                userId: window.VZ2.userId, expanded: expansion.read(), onExpand: expansion.write,
                async remove(row) {
                    try { await store.removeRating(id, row); }
                    catch (error) { status(error.message, true); }
                }
            };
        },
        onActivate: value => chooseRow(value, true)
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
    function status(text, error = false) {
        window.Vz2Notices.show($('segments-status'), text, error ? 'error' : 'info');
        $('segments-status').classList.toggle('is-error', error);
    }
    function audioStatus(text, error = false) {
        window.Vz2Notices.show($('segments-audio-status'), text, error ? 'error' : 'info', $('segments-selection'));
    }
    async function get(url) {
        const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
        let data; try { data = await r.json(); } catch (_) { throw Error('Server nevrátil data. Ověřte přihlášení.'); }
        Source?.session(data.ok ? data : null, r.status);
        if (!r.ok || !data.ok) throw Error(data.error || 'Data nelze načíst.');
        return data;
    }
    const version = file => file ? JSON.stringify([window.VZ2.userId, window.VZ2.cachePrefix, file.id, file.sha256, file.byte_size]) : '';
    let locked = false;
    function deny(file) {
        if (!file) return;
        window.Vz2Downloads.revoke(file);
        if (pendingFile && version(file) === version(pendingFile)) supersedeOpen();
        if (version(file) === version(selectedFile())) {
            stop(); releaseAudio();
            audioStatus('Zdroj se změnil nebo už není dostupný.', true);
        }
    }
    window.Vz2Segments = {
        async receiveLooper(job) {
            const serial = supersedeOpen();
            const data = await get('php/ajax/vz2.php?action=catalog');
            if (serial !== openSerial || !job.valid()) return false;
            const row = data.recordings.find(r => String(r.id) === job.id && r.lifecycle === 'active');
            if (!row || row.kind !== 'single' || !row.files[0]?.url || !job.matches(row.files[0])) {
                if (job.file) document.dispatchEvent(new CustomEvent('vz2:audio-denied',{detail:job.file}));
                throw Error('Zdroj se změnil. Obnovte seznam nahrávek.');
            }
            const list = await store.load(row.id);
            if (!job.valid() || serial !== openSerial) return false;
            if (!catalog) { applyCatalog(data); mountPicker(); }
            return openRecording(row,{serial, collection:data.collections.find(c => c.id == row.collection_id), list, transfer:job});
        },
        checkRecording(old, next) {
            for (const f of old.files) if (next?.lifecycle !== 'active' || !next.files.some(n => n.url && version(n) === version(f))) deny(f);
        }
    };
    document.addEventListener('vz2:audio-denied', e => deny(e.detail));
    document.addEventListener('vz2:session-revoked', () => {
        locked = true; supersedeOpen(); clearSelection(); window.Vz2Downloads.revoke();
        selectedIds.clear(); pickedPlays.clear(); opened.clear(); positions.clear(); waveVersions.clear(); panel.clearWaveforms(); sourcePicker?.destroy(); panel.setData([]);
        $('segments-controls').hidden = true;
        status('Přihlášení vypršelo. Obnovte stránku.', true);
    });
    function available() {
        if (!catalog?.recordings) return [...opened.values()];
        const rows = catalog.recordings.filter(r => r.lifecycle === 'active' && ['active', 'archived'].includes(collections.get(String(r.collection_id))?.lifecycle));
        const rehearsals = rows.filter(r => collections.get(String(r.collection_id)).kind === 'rehearsal');
        rehearsals.sort((a,b) => window.Vz2PlaysModel.newestRehearsal(collections.get(String(a.collection_id)), collections.get(String(b.collection_id))));
        let next = 0;
        return rows.map(r => collections.get(String(r.collection_id)).kind === 'rehearsal' ? rehearsals[next++] : r);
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
        accessProbe?.abort();
        loadedAudio = loadedVersion = null;
        audio.removeAttribute('src');
        audio.load();
        audioSource?.release(); audioSource = null;
    }
    // Page-local, no media or unsaved fields. Shared scale has one comparison viewport.
    const positions = new Map(), full = {start:0,end:1};
    let scale = 'shared', sharedView = full;
    const identity = r => JSON.stringify([r.kind, ...r.files.map(version)]);
    function remember() {
        if (scale === 'shared') sharedView = panel.viewport();
        if (!selection || locked) return;
        const {recording, segment, wholePlayback} = selection, id = String(recording.id);
        const previous = positions.get(id);
        positions.set(id, {version:identity(recording), time:cursor(), marker:segment.id, wholePlayback,
            view:scale === 'fit' ? panel.viewport() : previous?.version === identity(recording) ? previous.view : null});
    }
    function memory(r) {
        const saved = positions.get(String(r.id));
        return saved?.version === identity(r) ? saved : null;
    }
    function restored(recording) {
        const saved = memory(recording);
        const time_ms = Math.max(0, Math.min(saved?.time ?? 0, recording.duration_ms ?? Infinity));
        const active = M.build(recording,catalog).segments.find(s => s.id === saved?.marker &&
            time_ms >= s.start_ms && (s.end_ms == null || time_ms < s.end_ms));
        return {recording, recording_id:recording.id, time_ms, segment:active || M.wholeRecording(recording.duration_ms),
            wholePlayback:!active || saved.wholePlayback};
    }
    function clearSelection() {
        remember();
        stop(); selection = null; releaseAudio();
        $('segments-selection').hidden = true; panel.clearSelection(); watchPlaySource(null);
    }
    const catalogDots = [];
    function list() {
        catalogDots.splice(0).forEach(release => release());
        const host = $('segments-recordings'); host.replaceChildren();
        for (const r of available().filter(matches)) {
            const label = make('label'); label.className = 'segments-recording-option'; label.title = M.name(r);
            const input = make('input'); input.type = 'checkbox'; input.name = 'segment-recording'; input.value = r.id; input.checked = selectedIds.has(String(r.id));
            input.onchange = async () => {
                const serial = supersedeOpen();
                if (selection && !input.checked && input.value === String(selection.recording_id) &&
                    (!await window.Vz2TimestampEditor.leaveSource(adapter) || serial !== openSerial)) { list(); return; }
                if (input.checked) selectedIds.add(String(r.id)); else selectedIds.delete(String(r.id));
                if (selection && !selectedIds.has(String(selection.recording_id))) clearSelection();
                render();
                if (input.checked && memory(r)) void chooseRow(restored(r));
            };
            const text = make('span'); text.append(make('strong', M.name(r)), make('small', (collections.get(String(r.collection_id))?.title || '') + ' · ' + (r.duration_ms == null ? 'délka neznámá' : M.format(r.duration_ms))));
            catalogDots.push(window.Vz2Downloads.markLocal(text.firstElementChild, r.files || []));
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
            const recording = opened.get(id) || available().find(r => String(r.id) === id);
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
        pendingFile = null;
        openRequest = new AbortController();
        return ++openSerial;
    }

    function adoptTimestamps(recording, list) {
        Object.assign(recording, { timestamps:list.entries, annotations:list.annotations, annotation_version:list.annotation_version,
            duration_ms:list.duration_ms, can_create:list.can_create });
    }

    function registerRecording(recording, collection) {
        opened.set(String(recording.id), recording);
        if (catalog.recordings) {
            const index = catalog.recordings.findIndex(r => String(r.id) === String(recording.id));
            if (index >= 0) catalog.recordings[index] = recording;
            else catalog.recordings.push(recording);
        }
        if (collection && !catalog.collections.some(c => String(c.id) === String(collection.id))) catalog.collections.push(collection);
    }

    async function prepareSource(payload, signal) {
        const current = opened.get(String(payload.source.recording_id));
        const sameVersion = current && Source.fileVersion(current.files[0]) === Source.fileVersion(payload.file);
        const choice = await Source.resolve(payload, signal,
            sameVersion && !!store.peek(current.id));
        if (signal.aborted) return;
        const { item, source, file } = choice;
        const id = String(source.recording_id);
        const previous = opened.get(id);
        const unchanged = previous && Source.fileVersion(previous.files[0]) === Source.fileVersion(file);
        const list = (unchanged && store.peek(id)) || await store.load(id);
        if (signal.aborted) return;
        const collection = choice.rule.source === 'original' || item.kind === 'rehearsal_recording'
            ? { id:item.rehearsal_id, title:item.rehearsal_title, kind:'rehearsal' }
            : list.songs?.find(song => song.id === list.default_song_id);
        const existing = catalog?.recordings?.find(row => String(row.id) === id);
        const recording = unchanged ? previous : { id:source.recording_id, kind:'single', files:[file],
            title:list.title ?? existing?.title, lifecycle:'active', collection_id:existing?.collection_id ?? collection?.id };
        return { choice, recording, collection, list };
    }

    async function addFromPlays(choices) {
        if (!catalog || locked) return;
        const serial = supersedeOpen();
        const { signal } = openRequest;
        const pending = new Map();
        let failed = 0;
        for (const payload of choices) {
            if (locked || signal.aborted) return;
            const requested = String(payload.source.recording_id);
            if (selectedIds.has(requested) || pending.has(requested)) continue;
            try {
                const result = await prepareSource(payload, signal);
                if (!result || locked || serial !== openSerial) return;
                pending.set(String(result.recording.id), result);
            } catch (error) {
                if (signal.aborted) return;
                if (Source.isRevoked(payload)) deny(payload.file);
                failed++;
            }
        }
        // A newer selection cancels the batch before it changes the visible axes.
        if (locked || serial !== openSerial) return;
        for (const [id, { choice, recording, collection, list }] of pending) {
            if (selectedIds.has(id)) continue;
            adoptTimestamps(recording, store.peek(id) || list);
            registerRecording(recording, collection);
            selectedIds.add(id);
            sourceActions.set(id, choice);
        }
        for (const payload of choices) {
            const id = String(payload.source.recording_id);
            const recording = opened.get(id);
            if (selectedIds.has(id) && recording && Source.fileVersion(recording.files[0]) === Source.fileVersion(payload.file))
                rememberPick(id, payload);
        }
        for (const [id, result] of pending) rememberPick(id, result.choice);
        render();
        status(failed ? 'Nepodařilo se přidat některé nahrávky (' + failed + ').' : '', !!failed);
    }

    async function openFromPlays(payload) {
        const serial = supersedeOpen();
        const controller = openRequest;
        const live = () => serial === openSerial;
        try {
            const result = await prepareSource(payload, controller.signal);
            if (!live() || !result) return;
            const { choice, recording, collection, list } = result;
            const { source, item } = choice;
            const start = Math.min(source.start_ms ?? 0, list.duration_ms ?? Infinity);
            const focused = choice.rule.source === 'original'
                ? list.entries.find(t => t.kind === 'song_start' && t.history_play_id === item.play_id) : null;
            await openRecording(recording, { serial, collection, list, start, focused, choice });
            if (live() && (choice.rule.source !== payload.rule.source || Source.fileVersion(choice.file) !== Source.fileVersion(payload.file))) {
                sourcePicker.changed();
            }
        } catch (error) {
            if (live()) {
                if (Source.isRevoked(payload)) deny(payload.file);
                status(error.message, true);
            }
        }
    }

    async function openRecording(recording, { serial, collection, list, start = 0, focused, choice, transfer, shared } = {}) {
        if (serial !== openSerial) return;
        if (shared && !shared.live()) return false;
        const id = String(recording.id);
        const previous = opened.get(id);
        const versionChanged = !!previous && Source.fileVersion(previous.files[0]) !== Source.fileVersion(recording.files[0]);
        const file = recording.kind === 'single' && recording.files[0];
        let staged;
        try {
            if (file?.url && !hasAudio(file)) staged = await stage(file, shared?.signal || openRequest?.signal);
            if (transfer && !transfer.valid()) return false;
            if (locked || serial !== openSerial || !await window.Vz2TimestampEditor.leaveSource(adapter) || serial !== openSerial) return false;
            if (transfer && !transfer.valid()) return false;
            if (shared && !shared.live()) return false;
            remember();
            if (transfer) start = transfer.position();
            if (staged) {
                install(staged, file);
                staged = null;
            }
        } finally { staged?.release(); }
        if (list) adoptTimestamps(recording, list);
        registerRecording(recording, collection);
        if (versionChanged) pickedPlays.delete(id);
        rememberPick(id, choice);
        const redraw = !!choice || !selectedIds.has(id) || versionChanged || !!transfer;
        selectedIds.add(id);
        if (choice) sourceActions.set(id, choice);
        else sourceActions.delete(id);
        if (redraw) {
            if (versionChanged) {
                waveVersions.delete(id);
                panel.clearWaveform(id);
            }
            render();
        }
        const resume = choice && String(selection?.recording_id) !== id && choice.item.kind !== 'play' && memory(recording) ? restored(recording) : null;
        const segment = resume?.segment || focused && M.build(recording, catalog).segments.find(s => s.timestamp_id === focused.id)
            || M.wholeRecording(recording.duration_ms);
        select({ ...resume, recording_id:recording.id, recording, segment, time_ms: resume?.time_ms ?? start, wholePlayback:resume?.wholePlayback ?? (!!choice || !focused),
            clip:choice?.rule.source === 'clip' });
        panel.select(recording.id, segment.id, false);
        $('segments-loop').checked = false;
        status('');
        closePicker();
        return true;
    }

    function options() {
        return { color: 'song', scale: $('segments-scale').value,
            wave: $('segments-wave').checked, compact: $('segments-compact').checked,
            labels: $('segments-labels').checked, takes: $('segments-takes').checked, passages: $('segments-passages').checked, notes: $('segments-notes').checked };
    }
    function legend(recordings) {
        const host = $('segments-legend'); host.replaceChildren();
        const entries = new Map();
        for (const r of recordings) {
            for (const s of M.build(r, catalog).segments) {
                if (!window.Vz2Ratings.isRating(s.source)) entries.set(s.song_title || 'Bez přiřazené skladby', M.color(s, r.id, 'song'));
            }
        }
        for (const [title, color] of entries) { const item = make('span'), swatch = make('i'); swatch.className = 'segments-swatch'; swatch.style.setProperty('--segment-color', color); item.append(swatch, make('span', title)); host.append(item); }
    }
    // One bounded queue across renders. Removing a row never aborts a shared Looper read.
    let waveReads = 0;
    function pumpWaves() {
        for (const [id, job] of waveVersions) {
            if (waveReads >= 3) break;
            if (job.state !== 'queued') continue;
            job.state = 'loading';
            waveReads++;
            window.Vz2TimestampControls.fileWaveform(job.file, null, {decode:false})
                .catch(error => ({message:error.message}))
                .then(data => {
                    if (waveVersions.get(id) !== job) return;
                    job.state = data?.peaks?.length ? 'ready' : 'error';
                    if (job.state === 'ready') panel.setWaveform(id, data);
                    else panel.setWaveform(id, {message:data?.message || 'Křivka není k dispozici.', retry() {
                        if (waveVersions.get(id) !== job) return;
                        job.state = 'queued';
                        panel.setWaveform(id, {message:'Načítám křivku…'});
                        pumpWaves();
                    }});
                }).finally(() => { waveReads--; pumpWaves(); });
        }
    }
    function syncWaves(recordings) {
        const wanted = new Map($('segments-wave').checked ? recordings.map(r => [String(r.id),r]) : []);
        for (const [id, job] of waveVersions) {
            if (!wanted.has(id) || identity(wanted.get(id)) !== job.version) {
                waveVersions.delete(id);
                panel.clearWaveform(id);
            }
        }
        for (const [id,r] of wanted) {
            if (waveVersions.has(id)) continue;
            const file = r.files[0], multi = r.kind === 'multitrack';
            const valid = !multi && file?.url && file.sha256;
            waveVersions.set(id, {file, version:identity(r), state:valid ? 'queued' : 'missing'});
            panel.setWaveform(id, {message:multi ? 'Společná křivka mixu není dostupná.' :
                valid ? 'Načítám křivku…' : 'Křivka není k dispozici.'});
        }
        pumpWaves();
    }
    function render() {
        if (!catalog) return;
        renderOpened();
        if (catalog.recordings) list();
        $('segments-empty').hidden = !!selectedIds.size;
        $('segments-clear').disabled = !selectedIds.size;
        const byId = new Map(available().map(r => [String(r.id),r]));
        const recordings = Array.from(selectedIds, id => byId.get(id)).filter(Boolean);
        for (const id of opened.keys()) if (!selectedIds.has(id)) { opened.delete(id); sourceActions.delete(id); pickedPlays.delete(id); }
        panel.setOptions(options()); panel.setData(recordings, catalog); legend(recordings);
        syncWaves(recordings);
    }
    function selectedFile() { return selection?.recording.kind === 'single' ? selection.recording.files?.[0] : null; }
    const hasAudio = file => !!loadedAudio && loadedAudio === file?.url
        && loadedVersion === version(file) && !locked;

    // Resolve metadata on a separate element. A failed candidate never owns the transport.
    async function stage(file, signal) {
        pendingFile = file;
        const source = await window.Vz2Downloads.source(file, {signal});
        const media = document.createElement('audio');
        const release = () => { media.removeAttribute('src'); media.load(); source.release(); };
        try {
            await new Promise((resolve, reject) => {
                const fail = () => reject(Error('Audio se nepodařilo načíst.'));
                const timer = setTimeout(fail, 30000);
                media.onloadedmetadata = () => Number.isFinite(media.duration) && media.duration > 0 ? resolve() : fail();
                media.onerror = fail;
                signal?.addEventListener('abort', fail, {once:true});
                media.preload = 'metadata'; media.src = source.url;
                media.cleanup = () => {
                    clearTimeout(timer); signal?.removeEventListener('abort', fail);
                    media.onloadedmetadata = media.onerror = null;
                };
            });
            return {source, media, release};
        } catch (e) { release(); throw e; }
        finally { media.cleanup?.(); delete media.cleanup; }
    }
    function install({media, source}, file) {
        pendingFile = null;
        stop();
        media.volume = audio.volume; media.muted = audio.muted;
        media.id = audio.id; media.hidden = true;
        window.Vz2Playback.release(audio);
        audio.replaceWith(media);
        releaseAudio();
        audio = media; audioSource = source;
        loadedAudio = file.url; loadedVersion = version(file);
        bindAudio();
    }
    async function prepareAudio(file, token) {
        if (locked || !file?.url || hasAudio(file)) return;
        const source = await window.Vz2Downloads.source(file);
        if (token !== playSerial) { source.release(); return; }
        audioSource?.release();
        audioSource = source;
        loadedAudio = file.url;
        loadedVersion = version(file);
        audio.src = source.url;
        audio.load();
        updatePlaySource();
    }
    async function chooseRow(value, activate = false) {
        const serial = supersedeOpen(), seq = window.Vz2Playback.sequence();
        const file = value.recording.kind === 'single' && value.recording.files[0];
        let staged;
        try {
            if (selection && String(selection.recording_id) !== String(value.recording_id)) {
                if (loadedAudio && file?.url && !hasAudio(file)) {
                    const choice = sourceActions.get(String(value.recording_id));
                    if (choice) await Source.validate(choice, openRequest.signal);
                    else await Source?.checkPhysical(file, value.recording_id, openRequest.signal);
                    if (serial !== openSerial) return;
                    staged = await stage(file, openRequest.signal);
                }
                if (serial !== openSerial || !await window.Vz2TimestampEditor.leaveSource(adapter) || serial !== openSerial) return;
                remember();
                if (staged) { install(staged, file); staged = null; }
            }
            if (locked || serial !== openSerial) return;
            select(value, false, !activate);
            if (activate && file?.url && seq === window.Vz2Playback.sequence()) void play(true);
        } catch (e) {
            if (serial === openSerial) status(e.message, true);
        } finally {
            staged?.release();
            if (serial === openSerial && selection) {
                panel.select(selection.recording_id, selection.segment.id, false);
                panel.setPlayhead(selection.recording_id, cursor());
            }
        }
    }
    function select(value, refresh = false, keepPlayback = false) {
        if (!refresh) {
            if (String(selection?.recording_id) !== String(value.recording_id)) {
                $('segments-loop').checked = false;
                if (scale === 'fit') panel.restoreViewport(memory(value.recording)?.view || full);
            }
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
        $('segments-mode').textContent = value.wholePlayback ? 'Celá nahrávka' : s.end_ms == null ? 'Od značky' : 'Vybraný úsek';
        $('segments-restart').hidden = !file?.url || s.kind === 'recording' || s.end_ms == null;
        $('segments-loop').disabled = s.end_ms === null || !!value.wholePlayback; if (s.end_ms === null || value.wholePlayback) $('segments-loop').checked = false;
        const params = new URLSearchParams({ v: '2', recording_id: r.id, view: r.kind === 'multitrack' ? 'mixer' : 'looper', time_ms: Math.round(time) });
        if (r.collection_id != null) params.set('collection_id', r.collection_id);
        if (workspace && r.kind === 'single') params.set('workspace', 'segments');
        $('segments-open').href = 'index.php?' + params;
        if (share?.available && r.kind === 'single' && file?.url && file.sha256) {
            $('segments-open').href = share.encode({...share.physical(r.id,file),
                target:'time',page:'index.php',view:'looper',time_ms:Math.round(time)},true);
        }
        if (share?.available && r.kind === 'multitrack' && r.files.some(f => f.url)) {
            share.manifest(r.files).then(manifest_sha256 => {
                if (selection !== value) return;
                $('segments-open').href = share.encode({target:'mixer',page:'index.php',view:'mixer',
                    recording_id:r.id,manifest_sha256,time_ms:Math.round(time)},true);
            }).catch(() => {});
        }
        $('segments-open').classList.toggle('action-looper', r.kind === 'single');
        $('segments-open').textContent = r.kind === 'multitrack' ? 'Otevřít v mixéru' : 'Otevřít v editoru';
        audioStatus(r.kind === 'multitrack' ? 'Vícestopou nahrávku přehrajete v mixéru.' : file?.url ? loadedAudio ? 'Připraveno k přehrávání od vybrané značky.' : 'Audio se načte až po spuštění přehrávání.' : 'Audio není dostupné; značky zůstávají zobrazené.');
        $('segments-edit').textContent = s.kind === 'note' ? 'Upravit poznámku' : 'Upravit úsek';
        const permit = window.Vz2Controls.permit;
        permit($('segments-edit'), s.can_edit);
        permit($('segments-finish'), s.can_edit);
        $('segments-edit').hidden = !['take', 'passage', 'note'].includes(s.kind);
        $('segments-finish').hidden = $('segments-edit').hidden || s.kind === 'note' || s.end_ms !== null;
        $('segments-delete').hidden = $('segments-edit').hidden;
        permit($('segments-delete'), s.can_delete);
        for (const key of ['take','passage','note']) {
            const control = $('segments-new-' + key);
            control.hidden = false;
            permit(control, r.can_create ?? window.VZ2.write);
        }
        if (!refresh) {
            panel.setPlayhead(r.id, time);
            panel.select(r.id, s.id, false);
        }
    }
    function seekPosition(value) {
        const { recording_id, recording, time_ms, segment_id } = value;
        if (String(selection?.recording_id) !== String(recording_id)) {
            const item = segment_id && M.build(recording, catalog).segments.find(s => s.id === segment_id);
            void chooseRow({recording_id, recording, segment:item || M.wholeRecording(recording.duration_ms), time_ms, wholePlayback:!item});
            return;
        }
        const segment = selection?.segment;
        if (!segment || !segment_id && (time_ms < segment.start_ms || segment.end_ms != null && time_ms >= segment.end_ms)) {
            select({ recording_id, recording, segment: M.wholeRecording(recording.duration_ms), wholePlayback:true }, false, true);
        }
        selection.time_ms = time_ms;
        if (!selection.wholePlayback && segment?.end_ms != null && time_ms >= segment.start_ms && time_ms < segment.end_ms &&
            !audio.paused && window.Vz2TimestampPlayback.state()?.adapter !== adapter) {
            void play(true);
        }
        if (hasAudio(selectedFile()) && audio.readyState > 0) audio.currentTime = time_ms / 1000;
        panel.setPlayhead(recording_id, time_ms);
        updateTransport();
    }
    let sending;
    const openEditor = workspace ? job => window.Vz2App.receivePlay(job) : window.Vz2LocalPlayer?.editorBridge(text => status(text));
    $('segments-open').addEventListener('click', async event => {
        if (!openEditor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !selectedFile()?.url) return;
        event.preventDefault(); event.stopPropagation();
        sending?.abort();
        const controller = sending = new AbortController();
        const current = selection, file = selectedFile(), seq = window.Vz2Playback.sequence(), serial = openSerial;
        const valid = () => !locked && !controller.signal.aborted && serial === openSerial &&
            current.recording_id === selection?.recording_id && current.segment.id === selection.segment.id &&
            version(selectedFile()) === version(file) && seq === window.Vz2Playback.sequence() && !workspace?.hidden;
        try {
            const ok = await openEditor({ document, valid, signal:controller.signal, position:cursor,
                physical:{id:String(current.recording_id), file, userId:window.VZ2.userId, prefix:window.VZ2.cachePrefix,
                    marker:current.segment.kind === 'recording' ? null : current.segment.id} });
            if (ok && valid()) { stop(); status('Nahrávka je otevřená v editoru.'); }
        } catch(e) { if (valid()) status(e.message,true); }
    });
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
    function atBoundary() {
        updateTransport();
        if (selection && hasAudio(selectedFile()) && audio.readyState > 0) panel.setPlayhead(selection.recording_id, audio.currentTime * 1000);
    }
    function tick() { atBoundary(); if (!audio.paused) animation = requestAnimationFrame(tick); }
    async function validateSelected(file) {
        const choice = sourceActions.get(String(selection?.recording_id));
        if (locked) throw Error('Přihlášení vypršelo.');
        playRequest?.abort();
        const request = new AbortController();
        playRequest = request;
        if (choice && version(choice.file) === version(file)) {
            try { await Source.validate(choice, request.signal); }
            catch (e) {
                if (Source.isRevoked(choice) && !request.signal.aborted) {
                    deny(file);
                    audioStatus(e.message, true);
                }
                throw e;
            }
        } else if (Source) {
            await Source.checkPhysical(file, selection.recording_id, request.signal);
        }
    }
    async function verifyLoadedAudio() {
        accessProbe?.abort();
        const file = selectedFile();
        if (locked || !Source || !file || !hasAudio(file) || playRequest && !playRequest.signal.aborted && !audio.readyState) return;
        const probe = accessProbe = new AbortController();
        try {
            await Source.checkPhysical(file, selection.recording_id, probe.signal);
        } catch (e) {
            if (!probe.signal.aborted && hasAudio(file)) status(e.message,true);
        } finally {
            if (accessProbe === probe) accessProbe = null;
        }
    }
    window.addEventListener('online', verifyLoadedAudio);
    // The index already checks the catalogue for all mounted players on pageshow.
    if (!workspace) window.addEventListener('pageshow', event => {
        if (event.persisted) void verifyLoadedAudio();
    });
    function cursor() {
        return hasAudio(selectedFile()) && audio.readyState && !audio.error ? Math.round(audio.currentTime * 1000)
            : selection?.time_ms ?? selection?.segment.start_ms ?? 0;
    }
    async function play(restart = false) {
        if (!selection || !selectedFile()?.url) return;
        const transport = window.Vz2Playback.forMedia(audio);
        if (transport.current() && !restart) { stop(); return; }
        const at = restart ? selection.time_ms ?? selection.segment.start_ms : cursor();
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
                const {start_ms, end_ms} = value.segment;
                const position = at >= start_ms && (end_ms == null || at < end_ms) ? at : start_ms;
                await window.Vz2TimestampPlayback.play(adapter, { ...value.segment, recording_id: value.recording_id }, {
                    position, ticket, repeat: $('segments-loop').checked, onError: text => { audioStatus(text, true); }
                });
                if (token !== playSerial || !ticket.current()) return;

            }
            if (token !== playSerial || !ticket.current()) return;
            audioStatus((value.wholePlayback || value.segment.end_ms === null
                ? 'Přehrávání od vybrané značky.' : 'Přehrávání vybraného úseku.') +
                (audioSource?.local ? ' Ze zařízení.' : ' Ze sítě.'));
        } catch (e) {
            if (token === playSerial && ticket.current()) {
                transport.pause();
                audioStatus('Audio nelze přehrát. ' + e.message, true);
            }
        }
    }
    function bindAudio() {
        const bound = audio;
        bound.addEventListener('play', () => { if (bound !== audio) return; $('segments-play').textContent = '❚❚ Pozastavit'; cancelAnimationFrame(animation); animation = requestAnimationFrame(tick); });

        bound.addEventListener('pause', () => { if (bound !== audio) return; $('segments-play').textContent = playLabel(); cancelAnimationFrame(animation); });
        bound.addEventListener('timeupdate', atBoundary); bound.addEventListener('ended', atBoundary);
        bound.addEventListener('loadedmetadata', () => {
            if (bound !== audio) return;
            if (selection && hasAudio(selectedFile())) {
                audio.currentTime = Math.min((selection.time_ms ?? selection.segment.start_ms) / 1000, Number.isFinite(audio.duration) ? audio.duration : Infinity);
                if (selection.wholePlayback && audio.paused) audioStatus('Připraveno k přehrávání od vybrané značky.');
            }
            atBoundary();
        });
        bound.addEventListener('error', () => { if (bound !== audio) return; audioStatus('Audio se nepodařilo načíst. Zkuste ho otevřít v přehrávači.', true); });
    }
    const playLabel = () => selection?.wholePlayback ? '▶ Přehrát od značky' : '▶ Přehrát úsek';
    bindAudio();
    $('segments-play').onclick = () => play();
    $('segments-restart').onclick = () => {
        if (!selection) return;
        selection.wholePlayback = false;
        selection.time_ms = selection.segment.start_ms;
        select(selection);
        void play(true);
    };
    function openLinkedSegment(refreshOnMissing = false) {
        if (workspace?.hidden || !catalog) return false;
        const params = new URLSearchParams(location.search);
        const segmentId = params.get('segment_id'), recordingId = params.get('recording_id');
        if (!segmentId || !recordingId) return false;
        const recording = available().find(r => String(r.id) === recordingId);
        if (recording) {
            selectedIds.add(recordingId);
            render();
            if (panel.select(recordingId, segmentId)) {
                const rawTime = params.get('time_ms');
                if (rawTime && /^\d{1,9}$/.test(rawTime)) {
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
    function mountPicker() {
        if (sourceHost && !sourcePicker) sourcePicker = Source.mount(sourceHost, openFromPlays, addFromPlays);
    }
    function applyCatalog(data) {
        const byId = new Map(data.recordings.map(r => [String(r.id),r]));
        for (const old of available()) window.Vz2Segments.checkRecording(old, byId.get(String(old.id)));
        catalog = data;
        collections = new Map(data.collections.map(c => [String(c.id), c]));
        const rows = available();
        for (const r of rows) {
            const id = String(r.id);
            for (const file of r.files) if (file.url) window.Vz2Downloads.allow(file);
            if (opened.has(id)) opened.set(id, r);
        }
        loadCollectionChoices(rows);
        return rows;
    }
    async function load() {
        mountPicker();
        const serial = ++loadSerial, openingAtStart = openSerial;
        $('segments-reload').disabled = true;
        status('Načítám nahrávky…');
        try {
            const data = await get('php/ajax/vz2.php?action=catalog');
            if (locked || serial !== loadSerial || openingAtStart !== openSerial) return;
            const initial = !catalog;
            remember();
            const rows = applyCatalog(data);
            selectedIds = new Set([...selectedIds].filter(id => rows.some(r => String(r.id) === id)));
            if (initial) {
                const requested = new URLSearchParams(location.search).get('recording_id');
                if (rows.some(r => String(r.id) === requested)) selectedIds.add(requested);
            }
            if (selection) {
                const row = rows.find(r => String(r.id) === String(selection.recording_id));
                if (!row || !memory(row)) clearSelection();
                else select(restored(row), true);
            }
            status('');
            if (!initial || !openLinkedSegment()) render();
        } catch (e) { if (serial === loadSerial) status(e.message + (catalog ? ' Zobrazená data jsou z předchozího načtení.' : ' Zkuste Obnovit data.'), true); }
        finally { if (serial === loadSerial) $('segments-reload').disabled = false; }
    }
    async function replaceRows(count) {
        const serial = supersedeOpen();
        try {
            const data = count && await get('php/ajax/vz2.php?action=catalog');
            if (locked || serial !== openSerial || !await window.Vz2TimestampEditor.leaveSource(adapter) || serial !== openSerial) return;
            clearSelection();
            selectedIds.clear(); pickedPlays.clear();
            if (data) {
                const rows = applyCatalog(data);
                const clips = new Set((data.recording_links || []).map(x => String(x.clip_recording_id)));
                // Same chronology as vz2_plays_group_data, independent of file order.
                const recent = data.collections.filter(c => c.kind === 'rehearsal' && c.lifecycle === 'active')
                    .sort(window.Vz2PlaysModel.newestRehearsal).slice(0,count);
                for (const c of recent) for (const r of rows) {
                    if (String(r.collection_id) === String(c.id) && r.kind === 'single' && !clips.has(String(r.id))) selectedIds.add(String(r.id));
                }
            }
            status(count && !selectedIds.size ? 'Ve vybraných zkouškách nejsou původní nahrávky.' : '');
            render();
            if (count) closePicker();
        } catch(e) { if (serial === openSerial) status(e.message,true); }
    }
    function closePicker() {
        if (!matchMedia('(max-width: 767px)').matches) return;
        const drawer = $('segments-settings-drawer');
        if (drawer?.open) drawer.close();
        if (workspace) window.Vz2Layout?.closeCatalog();
    }
    for (const count of [1,5,10]) {
        const button = make('button', count === 1 ? 'Poslední zkouška' : 'Posledních ' + count + ' zkoušek');
        button.type = 'button'; button.dataset.recent = count;
        button.onclick = () => replaceRows(count);
        $('segments-empty').append(button);
    }
    $('segments-toggle-picker').onclick = e => {
        const pane = $('segments-recordings-pane');
        pane.hidden = !pane.hidden;
        e.currentTarget.setAttribute('aria-expanded', String(!pane.hidden));
    };
    $('segments-clear').onclick = () => replaceRows(0);
    $('segments-sources').ontoggle = () => {
        if ($('segments-sources').open && !catalog?.recordings) void load();
    };
    $('segments-reload').onclick = async () => {
        const id = selection?.recording_id;
        const refresh = id == null || !sourceHost ? null : store.reload(id).catch(error => status(error.message,true));
        await Promise.all([sourcePicker?.reload(), refresh, catalog?.recordings || workspace ? load() : null]);
    };
    for (const key of ['compact', 'labels', 'takes', 'passages', 'notes']) $('segments-' + key).onchange = render;
    $('segments-scale').onchange = () => {
        remember();
        scale = $('segments-scale').value;
        panel.restoreViewport(scale === 'shared' ? sharedView : selection && memory(selection.recording)?.view || full);
        render();
    };
    $('segments-wave').onchange = render;
    {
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
        $('segments-select-none').onclick = () => replaceRows(0);
    }
    document.addEventListener('vz2:timestamps-updated', e => {
        const r = available().find(item => String(item.id) === String(e.detail.recording_id));
        if (!r) return;
        adoptTimestamps(r, e.detail);
        if (!selectedIds.has(String(r.id))) return;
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
        privateSelection:true,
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
        play: () => window.Vz2Playback.play(audio, () => validateSelected(selectedFile())),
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
            draft: { time_ms: finish && hasAudio(selectedFile()) ? adapter.currentTimeMs() : existing ? selection.segment.start_ms : cursor,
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
    window.addEventListener('pagehide', event => {
        accessProbe?.abort();
        supersedeOpen();
        stop();
        if (!event.persisted) {
            sourcePicker?.destroy();
            unwatchPlay?.();
            catalogDots.splice(0).forEach(release => release());
            waveVersions.clear();
            panel.destroy();
            releaseAudio();
        }
    });
    document.addEventListener('vz2:timestamps-saved', () => sourcePicker?.changed());
    if (workspace) {
        document.addEventListener('vz2:segments-open-looper', stop);
        document.addEventListener('vz2:segments-route', () => openLinkedSegment(true));
        document.addEventListener('vz2:workspace-changed', e => {
            if (e.detail.workspace === 'segments') {
                mountPicker();
                if (!catalog && !$('segments-reload').disabled) void load();
            } else {
                supersedeOpen(); sending?.abort();
                if (collectionDialog.open) collectionDialog.close();
                if (!audio.paused || selection) stop();
            }
        });
        if (!workspace.hidden) void load();
    } else {
        catalog = { collections:[] };
        status('');
        render();
        mountPicker();
        const params = new URLSearchParams(location.search);
        if (!share?.hasVersion() && params.get('recording_id')) void loadDirect(params);
    }
    if (share?.available) {
        $('segments-open').after(share.button(() => {
            if (!selection) return;
            const {recording,segment} = selection;
            const file = selectedFile();
            const medium = {target:'segments',recording_id:recording.id,workspace:workspace ? 'segments' : undefined,
                file_id:file?.url && file.sha256 ? file.id : undefined,sha256:file?.url ? file.sha256 : undefined};
            const marker = /^t[1-9]\d*$/.test(segment.id) ? segment.id : 'recording';
            const choices = [{label:'Celá nahrávka',target:{...medium,segment_id:'recording',time_ms:medium.file_id ? 0 : undefined}}];
            if (marker !== 'recording') choices.push({label:'Konkrétní úsek',target:{...medium,segment_id:marker}});
            if (medium.file_id) choices.push({label:'Aktuální čas',target:{...medium,segment_id:marker,time_ms:Math.round(cursor())}});
            share.present(choices);
        }));
        share.register(['segments'],{
            async resolve(link, signal) {
                const data = await share.read('php/ajax/vz2.php?action=catalog',signal);
                const row = data.recordings.find(r => r.lifecycle === 'active' && r.id === link.recording_id);
                const collection = row && data.collections.find(c => c.id === row.collection_id &&
                    (c.lifecycle === 'active' || c.kind === 'song' && c.lifecycle === 'archived'));
                if (!collection || !row || link.file_id && !share.matches(link,row.id,row.files[0])) throw share.unavailable();
                const list = await store.load(row.id);
                signal.throwIfAborted();
                const marker = link.segment_id === 'recording' ? null :
                    window.Vz2TimestampModel.items(list).find(item => item.id === link.segment_id);
                if (link.segment_id !== 'recording' && !marker) throw Object.assign(share.unavailable(),{
                    fallback:{target:'segments',workspace:link.workspace,recording_id:row.id,segment_id:'recording'},
                    warning:'Značka už není dostupná. Můžete otevřít celou nahrávku.'
                });
                const at = link.time_ms ?? marker?.start_ms ?? 0;
                if (list.duration_ms != null && at > list.duration_ms) throw share.unavailable();
                return {data,row,collection,list,marker,at};
            },
            async apply(link,plan,job) {
                if (workspace && !await window.Vz2App.activateShared({workspace:'segments'},job.live)) return false;
                if (!job.live()) return false;
                const {data,row,collection,list,marker,at} = plan;
                if (!catalog?.recordings) { applyCatalog(data); mountPicker(); }
                const serial = supersedeOpen();
                const success = await openRecording(row,{serial,collection,list,start:at,
                    focused:marker ? {id:marker.timestamp_id} : null,shared:job});
                if (success && job.live()) {
                    $('segments-selected-title').tabIndex = -1;
                    $('segments-selected-title').focus();
                }
                return success;
            }
        });
    }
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
