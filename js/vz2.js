(function () {
    'use strict';
    const cfg = window.VZ2;
    const share = window.Vz2Share;
    let sharedEntry = !!share?.hasVersion();
    let qs = new URLSearchParams(sharedEntry ? '' : location.search);
    let data, selected, kind = 'song', edit, move, mixerId = null;
    let navigationSerial = 0, catalogSerial = 0, mixerSeek = null;
    let renderedCollection, renderedData;
    const collectionMemory = { song: null, rehearsal: null };
    try { const saved = JSON.parse(localStorage.getItem(cfg.cachePrefix + 'workspaces:collections')); for (const k of Object.keys(collectionMemory)) if (saved?.[k] != null) collectionMemory[k] = String(saved[k]); } catch (_) { /* First visit / private storage. */ }
    const surfaceMemory = new Map(), catalogMemory = { song: { scroll: 0 }, rehearsal: { scroll: 0 } };
    const catalogWatches = [];
    // Disclosure state lives only in this document; a reload always starts collapsed.
    const expandedRecordings = new Set();
    const expandedLinkedRecordings = new Set();
    const expandedAttachments = new Set();
    let mixerNotes;
    const $ = id => document.getElementById(id);
    const mixerPanel = $('mixer-panel');
    function node(tag, text, cls) {
        const n = document.createElement(tag);
        if (text !== undefined) n.textContent = text;
        if (cls) n.className = cls;
        return n;
    }
    const permissions = window.Vz2Controls;
    permissions.permit($('create-collection-open'), cfg.canCreate);
    permissions.permit($('upload-open'), cfg.canUpload);
    function button(text, fn, cls) {
        const b = node('button', text, cls); b.type = 'button';
        b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } catch (e) { message(e.message, true); } finally { b.disabled = false; } });
        return b;
    }
    function recordingIconButton(label, icon, fn, cls = '') {
        const b = button('', fn, 'recording-icon-button ' + cls);
        const symbol = window.Vz2Audio.icon(icon);
        b.append(symbol); b.setAttribute('aria-label', label); b.title = label;
        return b;
    }
    function message(text, error = false) {
        window.Vz2Notices.show($('message'), text, error ? 'error' : 'success', $('workspace-frame'));
    }
    let locked = false;
    function revokeSession() {
        if (locked) return;
        locked = true;
        indexRecordings.destroy();
        ++catalogSerial; ++navigationSerial;
        window.Vz2Playback.revoke();
        window.Vz2Downloads.revoke();
        window.Vz2CarMode?.close();
        stopMixer();
        window.Vz2Player.closeLooper();
        catalogWatches.splice(0).forEach(release => release());
        document.querySelectorAll('audio').forEach(audio => {
            audio.pause(); audio.removeAttribute('src'); audio.load();
        });
        document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
        $('app-shell').hidden = true;
        $('topbar').hidden = true;
        const alert = node('dialog');
        alert.append(node('p', 'Přístup vypršel nebo se změnil účet. Obnovte stránku a přihlaste se.'));
        const link = node('a', 'Obnovit stránku'); link.href = 'index.php?v=2';
        alert.append(link);
        alert.oncancel = event => event.preventDefault();
        document.body.append(alert); alert.showModal();
        data = null;
    }
    document.addEventListener('vz2:session-revoked', revokeSession);
    async function api(fields, action = 'catalog', signal) {
        const response = await fetch('php/ajax/vz2.php' + (fields ? '' : '?action=' + action), {
            method: fields ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
            signal,
            headers: fields ? { 'Content-Type': 'application/json', 'X-CSRF-Token': cfg.csrf } : {},
            body: fields ? JSON.stringify(fields) : undefined
        });
        if (response.status === 401 || !fields && action === 'catalog' && response.status === 403) revokeSession();
        let result;
        try { result = await response.json(); } catch (_) { throw new Error('Server nevrátil platnou odpověď. Obnovte přihlášení.'); }
        if (result.userId != null && result.userId !== cfg.userId) revokeSession();
        if (locked) throw Error('Přístup vypršel.');
        if (!response.ok || !result.ok) { const e = new Error(result.error || 'Požadavek selhal.'); e.status = response.status; throw e; }
        return result;
    }
    function key() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); }
    function time(ms) { return window.Vz2Timestamps.format(ms); }
    function fileName(file) {
        const name = file?.title || file?.display_name || file?.original_name || '';
        const extension = file?.format || /\.([^.]+)$/.exec(file?.original_name || file?.display_name || '')?.[1];
        return name && extension && !name.toLowerCase().endsWith('.' + extension.toLowerCase()) ? name + '.' + extension : name;
    }
    function recordingName(recording) {
        const names = recording.files.map(fileName).filter(Boolean);
        if (recording.kind === 'single') return names[0] || recording.title || 'Nahrávka';
        if (!names.length) return recording.title || 'Vícestopá nahrávka';
        return names.length === 1 ? names[0] : names[0] + ' +' + (names.length - 1);
    }
    const mixList = $('mixer-list'), mix = window.MultitrackApp;
    const availableMix = r => r.kind === 'multitrack' && r.lifecycle === 'active' && r.files.some(f => f.url);
    const signature = r => JSON.stringify(r?.files.map(f => [String(f.id), f.sha256, Number(f.byte_size), !!f.url]));
    let mixRequest = 0, mixVersion, previousFocus;
    const channels = $('mt-tracks');
    const nameDialog = $('track-name-dialog');
    channels.addEventListener('click', event => {
        const label = event.target.closest('button.mt-channel-name');
        if (!label) return;
        nameDialog.querySelector('p').textContent = label.title;
        nameDialog.showModal();
    });
    let labelLayout;
    function fitNames() {
        const labels = [...channels.querySelectorAll('button.mt-channel-name')];
        const first = labels[0];
        if (!first?.clientWidth) return;
        const key = [first.clientWidth, first.clientHeight, labels.length, getComputedStyle(first).font].join(':');
        if (labelLayout?.first === first && labelLayout.key === key) return;
        labelLayout = {first, key};
        // Measure with the live font, writing direction, wrapping and offline dot.
        const probe = first.cloneNode(true);
        probe.classList.add('measure-label');
        probe.style.width = first.clientWidth + 'px';
        probe.style.height = first.clientHeight + 'px';
        probe.setAttribute('aria-hidden', 'true');
        first.after(probe);
        const names = labels.map(label => label.dataset.name);
        const text = window.Vz2TrackLabels(names, candidate => {
            probe.lastChild.nodeValue = candidate;
            return probe.scrollWidth <= probe.clientWidth && probe.scrollHeight <= probe.clientHeight;
        });
        probe.remove();
        labels.forEach((label, i) => { label.lastChild.nodeValue = text[i]; });
    }
    function fitChannels() {
        const count = channels.childElementCount;
        const width = channels.clientWidth;
        if (!count) labelLayout = null;
        if (!width || !count) return;
        // Standard channels need two adjacent buttons. Compact channels stack them.
        const compact = width < count * 102 - 6;
        channels.classList.toggle('compact', compact);
        channels.style.setProperty('--channel-width', compact
            ? Math.max(40, Math.floor((width + 2) / count) - 2) + 'px' : '96px');
        fitNames();
    }
    document.fonts.ready.then(() => { labelLayout = null; fitChannels(); });
    new ResizeObserver(fitChannels).observe(channels);
    new MutationObserver(fitChannels).observe(channels, { childList: true });
    function showMixerConsole(ready) {
        if (ready || locked) releaseMixList();
        $('mixer-library').hidden = ready;
        $('mixer-console').hidden = !ready;
        const toggle = $('mixer-close');
        toggle.hidden = !ready && !mixVersion;
        toggle.textContent = ready ? 'Výběr' : 'Zpět do mixu';
        toggle.title = ready ? 'Vybrat nahrávku' : 'Zavřít výběr a vrátit se k načtené nahrávce';
        toggle.setAttribute('aria-expanded', String(!ready));
        $('mixer-options').open = false;
        mixerPanel.scrollTop = 0;
    }
    const mixWatches = [];
    function releaseMixList() {
        mixWatches.splice(0).forEach(release => release());
        mixList.replaceChildren();
    }
    function mixName(recording) {
        return recording.title?.trim() || recordingName(recording);
    }
    function mixSize(files) {
        if (files.some(f => f.byte_size == null || !Number.isFinite(Number(f.byte_size)))) return 'Velikost neznámá';
        const bytes = files.reduce((total, f) => total + Number(f.byte_size), 0);
        const unit = bytes >= 1048576 ? 1048576 : bytes >= 1024 ? 1024 : 1;
        return (bytes / unit).toLocaleString('cs', { maximumFractionDigits: 2 }) +
            (unit === 1 ? ' B' : unit === 1024 ? ' kB' : ' MB');
    }
    function mixTasks() {
        return new Map(window.Vz2Downloads.snapshot().map(task => [task.key, task]));
    }
    function mixRow(recording) {
        const D = window.Vz2Downloads, files = recording.files;
        const row = node('li'), title = mixName(recording);
        const info = node('div', undefined, 'mix-info');
        const collection = data.collections.find(c => String(c.id) === String(recording.collection_id));
        const source = collection && (collection.kind === 'rehearsal' ? 'Zkouška' : 'Skladba') + ' · ' + collection.title;
        const details = [source, recording.author, recording.duration_ms > 0 && time(recording.duration_ms)].filter(Boolean);
        const dot = node('span', undefined, 'device-audio-dot');
        dot.setAttribute('aria-hidden', 'true');
        const name = node('strong', title);
        name.prepend(dot);
        const status = node('span');
        const stats = node('small', 'Souborů: ' + files.length + ' · ' + mixSize(files) + ' · ');
        stats.append(status);
        info.append(name, node('small', details.join(' · ')), stats);
        const open = button('Otevřít', () => openMix(recording), 'mix-open');
        open.dataset.mixId = recording.id;
        open.setAttribute('aria-label', 'Otevřít v Mixéru: ' + title);
        const keep = node('button', undefined, 'mix-keep');
        keep.type = 'button';
        const label = node('span');
        keep.append(window.Vz2Audio.icon('wifi-off'), label);
        const error = node('small', '', 'error');
        error.setAttribute('role', 'status');
        info.append(error);
        const removeLabel = 'Odebrat ze zařízení';
        const remove = button(removeLabel, removeStored, 'mix-remove');
        remove.setAttribute('aria-label', removeLabel + ': ' + title);
        remove.hidden = true;
        const actions = node('div', undefined, 'mix-storage');
        actions.append(keep, remove);
        row.append(info, open, actions);
        mixList.append(row);

        const playable = files.filter(f => f.url && f.sha256);
        const keys = playable.map(D.key);
        const stored = new Set(), checked = new Set(), unreadable = new Set();
        let pending = [], removing = false, removalError = '';
        async function removeStored() {
            if (removing || pending.length || !stored.size ||
                !confirm('Odebrat místní kopie „' + title + '“ ze zařízení? Nebudou dostupné offline ani v ostatních částech Zkušebny. Na serveru zůstanou.')) return;
            removing = true;
            removalError = '';
            update(mixTasks());
            try {
                for (const key of [...stored]) await D.removeKey(key);
            } catch (e) {
                removalError = 'Odebrání se nezdařilo. ' + e.message;
            } finally {
                removing = false;
                update(mixTasks());
            }
        }
        function update(tasks) {
            const active = keys.map(key => tasks.get(key)).filter(t =>
                t && ['queued','checking','downloading','saving'].includes(t.state));
            pending = active.map(t => t.key);
            const complete = stored.size === files.length;
            const checking = checked.size < playable.length;
            const partial = stored.size > 0 && !complete;
            name.dataset.deviceSource = complete ? 'offline' : 'web';
            dot.dataset.partial = String(partial);
            dot.hidden = checking || unreadable.size > 0;
            status.textContent = unreadable.size ? 'Úložiště nelze ověřit' : checking ? 'Ověřuji…' :
                complete ? 'V zařízení' : partial ? 'Částečně v zařízení (' + stored.size + '/' + files.length + ')' : 'Online';
            const current = active.find(t => t.state === 'downloading');
            const progress = current?.progress == null ? 'Ukládám…' : current.progress + ' %';
            label.textContent = pending.length ? progress + ' ×' : complete ? 'V zařízení' :
                stored.size === playable.length && !checking ? 'Další stopy nedostupné' :
                partial ? 'Doplnit do zařízení' : 'Podržet v zařízení';
            remove.hidden = !stored.size || !!pending.length;
            remove.disabled = removing;
            keep.hidden = complete && !pending.length;
            keep.disabled = removing || !pending.length && (checking || !!unreadable.size || stored.size === playable.length);
            keep.title = pending.length ? 'Zrušit stahování' : label.textContent;
            keep.setAttribute('aria-label', keep.title + ': ' + title);
            const failed = keys.map(key => tasks.get(key)).find(t => t && !stored.has(t.key) &&
                ['failed','cancelled','interrupted'].includes(t.state));
            error.textContent = removalError || (failed ? failed.state === 'cancelled' ? 'Stažení zrušeno.' : failed.error : '');
        }
        keep.onclick = async () => {
            removalError = '';
            if (pending.length) return Promise.all(pending.map(key => D.cancel(key)));
            keep.disabled = true;
            try {
                const missing = playable.filter(f => !stored.has(D.key(f)));
                await Promise.all(missing.map(f => D.enqueue(f)));
            } catch (e) {
                if (e.name !== 'AbortError') error.textContent = e.message;
            } finally { update(mixTasks()); }
        };
        for (const file of playable) {
            const key = D.key(file);
            const changed = (saved, failed) => {
                checked.add(key);
                if (saved) stored.add(key); else stored.delete(key);
                if (failed) unreadable.add(key); else unreadable.delete(key);
                update(mixTasks());
            };
            mixWatches.push(D.watch(file, row, saved => changed(saved, false), () => changed(false, true)));
        }
        return update;
    }
    function populateMixes() {
        releaseMixList();
        if (locked || mixerPanel.hidden || $('mixer-library').hidden) return;
        const last = String(mix.lastId());
        const recordings = data.recordings.filter(availableMix);
        const index = recordings.findIndex(r => String(r.id) === last);
        if (index > 0) recordings.unshift(...recordings.splice(index, 1));
        const updates = recordings.map(mixRow);
        if (!updates.length) mixList.append(node('li', 'Žádná dostupná vícestopá nahrávka.'));
        const refresh = () => {
            const tasks = mixTasks();
            updates.forEach(update => update(tasks));
        };
        mixWatches.push(window.Vz2Downloads.subscribe(refresh));
        refresh();
    }
    function enterMixer() {
        window.Vz2ListOrder.cancel();
        if (!data || locked) return;
        if (mixerPanel.hidden) {
            previousFocus = document.activeElement;
            window.Vz2Playback.pauseActive();
            window.Vz2Layout.closeCatalog();
            document.querySelector('.shell-menu').open = false;
            document.body.classList.add('mix-workspace');
            window.Vz2Layout.syncNavigation();
            mixerPanel.hidden = false;
        }
        if (!mixList.childElementCount) populateMixes();
        $('mixer-back').focus();
    }
    function returnToMix() {
        ++mixRequest;
        mix.cancelCandidate();
        mixerSeek = null;
        showMixerConsole(true);
        window.Vz2Notices.show($('mt-notice'), '');
        $('mixer-close').focus({preventScroll:true});
    }
    function leaveMixer() {
        if (mixVersion && !$('mixer-library').hidden) returnToMix();
        mix.pause();
        releaseMixList();
        mixerPanel.hidden = true;
        document.body.classList.remove('mix-workspace');
        window.Vz2Layout.syncNavigation();
        previousFocus?.focus?.({preventScroll:true});
        window.dispatchEvent(new Event('resize'));
    }
    async function openMix(recording, milliseconds, shared) {
        if (locked || !availableMix(recording)) { message('Sada není dostupná.', true); return false; }
        const id = String(recording.id), version = signature(recording);
        const serial = ++mixRequest;
        mix.cancelCandidate();
        const seconds = milliseconds == null ? null : Math.max(0, Number(milliseconds) / 1000);
        const same = mixerId === id && version === mixVersion && mix.getState()?.phase === 'ready';
        const permit = same && !shared ? () => true : await window.Vz2TimestampEditor.permit(mixerNotes);
        if (!permit || serial !== mixRequest || shared && !shared.live()) return false;
        if (shared && same && seconds != null && seconds > mix.getState().duration) throw share.unavailable();
        enterMixer();
        if (same) {
            if (!$('mixer-library').hidden) returnToMix();
            if (shared) mix.pause();
            if (Number.isFinite(seconds)) { window.Vz2TimestampPlayback.clear(mixerNotes); mix.seek(seconds); }
            return true;
        }
        const valid = () => !locked && (!shared || shared.live()) && serial === mixRequest && permit() && data?.recordings.some(r =>
            String(r.id) === id && availableMix(r) && signature(r) === version);
        try {
            if (!valid()) return false;
            mixerSeek = { id, seconds };
            const matches = tracks => tracks.length === recording.files.length && new Set(tracks.map(t => String(t.fileId))).size === tracks.length && tracks.every(t =>
                recording.files.some(f => String(f.id) === String(t.fileId) && f.sha256 && f.sha256 === t.sha256 &&
                    Number(f.byte_size) === Number(t.byteSize) && !!f.url === !t.unavailable));
            const opened = mix.openCatalog(recording, {valid,
                matches:tracks => matches(tracks) && (!shared || share.manifestText(tracks) === share.manifestText(recording.files)),
                acceptsDuration:shared && seconds != null ? duration => seconds <= duration : null
            });
            if (shared) await opened;
            return true;
        } catch (e) {
            if (serial === mixRequest) { window.Vz2Notices.show($('mt-notice'), e.message, 'error'); }
            return false;
        }
    }
    $('mt-play').addEventListener('click', event => {
        if (!mix.hasPlaybackRequest() && window.Vz2TimestampPlayback.resume(mixerNotes)) event.stopImmediatePropagation();
    }, true);
    for (const id of ['mt-restart','mt-forward','mt-backward','mt-seek']) {
        $(id).addEventListener(id === 'mt-seek' ? 'input' : 'click', () => {
            if (mixerNotes?.loop) window.Vz2TimestampPlayback.clear(mixerNotes);
        }, true);
    }
    $('show-mixer').onclick = () => enterMixer();
    $('mixer-back').onclick = leaveMixer;
    $('mixer-close').onclick = () => {
        if (!$('mixer-library').hidden) return returnToMix();
        showMixerConsole(false);
        populateMixes();
        mixList.querySelector('[data-mix-id="' + mixerId + '"]')?.focus();
    };
    const mixOptions = $('mixer-options');
    $('mt-restart').append(window.Vz2Audio.icon('player-track-prev'));
    $('mt-play').append(window.Vz2Audio.icon('play'), window.Vz2Audio.icon('pause'));
    $('mt-mute').append(window.Vz2Audio.icon('volume'));
    document.addEventListener('click', event => {
        if (mixOptions.open && !mixOptions.contains(event.target)) mixOptions.open = false;
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && !mixerPanel.hidden && mixVersion &&
            !$('mixer-library').hidden && !document.querySelector('dialog[open]')) {
            event.preventDefault();
            returnToMix();
            return;
        }
        if (event.key === 'Escape' && mixOptions.open && !mixerPanel.hidden && !document.querySelector('dialog[open]')) {
            mixOptions.open = false;
            mixOptions.querySelector('summary').focus();
        }
    });
    document.addEventListener('vz2:mix-denied', event => {
        const recording = data?.recordings.find(r => String(r.id) === String(event.detail));
        if (!recording) return;
        for (const file of recording.files) window.Vz2Downloads.revoke(file);
        if (String(recording.id) === mixerId) stopMixer();
    });
    let previousVolume = 100;
    function muteLabel() {
        const muted = Number($('mt-master-volume').value) === 0;
        $('mt-mute').setAttribute('aria-pressed', String(muted));
        $('mt-mute').setAttribute('aria-label', muted ? 'Zapnout zvuk' : 'Ztlumit zvuk');
        $('mt-mute').replaceChildren(window.Vz2Audio.icon(muted ? 'volume-off' : 'volume'));
    }
    $('mt-master-volume').addEventListener('input', muteLabel);
    document.addEventListener('multitrack:ready', () => { previousVolume = 100; muteLabel(); });
    $('mt-mute').onclick = () => {
        const master = $('mt-master-volume'), volume = Number(master.value);
        if (volume) previousVolume = volume;
        master.value = volume ? 0 : previousVolume;
        master.dispatchEvent(new Event('input'));
    };
    function stopMixer() {
        ++mixRequest;
        window.MultitrackApp?.destroy();
        mixerNotes?.destroy(); mixerNotes = null;
        $('mixer-export').disabled = true;
        mixerId = mixVersion = mixerSeek = null;
        $('mixer-context').textContent = $('mixer-context').title = '';
        window.Vz2Notices.show($('mt-notice'), '');
        showMixerConsole(false);
        populateMixes();
    }
    // Keep only an identity in this tab. The player owns the scoped position.
    function currentLooperIdentity() {
        const player = window.Vz2Player, state = player?.getState();
        const row = state && data?.recordings.find(r => String(r.id) === state.id);
        const file = row?.files[0];
        if (!file?.url || !player.sameFile(file)) return null;
        return {id:row.id, user:cfg.userId, prefix:cfg.cachePrefix,
            file:file.id, hash:file.sha256, size:file.byte_size};
    }
    function rememberReceiver(opened) {
        if (opened && !sharedEntry) {
            history.replaceState({...history.state, looper:currentLooperIdentity()}, '');
        }
        return opened;
    }
    function setRoute(params, replace = false) {
        sharedEntry = false;
        share?.cancel();
        const url = new URL('index.php', location.href);
        url.search = new URLSearchParams({ v: '2', ...params });
        if (url.href !== location.href) {
            const looper = !params.recording_id && !params.listen && currentLooperIdentity();
            history[replace ? 'replaceState' : 'pushState'](looper ? {looper} : null, '', url);
        }
        qs = url.searchParams;
    }
    function resolveRoute(params) {
        const auxiliary = window.Vz2Layout.isAuxiliaryWorkspace(params.workspace);
        const target = data?.recordings.find(r => String(r.id) === String(params.recording_id));
        const requestedKind = params.workspace === 'rehearsals' || params.kind === 'rehearsal' ? 'rehearsal' : 'song';
        // Linked rehearsal audio can play while its song folder remains selected.
        const requestedId = (params.keep_collection === '1' && params.collection_id) || target?.collection_id || params.collection_id || collectionMemory[requestedKind];
        const collection = data?.collections.find(c => String(c.id) === String(requestedId) && c.lifecycle === 'active')
            || data?.collections.find(c => c.kind === requestedKind && c.lifecycle === 'active');
        const nextKind = collection?.kind || requestedKind;
        const workspace = auxiliary ? params.workspace : nextKind === 'rehearsal' ? 'rehearsals' : 'songs';
        const looperInSegments = workspace === 'segments' && params.view === 'looper' && target?.kind === 'single';
        const editTimestamps = !!target && workspace === 'rehearsals' && params.view === 'looper' && params.edit_timestamps === '1';
        return { target, collection, kind: nextKind, workspace, auxiliary, looperInSegments, editTimestamps };
    }
    function rememberSurface() {
        if (!['songs', 'rehearsals'].includes(window.Vz2Layout.getWorkspace())) return;
        if (selected != null) surfaceMemory.set(String(selected), Object.fromEntries([...document.querySelectorAll('#content-area .panel-body')].map(host => [host.closest('.panel').dataset.panel, host.scrollTop])));
        catalogMemory[kind].scroll = $('collections').scrollTop;
    }
    async function canNavigate(params) {
        const next = resolveRoute(params);
        if (next.auxiliary && !next.looperInSegments) return true;
        // Opening audio within Úseky keeps the underlying collection and map editor mounted.
        if (next.auxiliary || next.kind !== 'song') return true;
        return window.Vz2SongMap.canLeave(next.collection?.id);
    }
    async function navigate(params) {
        const serial = ++navigationSerial;
        const target = data?.recordings.find(r => String(r.id) === String(params.recording_id));
        if (target?.kind === 'multitrack' && params.view === 'mixer' && params.listen !== '1') return openMix(target, params.time_ms);
        if (!await canNavigate(params) || serial !== navigationSerial) return false;
        rememberSurface();
        setRoute(params); message('');
        if (data) await applyRoute(!!params.recording_id);
        return true;
    }
    async function applyRoute(openRecording = false) {
        const params = Object.fromEntries(qs), next = resolveRoute(params), target = next.target;
        // Non-collection workspaces preserve the mounted song/rehearsal surface.
        if (!next.auxiliary || renderedData === undefined) {
            selected = next.collection?.id; kind = next.kind;
            if (selected != null) collectionMemory[kind] = String(selected);
            try { localStorage.setItem(cfg.cachePrefix + 'workspaces:collections', JSON.stringify(collectionMemory)); } catch (_) { /* Keep memory. */ }
        }
        const route = { workspace: next.workspace, kind };
        if (params.listen === '1' && target?.kind !== 'multitrack') route.listen = '1';
        if (selected != null) route.collection_id = String(selected);
        if (next.workspace === 'segments' && params.recording_id) {
            route.recording_id = params.recording_id;
            if (params.time_ms !== undefined) route.time_ms = params.time_ms;
            if (params.segment_id) {
                route.segment_id = params.segment_id;
                if (params.keep_collection === '1') route.keep_collection = '1';
            }
        }
        const canOpenPlayer = !next.auxiliary || next.looperInSegments;
        if (target && canOpenPlayer) {
            route.recording_id = String(target.id);
            if (params.time_ms !== undefined) route.time_ms = params.time_ms;
            if (params.view) route.view = params.view;
            if (params.keep_collection === '1') route.keep_collection = '1';
            if (next.editTimestamps) route.edit_timestamps = '1';
        }
        if (sharedEntry) qs = new URLSearchParams(route);
        else setRoute(route, true);
        openRecording = openRecording && canOpenPlayer && !route.listen;
        const nextMixer = !next.editTimestamps && openRecording && target?.kind === 'multitrack' && target.lifecycle === 'active' ? String(target.id) : null;
        const looperFile = target?.kind === 'single' && target.files[0]?.url ? target.files[0] : null;
        const nextLooper = openRecording && target?.lifecycle === 'active' &&
            (next.editTimestamps || looperFile && (params.view === 'looper' || next.workspace === 'rehearsals' && params.time_ms !== undefined));
        const rebuild = renderedCollection !== selected || renderedData !== data;
        if (rebuild) render();
        window.Vz2Layout.showWorkspace(next.workspace);
        if (route.segment_id) document.dispatchEvent(new Event('vz2:segments-route'));
        if (rebuild && !next.auxiliary) {
            $('panel-recordings').querySelector('.panel-body').scrollTop = surfaceMemory.get(String(selected))?.recordings || 0;
            $('collections').scrollTop = catalogMemory[kind].scroll;
        }
        if (target && openRecording && !next.auxiliary && !next.editTimestamps) window.Vz2Layout.revealRecording();
        if (openRecording && !next.auxiliary && target?.kind === 'single' && !nextLooper)
            indexRecordings.reveal(target.id, params.time_ms);
        if (params.recording_id && !target) message('Odkazovaná nahrávka již neexistuje.', true);
        window.Vz2Boot?.ready();

        if (next.workspace === 'ideas') window.Vz2Content.openDiscussion({ scope: 'ideas' });
        if (nextLooper) {
            if (next.looperInSegments) document.dispatchEvent(new Event('vz2:segments-open-looper'));
            const loading = window.Vz2Player.openLooper(withSource(target), looperFile, Number(params.time_ms || 0) / 1000,
                params.time_ms !== undefined);
            if (await loading === false) return;
            if (next.editTimestamps) {
                window.Vz2Layout.exitFullscreen($('panel-tablature'));
                window.Vz2Player.openTimestamps();
            }
        }
        if (!sharedEntry) window.Vz2CarMode.sync(route, target);
        if (nextMixer) await openMix(target, params.time_ms);
    }
    function withSource(recording) {
        return { ...recording, collection_title: data.collections.find(c => String(c.id) === String(recording.collection_id))?.title || '' };
    }
    async function closePlayer() {
        const permit = await window.Vz2Player.permit();
        if (!permit?.()) return;
        window.Vz2Player.closeLooper();
        if (history.state?.looper) history.replaceState({...history.state,looper:null}, '');
        const params = Object.fromEntries(qs);
        if (!params.segment_id) {
            delete params.recording_id;
            delete params.keep_collection;
        }
        delete params.view; delete params.time_ms; delete params.edit_timestamps;
        setRoute(params, true);
        if (data) { rememberSurface(); render(); }
    }
    document.addEventListener('vz2:audio-denied', event => {
        if (!data || locked) return;
        const denied = event.detail;
        const matches = f => String(f.id) === String(denied.id) && f.sha256 === denied.sha256;
        const latest = { ...data, recordings: data.recordings.map(r => !r.files.some(matches) ? r : {
            ...r, files:r.files.map(f => matches(f) ? {...f, url:null, state:'unavailable'} : f)
        }) };
        if (verifySources(latest, false)) {
            data = latest;
            downloadsPanel?.refresh();
            render();
            if (!mixerPanel.hidden) populateMixes();
        }
    });
    function verifySources(latest, authoritative = true) {
        if (!data) return;
        const byId = new Map(latest.recordings.map(r => [String(r.id),r]));
        const changed = data.recordings.filter(r => signature(r) !== signature(byId.get(String(r.id))) ||
            r.lifecycle !== byId.get(String(r.id))?.lifecycle);
        if (authoritative) for (const r of latest.recordings) if (r.lifecycle === 'active') {
            for (const f of r.files) if (f.url) window.Vz2Downloads.allow(f);
        }
        if (!changed.length) return;
        window.Vz2Player.cancelPending();
        for (const r of changed) {
            indexRecordings.invalidate(r.id);
            const next = byId.get(String(r.id));
            window.Vz2IndexPlaylists?.checkRecording(r, next);
            window.Vz2Segments?.checkRecording(r, next);
            for (const f of r.files) if (!next?.files.some(n => n.url && n.id === f.id && n.sha256 === f.sha256)) window.Vz2Downloads.revoke(f);

            if (mixerId === String(r.id)) {
                if (next?.lifecycle === 'active') {
                    ++mixRequest; mix.destroy(); mixVersion = null;
                    showMixerConsole(false);
                    $('mixer-context').textContent = 'Sada se změnila. Načtěte ji znovu.';
                } else stopMixer();
            }
            if (window.Vz2Player.getState()?.id === String(r.id)) {
                if (next?.lifecycle === 'active') window.Vz2Player.revokeSource();
                else window.Vz2Player.closeLooper();
            }
            if (window.Vz2CarMode?.getState()?.id === String(r.id)) window.Vz2CarMode.close(true);
        }
        return true;
    }
    async function refresh() {
        const serial = ++catalogSerial, initial = !data, latest = await api();
        if (serial !== catalogSerial) return;
        const routeRecording = latest.recordings.find(r => String(r.id) === qs.get('recording_id'));
        const routeCollectionId = (qs.get('keep_collection') === '1' && qs.get('collection_id')) || routeRecording?.collection_id || qs.get('collection_id');
        const routeCollection = latest.collections.find(c => String(c.id) === String(routeCollectionId))
            || latest.collections.find(c => c.kind === (qs.get('kind') === 'rehearsal' ? 'rehearsal' : 'song') && c.lifecycle === 'active');
        if (routeCollection?.kind === 'song' && !await window.Vz2SongMap.canLeave(routeCollection.id) || serial !== catalogSerial) return;
        if (data) rememberSurface();
        const changed = verifySources(latest);
        data = latest;
        if (changed) downloadsPanel?.refresh();
        if (!mixerPanel.hidden) populateMixes();
        const saved = initial && !sharedEntry && performance.getEntriesByType('navigation')[0]?.type === 'reload'
            && history.state?.looper;
        const row = saved && saved.user === cfg.userId && saved.prefix === cfg.cachePrefix &&
            latest.recordings.find(r => r.id === saved.id && r.lifecycle === 'active' && r.kind === 'single');
        const file = row?.files?.find(f => f.url && f.id === saved.file && f.sha256 === saved.hash && f.byte_size === saved.size);
        await applyRoute(initial && !sharedEntry && !file);
        if (file && serial === catalogSerial) await window.Vz2Player.openLooper(withSource(row), file);
        if (initial && sharedEntry) share.applyLocation();
    }
    const recordingsReload = $('recordings-reload');
    recordingsReload.addEventListener('click', async () => {
        recordingsReload.disabled = true;
        try { await refresh(); }
        catch (e) { message(e.message, true); }
        finally { recordingsReload.disabled = false; }
    });
    async function mutate(fields) { await api(fields); message('Uloženo.'); await refresh(); }
    function reorderControls(parent, list, item, params, afterReorder, allowed = true) {
        if (!cfg.write || !cfg.canReorder || !allowed) {
            for (const [arrow, label] of [['↑','Posunout výše'], ['↓','Posunout níže']]) {
                const b = permissions.locked(arrow);
                b.setAttribute('aria-label', label);
                parent.append(b);
            }
            return;
        }
        const index = list.indexOf(item);
        [-1, 1].forEach(delta => {
            const b = button(delta < 0 ? '↑' : '↓', async () => {
                const ids = list.map(x => Number(x.id));
                [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
                if (params.kind === 'rehearsal') ids.reverse();
                await mutate({ action: 'reorder', ids, ...params });
                if (afterReorder) await afterReorder(delta);
            });
            b.setAttribute('aria-label', delta < 0 ? 'Posunout výše' : 'Posunout níže');
            b.disabled = index + delta < 0 || index + delta >= list.length;
            parent.append(b);
        });
    }
    function openEdit(item, type, parent = null) {
        edit = { item, type, parent };
        const f = $('edit-form'); f.elements.title.value = type === 'track' ? fileName(item) : item.title || ''; f.elements.summary.value = item.summary || '';
        f.elements.title.required = type === 'collection' || type === 'track';
        f.elements.title.closest('label').firstChild.nodeValue = type === 'recording' || type === 'attachment' ? 'Krátký popisek (nepovinný)' : type === 'track' ? 'Název souboru' : 'Název';
        $('summary-label').hidden = type === 'collection' || type === 'track';
        f.querySelector('.edit-error').textContent = ''; $('edit-reload').hidden = true;
        $('edit-current').hidden = $('edit-rebase').hidden = true;
        edit.baseline = editValues();
        $('editor').showModal();
    }
    async function remove(item, type, full = false) {
        const removeItem = full || type === 'attachment';
        const text = full && type === 'recording'
            ? 'Úplně smazat nahrávku včetně audia, popisku a časových značek? Tuto akci nelze vrátit.'
            : removeItem ? 'Úplně odstranit položku a všechny její informace?' : 'Odstranit soubory a zachovat informace?';
        const name = type === 'recording' ? recordingName(item) : fileName(item);
        const confirmation = type === 'recording'
            ? (window.confirm(text + '\n' + name) ? (item.title || item.files?.[0]?.original_name || name) : null)
            : prompt(text + '\n' + name + (item.title ? '\nPro potvrzení napište popisek:\n' + item.title : '\nPro potvrzení napište název souboru:\n' + (item.files?.[0]?.original_name || name)));
        if (confirmation === null) return;
        if (type === 'recording' && full) {
            const permit = String(item.id) === mixerId ? await window.Vz2TimestampEditor.permit(mixerNotes)
                : String(item.id) === window.Vz2Player.getState()?.id ? await window.Vz2Player.permit() : () => true;
            if (!permit?.()) return;
        }
        await api({ action: full ? 'delete_' + type : type === 'recording' ? 'remove_audio' : 'remove_attachment',
            id: Number(item.id), revision: Number(item.revision), confirm: confirmation, request_key: key() });
        await refresh();
        message(removeItem ? 'Položka byla odstraněna. Deník zůstává.' : 'Soubory byly odstraněny, informace zůstávají.');
    }
    function moveControl(item, type) {
        if (!cfg.write || !item.can_move) return permissions.locked('Přesunout', 'denied-move');
        return button('Přesunout', () => {
            move = { item, type };
            const form = $('move-form'), select = form.elements.collection_id;
            const links = type === 'recording' ? (data.recording_links || []).filter(link => String(link.source_recording_id) === String(item.id) || String(link.clip_recording_id) === String(item.id)) : [];
            const origin = data.collections.find(c => String(c.id) === String(item.collection_id));
            const info = $('move-links-info');
            info.hidden = !links.length;
            if (links.length) info.textContent = links.length === 1
                ? 'Nahrávka je propojená v matici. Přesun zároveň upraví její vazbu. Cílem může být jen jiná ' + (origin.kind === 'song' ? 'skladba.' : 'zkouška.')
                : 'Nahrávka má ' + links.length + ' vazeb v matici. Přesun je upraví společně. Cílem může být jen jiná zkouška.';
            select.replaceChildren();
            data.collections.filter(c => c.lifecycle === 'active' && (!links.length || c.kind === origin.kind)).forEach(c => {
                const option = node('option', c.title);
                option.value = c.id;
                option.selected = String(c.id) === String(item.collection_id);
                select.append(option);
            });
            $('move-item-title').textContent = type === 'recording' ? recordingName(item) : fileName(item);
            form.querySelector('.edit-error').textContent = '';
            $('move-dialog').showModal();
            select.focus();
        });
    }
    function fileLink(file) {
        if (!file.url) return node('span', fileName(file) + ' · ' + (file.state === 'deleted' ? 'Soubor odstraněn' : state(file.state)));
        const a = node('a', 'Stáhnout'); a.href = file.url + '&download=1';
        a.setAttribute('aria-label', 'Stáhnout soubor ' + fileName(file)); return a;
    }
    function state(value) {
        return ({ available: 'Audio dostupné', deleted: 'Audio odstraněno', missing: 'Audio neočekávaně chybí', deleting: 'Probíhá odstranění', pending: 'Upload není dokončený', partial: 'Neúplná sada audia', uploading: 'Probíhá upload', failed: 'Operace vyžaduje dokončení' })[value] || value;
    }
    // The host resolves the physical owner from its own authorised catalogue.
    // Never use a URL supplied by another document as a playback capability.
    // Physical files (including unassigned clips) have no guaranteed plays-list entry.
    // Always use the receiver's catalogue and authoritative timestamp boundaries.
    async function receivePhysical(job) {
        const {id, file:sent, userId, prefix, marker} = job.physical;
        const row = data?.recordings.find(r => String(r.id) === id && r.kind === 'single' && r.lifecycle === 'active');
        const file = row?.files[0];
        if (locked || userId !== cfg.userId || prefix !== cfg.cachePrefix || !file?.url ||
            file.id !== sent.id || file.sha256 !== sent.sha256 || file.byte_size !== sent.byte_size)
            throw Error('Nahrávka již není dostupná v této verzi.');
        const seq = window.Vz2Playback.sequence();
        let range = null;
        return window.Vz2Player.openLooper(withSource(row), file, 0, true, null, {
            signal:job.signal,
            valid:() => !locked && job.valid() && seq === window.Vz2Playback.sequence() &&
                data.recordings.some(r => r.id === row.id && signature(r) === signature(row)),
            async prepare(signal) {
                await window.Vz2SegmentsSource.checkPhysical(file, id, signal);
                if (!marker) return;
                const list = await window.Vz2TimestampStore.load(id);
                const item = window.Vz2TimestampModel.items(list).find(s => s.id === marker);
                if (!item) throw Error('Značka již není dostupná.');
                if (item.kind !== 'note') range = {start:item.start_ms, end:item.end_ms};
            },
            selection(duration) {
                if (range && range.start >= duration) throw Error('Úsek je mimo délku audia.');
                if (range?.end != null) range.end = Math.min(range.end,duration);
                return {range, position_ms:Math.min(duration, job.position())};
            }
        });
    }
    async function receivePlay(job) {
        if (job.physical) return rememberReceiver(await receivePhysical(job));
        const { target, from } = job, sources = window.Vz2PlaySource;
        const recording = data?.recordings.find(r => String(r.id) === String(target.source.recording_id));
        const file = recording?.files.find(f => f.id === target.file.id);
        if (locked || recording?.kind !== 'single' || recording.lifecycle !== 'active' || !file?.url ||
            file.sha256 !== target.file.sha256 || file.byte_size !== target.file.byte_size ||
            target.userId !== cfg.userId || target.cachePrefix !== cfg.cachePrefix ||
            from && (from.id !== target.id || from.context !== target.context))
            throw Error('Nahrávka již není dostupná v této verzi. Obnovte seznam.');
        const seq = window.Vz2Playback.sequence();
        const valid = () => !locked && job.valid() && seq === window.Vz2Playback.sequence()
            && data.recordings.some(r => r.id === recording.id && r.lifecycle === 'active' && signature(r) === signature(recording));
        async function verify(source, signal) {
            try { return await sources.resolve(source, signal, {offline:job.document === document}); }
            catch (e) {
                if (job.valid() && job.document !== document) {
                    if (locked) job.document.dispatchEvent(new Event('vz2:session-revoked'));
                    else {
                        try { sources.verify(source); }
                        catch { job.document.defaultView.Vz2PlaySource.invalidate(source); }
                    }
                }
                throw e;
            }
        }
        const opened = await window.Vz2Player.openLooper(withSource(recording), file, 0, true, null, {
            valid, signal:job.signal,
            async prepare(signal) {
                if (from && sources.key(from) !== sources.key(target)) await verify(from, signal);
                return verify(target, signal);
            },
            selection(duration, checked) {
                const b = sources.bounds(checked, duration);
                const converted = sources.convert(from, checked, job.position(), job.mapping);
                const fallback = from && !converted.exact;
                const range = checked.sourceKey === 'recording' ? null : {start:b.start, end:b.open ? null : b.end};
                return { range, implicit:!from, playKey:checked.play_id ? sources.key(checked) : null,
                    position_ms:!from && !range ? null : Math.min(b.end, converted.position_ms),
                    warning:fallback ? 'Přesnou pozici nelze převést. Otevírám na začátku úseku.' : '' };
            }
        });
        // A transfer doesn't navigate. Keep the receiver's catalogue and URL intact.
        return rememberReceiver(opened);
    }

    function mixerAdapter(id) {
        const current = () => { const s = window.MultitrackApp?.getState(); return String(s?.id) === String(id) ? s : null; };
        return {
            source: () => current()?.source,
            canPlay: () => current()?.phase === 'ready',
            isPlaying: () => !!current()?.playing,
            pause: () => { if (current()) window.MultitrackApp.pause(); },
            play: () => { if (current()?.phase !== 'ready') throw Error('Mixér není připravený.'); return window.MultitrackApp.play(); },
            waveform: () => current()?.phase === 'ready' ? window.MultitrackApp.getWaveform() : null,
            currentTimeMs: () => Math.round((current()?.position || 0) * 1000),
            durationMs: () => current()?.duration == null ? null : Math.round(current().duration * 1000),
            seek: ms => { if (current()?.phase === 'ready') window.MultitrackApp.seek(ms / 1000); },
            playRange: async (start, end, ticket) => {
                if (current()?.phase !== 'ready' || start >= Math.round(current().duration * 1000)) throw new Error('Tento úsek není v načteném audiu dostupný.');
                await window.MultitrackApp.playFrom(start / 1000, ticket);
            }
        };
    }
    function orderRecordings(collection, all, subset, selectedId) {
        const ids = new Set(subset.map(r => Number(r.id)));
        const group = $('song-files');
        if (group.contains($('recording-' + selectedId))) group.open = true;
        const items = subset.map(r => ({
            id:Number(r.id), row:$('recording-' + r.id), label:recordingName(r)
        }));
        for (const item of items) item.row.hidden = false;
        if (group.contains(items[0].row)) group.querySelector('summary span').textContent = items.length;
        window.Vz2ListOrder.start({
            listId:'recordings-' + collection.id, items, selected:Number(selectedId),
            allowed:cfg.write && cfg.canReorder,
            save(order) {
                let i = 0;
                // The server checks the complete collection, including linked clips and mixes.
                return api({action:'reorder', scope:'recordings', collection_id:Number(collection.id),
                    revision:Number(collection.recordings_revision),
                    ids:all.map(r => ids.has(Number(r.id)) ? order[i++] : Number(r.id))});
            },
            onEnd(saved) {
                indexRecordings.render();
                if (saved) refresh().catch(e => message('Pořadí uloženo. Obnova selhala: ' + e.message, true));
            }
        });
    }
    function recordingCard(r, list, collection, subset) {
        const multi = r.kind === 'multitrack', whole = !multi && collection.kind === 'rehearsal';
        const card = node('article', undefined, 'recording-card');
        card.id = 'recording-' + r.id;
        card.dataset.recordingId = r.id;
        const primaryName = recordingName(r);
        const title = node('span', primaryName, 'recording-title');
        title.title = r.files.map(fileName).join(', ') || primaryName;
        const meta = node('small', r.duration_ms == null ? '' : time(r.duration_ms), 'recording-duration');
        const heading = node('div', undefined, 'recording-heading');
        card.append(heading);
        if (r.lifecycle === 'active') catalogWatches.push(window.Vz2Downloads.markLocal(title, r.files));
        const description = node('div', undefined, 'management-description');
        if (meta.textContent) description.append(node('small', meta.textContent, 'recording-duration'));
        if (r.title) description.append(node('div', r.title));
        description.append(node('small', 'Vložil/a ' + r.author, 'vz2-attribution'));
        const audioState = r.lifecycle === 'active' ? r.audio_state : r.lifecycle;
        if (audioState !== 'available') {
            const status = node('div', state(audioState), 'recording-status');
            status.dataset.state = audioState;
            description.append(status);
        }
        if (r.summary) description.append(node('div', r.summary, 'recording-summary'));
        if (r.summary_author) description.append(node('small', 'Souhrn: ' + r.summary_author + (r.summary_editor ? ' · upravil/a ' + r.summary_editor : ''), 'vz2-attribution'));
        const menu = window.Vz2RecordingDialog.create({id:'recording-actions-' + r.id,
            name:primaryName, description, helpKey:multi ? 'multitrack' : 'recording_management'});
        const {work, access, technical, danger, add} = menu;
        const manage = recordingIconButton('Správa nahrávky', 'dots', menu.open, 'recording-menu-toggle');
        manage.setAttribute('aria-haspopup','dialog');
        manage.setAttribute('aria-controls',menu.dialog.id);
        const action = (group, label, icon, fn, allowed = true, cls = '') => {
            const control = allowed ? button(label, fn, cls) : permissions.locked(label, cls);
            return add(group, control, icon);
        };
        if (multi) {
            const toggle = button('', () => expand(body.hidden), 'recording-toggle');
            const body = node('div', undefined, 'recording-body');
            body.id = 'recording-body-' + r.id;
            toggle.setAttribute('aria-controls', body.id);
            function expand(open) {
                body.hidden = !open;
                toggle.setAttribute('aria-expanded', String(open));
                if (open) expandedRecordings.add(String(r.id));
                else {
                    if (body.querySelector('.ordering')) window.Vz2ListOrder.cancel();
                    expandedRecordings.delete(String(r.id));
                }
            }
            expand(expandedRecordings.has(String(r.id)));
            toggle.append(title, meta);
            heading.append(toggle, manage);
            body.append(description.cloneNode(true));
            if (r.lifecycle === 'active') {
                const mixer = () => navigate({collection_id:String(r.collection_id), recording_id:String(r.id), view:'mixer'});
                body.append(recordingIconButton('Otevřít v Mixéru', 'adjustments-horizontal', mixer));
                action(work, 'Otevřít v Mixéru', 'adjustments-horizontal', mixer);
            }
            const files = node('ul', undefined, 'files');
            const tracks = r.files.map(f => {
                const li = node('li', undefined, 'recording-track-row');
                const label = node('span', fileName(f) + (f.url ? '' : ' · ' + state(f.state)), 'recording-track-label');
                if (r.lifecycle === 'active') catalogWatches.push(window.Vz2Downloads.markLocal(label, [f]));
                li.append(label);
                files.append(li);
                return {id:Number(f.id), label:fileName(f), row:li};
            });
            if (tracks.length > 1) {
                const allowed = cfg.write && cfg.canReorder && r.can_edit;
                action(technical, 'Změnit pořadí stop', 'arrows-sort', () => {
                    expand(true);
                    window.Vz2ListOrder.start({listId:'tracks-' + r.id, items:tracks, allowed,
                        save:ids => api({action:'reorder',scope:'tracks',recording_id:Number(r.id),revision:Number(r.revision),ids}),
                        onEnd:saved => { if (saved) refresh().catch(e => message(e.message,true)); }});
                }, allowed);
            }
            body.append(files);
            card.append(body);
        } else {
            card.classList.add(whole ? 'whole-recording' : 'master-recording');
            if (whole) {
                title.prepend(node('strong', 'Záznam · '));
                manage.prepend(title, meta);
                manage.setAttribute('aria-label', 'Správa nahrávky · ' + primaryName);
                heading.append(manage);
            } else {
                heading.append(title, meta, manage);
                card.prepend(node('ul', undefined, 'vz2-plays master-play'));
            }
            const file = r.files[0];
            if (r.lifecycle === 'active' && file?.url) {
                const listen = () => window.Vz2CarMode.openRecording(r);
                const primary = whole ? node('div', undefined, 'management-actions recording-open') : work;
                if (whole) {
                    work.append(primary);
                    action(primary, 'Otevřít v přehrávači', 'player-play', listen).parentNode.dataset.stay = '';
                }
                action(primary, 'Otevřít v editoru', 'looper', async () => {
                    if (!whole) return indexRecordings.openEditor(r.id);
                    if (await window.Vz2App.openRecording(r.id) && window.Vz2Player.getState()?.id === String(r.id))
                        window.Vz2Layout.maximizePlayer();
                }, true, 'recording-looper-entry');
                const playlist = node('button', 'Přidat do playlistu', 'recording-playlist');
                playlist.type = 'button';
                playlist.hidden = true;
                add(work, playlist, 'playlist-add');
                if (!whole) action(work, 'Rychlý poslech', 'car', listen).parentNode.dataset.stay = '';
                const caption = action(access, 'Podržet v zařízení', 'wifi-off', () => indexRecordings.toggleLocal(file), true, 'recording-offline');
                caption.parentNode.dataset.stay = '';
                catalogWatches.push(window.Vz2Downloads.watch(file, caption.parentNode, saved => {
                    caption.textContent = saved ? 'Odebrat ze zařízení' : 'Podržet v zařízení';
                    caption.parentNode.setAttribute('aria-pressed',String(saved));
                }));
                action(access, 'Sdílet', 'share', () => indexRecordings.share(r.id));
            }
        }
        action(technical, r.title ? 'Upravit popisek' : 'Přidat popisek', 'pencil', () => openEdit(r, 'recording'), cfg.write && r.can_edit, 'recording-caption-edit');
        for (const f of r.files) {
            const suffix = multi ? ' · ' + fileName(f) : '';
            if (f.url) add(access, fileLink(f), 'download', 'Stáhnout' + suffix);
            action(technical, 'Přejmenovat soubor' + suffix, 'file-pencil', () => openEdit(f,'track',r), cfg.write && r.can_edit);
            if (r.lifecycle === 'active' && ['available','deleted','missing'].includes(f.state))
                action(technical, (f.state === 'available' ? 'Nahradit soubor' : 'Nahrát náhradu') + suffix,
                    'upload', () => openAudioReplacement(r,f), cfg.write && r.can_replace);
        }
        add(technical,moveControl(r,'recording'),'folder-symlink');
        if (subset.length > 1) action(technical, 'Změnit pořadí', 'arrows-sort',
            () => orderRecordings(collection,list,subset,r.id), cfg.write && cfg.canReorder);
        if (r.audio_state !== 'deleted') action(danger, 'Odstranit audio', 'volume-off', () => remove(r,'recording'), cfg.write && r.can_remove);
        action(danger, 'Úplně smazat', 'trash', () => remove(r,'recording',true), cfg.write && r.can_remove);
        return card;
    }
    function openAudioReplacement(recording, file) {
        const dialog = node('dialog', undefined, 'audio-replacement-dialog');
        dialog.setAttribute('aria-label', 'Nahradit zvukový soubor');
        const form = node('form');
        form.innerHTML = '<div class="dialog-header"><h2>Nahradit zvukový soubor</h2><button type="button" class="modal-close" aria-label="Zavřít náhradu">×</button></div><p class="replacement-name"></p><p>Zvolte nový export se stejným začátkem a časováním. Značky, popisek a nastavení zůstanou zachované.</p><label>Nový zvukový soubor<input type="file" name="file" required accept=".mp3,.wav,.ogg,.flac,.aac"></label><p class="replacement-status" role="status" aria-live="polite"></p><progress max="100" hidden aria-label="Nahrávání náhrady"></progress><p class="replacement-warning"></p><p class="error" role="alert"></p><div class="toolbar"><button type="submit">Nahrát a zkontrolovat</button><button type="button" class="replacement-cancel">Zrušit</button></div>';
        form.querySelector('.replacement-name').textContent = fileName(file);
        const input = form.elements.file, submit = form.querySelector('[type=submit]');
        const status = form.querySelector('.replacement-status'), warning = form.querySelector('.replacement-warning');
        const error = form.querySelector('[role=alert]'), progress = form.querySelector('progress');
        let prepared = null, busy = false, saved = false;
        const close = () => { if (!busy) dialog.close(); };
        form.querySelector('.modal-close').onclick = close;
        form.querySelector('.replacement-cancel').onclick = close;
        dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
        const discard = () => { if (prepared && !saved) api({ action: 'discard_audio_replacement', token: prepared.token }).catch(err => message(err.message, true)); };
        dialog.addEventListener('close', () => { discard(); dialog.remove(); });
        input.onchange = () => { discard(); prepared = null; warning.textContent = ''; status.textContent = ''; submit.textContent = 'Nahrát a zkontrolovat'; };
        const precise = ms => ms == null ? 'nezjištěná' : window.Vz2Timestamps.format(ms) + ',' + String(ms % 1000).padStart(3, '0');
        form.onsubmit = async e => {
            e.preventDefault(); if (busy || saved) return;
            busy = true; error.textContent = '';
            form.querySelectorAll('button, input').forEach(c => c.disabled = true);
            try {
                if (!prepared) {
                    const fields = new FormData(); fields.append('file', input.files[0]);
                    fields.append('action', 'prepare_audio_replacement'); fields.append('id', recording.id);
                    fields.append('file_id', file.id); fields.append('revision', recording.revision);
                    progress.hidden = false; progress.value = 0; status.textContent = 'Nahrávám a ověřuji náhradu…';
                    prepared = await new Promise((resolve, reject) => {
                        const xhr = new XMLHttpRequest(); xhr.open('POST', 'php/ajax/vz2.php'); xhr.setRequestHeader('X-CSRF-Token', cfg.csrf);
                        xhr.upload.onprogress = event => { if (event.lengthComputable) progress.value = event.loaded / event.total * 100; };
                        xhr.upload.onload = () => { progress.removeAttribute('value'); status.textContent = 'Ověřuji zvukový soubor…'; };
                        xhr.onerror = () => reject(Error('Spojení selhalo. Zkuste náhradu nahrát znovu.'));
                        xhr.onload = () => { try { const result = JSON.parse(xhr.responseText); if (!xhr.status || xhr.status >= 300 || !result.ok) throw Error(result.error || 'Upload selhal.'); resolve(result); } catch (err) { reject(err); } };
                        xhr.send(fields);
                    });
                    const difference = prepared.old_duration_ms == null ? null : prepared.new_duration_ms - prepared.old_duration_ms;
                    status.textContent = 'Původní délka: ' + precise(prepared.old_duration_ms) + ' · nová délka: ' + precise(prepared.new_duration_ms) + (difference == null ? '' : ' · rozdíl: ' + (difference < 0 ? '−' : '+') + precise(Math.abs(difference))) + '.';
                    if (recording.kind === 'multitrack') status.textContent += ' Délka celé nahrávky po výměně: ' + precise(prepared.recording_duration_ms) + '.';
                    warning.textContent = (difference === null ? 'Původní délka není známá. ' : difference !== 0 ? 'Délka souboru se liší. ' : '') + 'Značky mimo délku nahrávky: ' + prepared.outside_count + '. Úseky přesahující konec: ' + prepared.overlap_count + '. Časy se zachovají; přesahující úseky se přehrají do konce audia.';
                    submit.textContent = 'Potvrdit náhradu';
                } else {
                    const permit = mixerId === String(recording.id) ? await window.Vz2TimestampEditor.permit(mixerNotes)
                        : window.Vz2Player.getState()?.id === String(recording.id) ? await window.Vz2Player.permit() : () => true;
                    if (!permit?.()) return;
                    status.textContent = 'Dokončuji náhradu…';
                    await api({ action: 'replace_audio', token: prepared.token }); saved = true;

                    if (mixerId === String(recording.id)) stopMixer();
                    if (window.Vz2Player.getState()?.id === String(recording.id)) window.Vz2Player.closeLooper();
                    dialog.close();
                    await refresh();
                    message('Zvukový soubor byl nahrazen. Značky zůstaly zachované.');
                }
            } catch (err) { error.textContent = err.message; if (saved) message('Náhrada byla uložena, ale seznam se nepodařilo obnovit. ' + err.message, true); }
            finally { busy = false; progress.hidden = true; form.querySelectorAll('button, input').forEach(c => c.disabled = false); submit.disabled = saved; }
        };
        dialog.append(form); document.body.append(dialog); dialog.showModal();
    }
    async function decodeUploadPeaks(original, report, label) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) throw new Error('Tento prohlížeč neumí vytvořit křivku audia.');
        const context = new Context();
        try {
            report('Dekóduji audio… ' + label);
            let buffer;
            try { buffer = await context.decodeAudioData(await original.arrayBuffer()); }
            catch (_) { throw new Error('Audio nelze dekódovat. Prohlížeč nemusí podporovat jeho formát nebo nemá dost paměti pro tuto nahrávku.'); }
            const count = Math.min(4096, buffer.length), peaks = new Float32Array(count);
            let yielded = performance.now();
            for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
                const samples = buffer.getChannelData(channel);
                for (let i = 0; i < count; i++) {
                    const start = Math.floor(i * samples.length / count), end = Math.floor((i + 1) * samples.length / count);
                    for (let j = start; j < end; j++) {
                        const sample = Math.abs(samples[j]);
                        if (Number.isFinite(sample)) peaks[i] = Math.max(peaks[i], Math.min(1, sample));
                    }
                    if (performance.now() - yielded > 16 || i === count - 1) {
                        report('Vytvářím křivku… ' + label, (channel * count + i + 1) / (buffer.numberOfChannels * count) * 100);
                        await new Promise(resolve => setTimeout(resolve, 0));
                        yielded = performance.now();
                    }
                }
            }
            return Array.from(peaks);
        } finally { await context.close().catch(() => {}); }
    }
    async function createUploadPeaks(upload, report) {
        if (!upload.tracks) {
            const catalog = await api();
            const recording = catalog.recordings.find(r => Number(r.id) === Number(upload.id));
            if (!recording || recording.files.length !== upload.originals.length) throw new Error('Nelze dohledat stopy nahrávky.');
            // IDs retain insertion order even if another user has reordered the tracks.
            upload.tracks = [...recording.files].sort((a, b) => Number(a.id) - Number(b.id)).map((file, index) => ({ file, original: upload.originals[index], saved: false, peaks: null }));
        }
        const failures = [];
        for (const [index, track] of upload.tracks.entries()) {
            if (track.saved) continue;
            const { file, original } = track;
            const label = `Stopa ${index + 1}/${upload.tracks.length}: ${original.name}`;
            try {
                // Keep only the small peaks array for retries, never a decoded AudioBuffer.
                if (!track.peaks) track.peaks = await decodeUploadPeaks(original, report, label);
                report('Ukládám křivku do JSON… ' + label);
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 30000);
                try {
                    const response = await fetch('php/ajax/vz2_peaks.php', {
                        method: 'POST', credentials: 'same-origin', signal: controller.signal,
                        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cfg.csrf },
                        body: JSON.stringify({ file_id: file.id, sha256: file.sha256, peaks: track.peaks })
                    });
                    let result;
                    try { result = await response.json(); }
                    catch (_) { throw new Error('Server nepotvrdil uložení JSON. Ověřte připojení a přihlášení a zkuste to znovu.'); }
                    if (result.userId != null && result.userId !== cfg.userId) revokeSession();
        if (locked) throw Error('Přístup vypršel.');
        if (!response.ok || !result.ok) throw new Error(result.error || 'Křivku nelze uložit.');
                    track.saved = true; track.peaks = null;
                } catch (error) {
                    if (controller.signal.aborted) throw new Error('Server včas nepotvrdil uložení JSON. Zkuste to znovu.');
                    throw error;
                } finally { clearTimeout(timeout); }
            } catch (error) { failures.push(original.name + ': ' + error.message); }
        }
        if (failures.length) throw new Error(failures.join('\n'));
    }
    function uploadForm(collection) {
        const form = node('form');
        form.innerHTML = '<div class="dialog-header"><h2 id="upload-title">Vložit nahrávku nebo přílohu</h2><button class="modal-close" type="button" aria-label="Zavřít vložení" title="Zavřít">×</button></div><label>Krátký popisek (nepovinný)<input name="title" maxlength="200"></label><fieldset class="upload-kind"><legend>Druh</legend><label><input type="radio" name="kind" value="single" checked><span>Běžná</span></label><label><input type="radio" name="kind" value="multitrack"><span>Vícestopá</span></label><label><input type="radio" name="kind" value="attachment"><span>Příloha</span></label></fieldset><label>Soubory<input name="files[]" type="file" multiple required></label><label class="upload-peaks-option"><input type="checkbox" name="create_peaks"><span>Po nahrání vytvořit křivku a uložit do JSON</span></label><p class="upload-status" role="status" aria-live="polite"></p><progress class="upload-progress" aria-label="Průběh nahrávání a tvorby křivky" max="100" value="0" hidden></progress><p class="upload-error" role="alert"></p><div class="toolbar"><button type="submit">Nahrát</button></div>';
        let busy = false, uploaded = null, completed = false;
        const dialog = $('upload-dialog'), close = form.querySelector('.modal-close');
        const help = window.Vz2CardHelp?.createTrigger('upload');
        if (help) close.before(help);
        close.addEventListener('click', () => dialog.close());
        dialog.oncancel = e => { if (busy) e.preventDefault(); };
        dialog.onclose = () => {
            if (uploaded && form.querySelector('.upload-error').textContent) refresh().catch(error => message(error.message, true));
        };
        const option = form.querySelector('.upload-peaks-option'), checkbox = option.querySelector('input');
        form.addEventListener('change', () => {
            const attachment = form.elements.kind.value === 'attachment';
            option.hidden = attachment; checkbox.disabled = attachment;
            if (help) window.Vz2CardHelp.labelContext(help, attachment ? 'attachments' : 'upload');
        });
        const requestKey = key();
        form.addEventListener('submit', async e => {
            e.preventDefault(); if (busy || completed) return;
            const submit = form.querySelector('button[type=submit]');
            const originals = Array.from(form.querySelector('[type=file]').files);
            const generate = checkbox.checked && form.elements.kind.value !== 'attachment';
            const fields = new FormData(form); fields.delete('create_peaks');
            fields.append('action', 'upload'); fields.append('collection_id', collection.id);
            fields.append('request_key', requestKey); fields.append('csrf', cfg.csrf); fields.append('file_count', originals.length);
            const progress = form.querySelector('progress'), status = form.querySelector('.upload-status');
            const report = (text, value) => {
                progress.hidden = false; status.textContent = text;
                if (value === undefined) progress.removeAttribute('value'); else progress.value = value;
            };
            busy = true; close.disabled = true;
            const controls = [...form.querySelectorAll('input, button')];
            const disabled = controls.map(control => control.disabled);
            controls.forEach(control => { control.disabled = true; });
            form.querySelector('.upload-error').textContent = '';
            try {
                if (!uploaded) {
                    report('Nahrávám soubory…', 0);
                    const result = await new Promise((resolve, reject) => {
                        const xhr = new XMLHttpRequest(); xhr.open('POST', 'php/ajax/vz2.php'); xhr.setRequestHeader('X-CSRF-Token', cfg.csrf);
                        xhr.upload.onprogress = e => report('Nahrávám soubory…', e.lengthComputable ? e.loaded / e.total * 100 : undefined);
                        xhr.upload.onload = () => report('Dokončuji uložení nahrávky…');
                        xhr.onerror = () => reject(new Error('Spojení selhalo. Zkontrolujte nedokončené operace před dalším uploadem.'));
                        xhr.onload = () => { try { const r = JSON.parse(xhr.responseText); if (xhr.status < 200 || xhr.status >= 300 || !r.ok) throw new Error(r.error || 'Upload selhal.'); resolve(r); } catch (err) { reject(err); } };
                        xhr.send(fields);
                    });
                    uploaded = { id: result.id, originals, tracks: null };
                }
                if (generate) {
                    report('Připravuji tvorbu křivky…');
                    await createUploadPeaks(uploaded, report);
                }
                completed = true;
                report(generate ? 'Nahrávka i křivka jsou uložené.' : 'Nahrávka je uložená.', 100);
                dialog.close(); message(generate ? 'Nahrávka byla nahrána a křivka uložena do JSON.' : 'Upload byl dokončen.');
            } catch (err) {
                progress.hidden = true;
                const text = uploaded ? 'Nahrávka je uložená, ale tvorba JSON není dokončená. Můžete ji zkusit znovu bez opětovného nahrávání souborů. ' + err.message : err.message;
                status.textContent = uploaded ? 'Upload byl dokončen.' : '';
                form.querySelector('.upload-error').textContent = text;
                if (uploaded) submit.textContent = 'Zkusit vytvořit JSON znovu';
            } finally {
                busy = false;
                controls.forEach((control, index) => { control.disabled = uploaded ? true : disabled[index]; });
                close.disabled = false; submit.disabled = completed;
            }
            if (completed) {
                try { await refresh(); await window.MultitrackApp.refreshList(); }
                catch (err) { message('Uložení bylo dokončeno, ale seznam se nepodařilo obnovit. ' + err.message, true); }
            }
        }); return form;
    }
    function linkedRecordingRows(collection) {
        const recordings = new Map(data.recordings.map(recording => [String(recording.id), recording]));
        const collections = new Map(data.collections.map(item => [String(item.id), item]));
        return (data.recording_links || []).flatMap(link => {
            if (collection.kind === 'song' && String(link.song_collection_id) !== String(collection.id)) return [];
            if (collection.kind === 'rehearsal' && String(link.rehearsal_collection_id) !== String(collection.id)) return [];
            const recording = recordings.get(String(collection.kind === 'song' ? link.source_recording_id : link.clip_recording_id));
            if (!recording || String(recording.collection_id) === String(collection.id)) return [];
            const owner = collections.get(String(recording.collection_id));
            if (!owner) return [];
            return [{ link, recording, owner }];
        });
    }
    function renderLinkedRecordings(host, collection, rows) {
        if (!rows.length) return;
        const section = node('section', undefined, 'linked-recordings');
        section.append(node('h3', collection.kind === 'song' ? 'Úseky ze zkoušek' : 'Výstřižky ze zkoušky (samostatný soubor)'));
        const list = node('ul');
        function linkedCard({ link, recording, owner }, groupedInterval = false) {
            const name = recordingName(recording);
            const hasRange = groupedInterval && link.start_ms != null && link.end_ms != null && link.end_ms > link.start_ms;
            const context = (owner.kind === 'rehearsal' ? 'Zkouška: ' : 'Skladba: ') + owner.title;
            const item = node('li', undefined, 'recording-card linked-recording-card');
            const body = node('div', undefined, 'recording-body');
            const key = collection.id + ':' + link.id + ':' + recording.id;
            body.id = 'linked-recording-body-' + collection.id + '-' + link.id + '-' + recording.id;
            const toggle = node('button', undefined, 'recording-toggle'); toggle.type = 'button';
            const clipCaption = groupedInterval ? '' : recording.title?.trim();
            const note = link.start_body?.trim() || clipCaption;
            const label = node('span', undefined, 'linked-interval-label');
            label.append(node('span', groupedInterval ? 'Úsek ' + time(link.start_ms) + '–' + time(link.end_ms) : name, 'recording-title'));
            if (note) label.append(node('small', note, 'linked-interval-note'));
            toggle.append(label);
            if (!groupedInterval) toggle.append(node('small', recording.duration_ms == null ? 'délka nezjištěna' : time(recording.duration_ms), 'recording-duration'));
            toggle.setAttribute('aria-controls', body.id);
            if (recording.lifecycle === 'active') catalogWatches.push(window.Vz2Downloads.markLocal(toggle.querySelector('.recording-title'), recording.files));
            const setExpanded = open => {
                body.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
                if (open) expandedLinkedRecordings.add(key); else expandedLinkedRecordings.delete(key);
            };
            setExpanded(expandedLinkedRecordings.has(key));
            toggle.addEventListener('click', () => setExpanded(body.hidden));
            item.append(toggle);
            if (!groupedInterval) {
                const caption = node('div', undefined, 'recording-caption');
                caption.append(node('span', clipCaption && clipCaption !== note ? clipCaption : context, 'recording-caption-text'));
                caption.append(node('small', 'Vložil ' + recording.author, 'recording-author vz2-attribution'));
                item.append(caption);
                body.append(node('p', context, 'linked-recording-context'));
                if (recording.summary) body.append(node('p', recording.summary, 'recording-summary'));
            }
            if (recording.audio_state !== 'available' || recording.lifecycle !== 'active') {
                body.append(node('p', recording.lifecycle === 'active' ? state(recording.audio_state) : state(recording.lifecycle), 'recording-status'));
            }
            const playable = recording.lifecycle === 'active' && recording.files.some(file => file.url);
            if (playable) {
                body.append(node('p', 'Přehrávání vícestopé nahrávky je v mixéru.', 'linked-recording-context'));
            }
            const actions = node('div', undefined, 'action-list linked-recording-actions');
            const open = button('Otevřít v mixéru', async () => {
                await navigate({
                    workspace: collection.kind === 'rehearsal' ? 'rehearsals' : 'songs', kind: collection.kind,
                    collection_id: String(collection.id), keep_collection: '1',
                    recording_id: String(recording.id), view: recording.kind === 'multitrack' ? 'mixer' : 'looper',
                    ...(hasRange ? {time_ms: String(link.start_ms)} : {})
                });
            });
            open.disabled = !playable;
            const source = button(owner.kind === 'rehearsal' ? 'Najít ve zkoušce' : 'Otevřít ve skladbě', () => showOwner(recording.id));
            actions.append(open, source);
            body.append(actions);
            item.append(body); return item;
        }
        if (collection.kind === 'song') {
            const groups = new Map();
            rows.sort(window.Vz2PlaysModel.linkedOrder).forEach(row => {
                const id = String(row.recording.id);
                if (!groups.has(id)) groups.set(id, []);
                groups.get(id).push(row);
            });
            groups.forEach(group => {
                const { recording, owner } = group[0];
                const item = node('li', undefined, 'linked-recording-group');
                const header = node('div', undefined, 'linked-recording-group-header');
                const heading = node('h4', recordingName(recording), 'linked-recording-group-title');
                if (recording.lifecycle === 'active') catalogWatches.push(window.Vz2Downloads.markLocal(heading, recording.files));
                header.append(heading);
                const caption = node('div', undefined, 'recording-caption');
                if (recording.title) caption.append(node('span', recording.title, 'recording-caption-text'));
                caption.append(node('small', 'Vložil ' + recording.author, 'recording-author vz2-attribution'));
                header.append(caption, node('small', 'Zkouška: ' + owner.title, 'linked-recording-group-source'));
                if (recording.summary) header.append(node('p', recording.summary, 'recording-summary'));
                item.append(header);
                const intervals = node('ul', undefined, 'linked-recording-intervals');
                group.sort((a, b) => a.link.start_ms - b.link.start_ms || a.link.end_ms - b.link.end_ms || a.link.id - b.link.id)
                    .forEach(row => intervals.append(linkedCard(row, true)));
                item.append(intervals); list.append(item);
            });
        } else rows.forEach(row => list.append(linkedCard(row)));
        section.append(list); host.append(section);
    }
    async function showOwner(id) {
        const recording = data.recordings.find(r => String(r.id) === String(id));
        if (!recording) throw Error('Nahrávka již není v katalogu. Obnovte seznam.');
        if (String(selected) !== String(recording.collection_id) &&
            !await navigate({ collection_id:String(recording.collection_id) })) return;
        window.Vz2Layout.revealRecording();
        indexRecordings.showFile(recording.id, true);
    }
    function renderFiles(c, recordings, isClip) {
        window.Vz2ListOrder.cancel();
        document.querySelectorAll('.recording-actions-dialog').forEach(dialog => dialog.remove());
        catalogWatches.splice(0).forEach(release => release());
        const content = $('content'), originals = $('rehearsal-files'), songs = $('song-files');
        content.replaceChildren();
        originals.replaceChildren();
        songs.replaceChildren(songs.querySelector('summary'));
        songs.hidden = true;
        if (!c) content.append(node('h1', 'Zatím tu nic není'), node('p', 'Vytvořte skladbu nebo zkoušku. Audio můžete přidat později.'));
        else {
            content.append(node('small', 'Vytvořil/a ' + c.author, 'collection-attribution vz2-attribution'));
            const linked = linkedRecordingRows(c);
            if (!recordings.length) content.append(node('p', linked.length ? 'V této složce nejsou vlastní nahrávky.' : 'Tento celek zatím nemá žádné nahrávky.'));
            const singles = recordings.filter(r => r.kind === 'single' && !isClip(String(r.id)));
            const mixes = recordings.filter(r => r.kind === 'multitrack');
            const host = c.kind === 'rehearsal' ? originals : songs;
            songs.querySelector('span').textContent = singles.length;
            for (const r of recordings) {
                const multi = r.kind === 'multitrack', clip = isClip(String(r.id));
                const card = recordingCard(r, recordings, c, multi ? mixes : clip ? [] : singles);
                if (clip) continue; // Its dialog is reached from the linked play.
                const target = multi ? content : host;
                target.hidden = false;
                target.append(card);
            }
            const attachments = data.attachments.filter(a => String(a.collection_id) === String(c.id));
            if (attachments.length) {
                const heading = node('h3', 'Přílohy', 'card-help-section-heading');
                const help = window.Vz2CardHelp?.createTrigger('attachments');
                if (help) heading.append(help);
                content.append(heading);
            }
            attachments.forEach(a => {
                const card = node('article', undefined, 'recording-card attachment-card');
                const body = node('div', undefined, 'recording-body'); body.id = 'attachment-body-' + a.id;
                const toggle = node('button', undefined, 'recording-toggle'); toggle.type = 'button';
                toggle.append(node('span', fileName(a), 'recording-title'), node('small', 'Příloha', 'recording-duration'));
                toggle.setAttribute('aria-controls', body.id);
                const id = String(a.id);
                let image = null;
                function setExpanded(open) {
                    body.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
                    if (open && image && !image.hasAttribute('src')) image.src = a.url + '&preview=1';
                    if (open) expandedAttachments.add(id); else expandedAttachments.delete(id);
                }
                toggle.addEventListener('click', () => setExpanded(body.hidden));
                card.append(toggle);
                if (a.title) body.append(node('p', a.title, 'recording-status'));
                if (a.summary) body.append(node('p', a.summary, 'recording-summary'));
                if (a.url && ['image/jpeg', 'image/png', 'image/gif'].includes(a.mime_type)) {
                    const preview = node('a', undefined, 'attachment-preview');
                    preview.href = a.url + '&preview=1'; preview.target = '_blank'; preview.rel = 'noopener';
                    image = node('img'); image.alt = 'Náhled obrázku ' + fileName(a);
                    image.loading = 'lazy'; image.decoding = 'async';
                    preview.append(image, node('span', 'Zobrazit celý obrázek'));
                    body.append(preview);
                }
                if (!a.url) body.append(fileLink(a));
                body.append(node('small', 'Vložil/a ' + a.author, 'vz2-attribution'));
                const actions = node('div', undefined, 'action-list attachment-actions');
                if (a.url) actions.append(fileLink(a));
                if (!cfg.write || !a.can_edit) actions.append(permissions.locked('Upravit'));
                if (cfg.write && a.can_edit) actions.append(button('Upravit', () => openEdit(a, 'attachment')));
                actions.append(moveControl(a, 'attachment'));
                if (!cfg.write || !a.can_remove) actions.append(permissions.locked(a.state === 'deleted' ? 'Smazat položku' : 'Odstranit přílohu'));
                if (cfg.write && a.can_remove) actions.append(button(a.state === 'deleted' ? 'Smazat položku' : 'Odstranit přílohu', () => remove(a, 'attachment'), 'danger'));
                if (actions.childElementCount) body.append(actions);
                setExpanded(expandedAttachments.has(id));
                card.append(body); content.append(card);
            });
            renderLinkedRecordings(content, c, linked.filter(row => row.recording.kind === 'multitrack'));
        }
    }
    function render() {
        const liveIds = new Set(data.recordings.map(r => String(r.id)));
        for (const id of expandedRecordings) if (!liveIds.has(id)) expandedRecordings.delete(id);
        const liveAttachmentIds = new Set(data.attachments.map(a => String(a.id)));
        for (const id of expandedAttachments) if (!liveAttachmentIds.has(id)) expandedAttachments.delete(id);
        const list = data.collections.filter(c => c.kind === kind && c.lifecycle === 'active'); $('collections').replaceChildren();
        list.forEach(c => {
            const row = node('div', undefined, 'collection');
            const select = button('', async () => { await navigate({ collection_id: String(c.id) }); window.Vz2Layout.closeCatalog(); });
            const icon = document.createElement('img'); icon.src = 'meat/ikona_kombo.png'; icon.alt = ''; icon.className = 'collection-icon';
            select.append(icon, node('span', c.title, 'collection-name'));
            if (c.kind === 'song' && c.song_tempos?.length) {
                const bpm = node('small', window.Vz2SongDetails.temposText(c.song_tempos), 'collection-bpm');
                bpm.title = bpm.textContent + ' BPM'; bpm.setAttribute('aria-label', bpm.title); select.append(bpm);
            }
            select.title = c.title; select.setAttribute('aria-pressed', String(String(selected) === String(c.id))); row.append(select);
            const menu = node('details', undefined, 'collection-menu'), summary = node('summary', '⋮'); summary.setAttribute('aria-label', 'Možnosti: ' + c.title); menu.append(summary);
            menu.dataset.collectionId = c.id;
            const popover = node('div', undefined, 'collection-menu-popover');
            const order = node('div', undefined, 'collection-order');
            reorderControls(order, list, c, { scope: 'collections', kind, revision: Number(data.orders.find(o => o.kind === kind).revision) }, async delta => {
                const restored = $('collections').querySelector(`.collection-menu[data-collection-id="${c.id}"]`);
                if (!restored) return;
                restored.closest('.collection').scrollIntoView({ block: 'nearest' });
                // Let scrolling finish before opening: scrolling the catalogue normally closes menus.
                await new Promise(resolve => requestAnimationFrame(resolve));
                restored.open = true;
                restored.querySelectorAll('.collection-order button')[delta < 0 ? 0 : 1].focus({ preventScroll: true });
            });
            if (order.childElementCount) popover.append(order);
            if (!cfg.write || !c.can_edit) popover.append(permissions.locked('Přejmenovat'));
            if (cfg.write && c.can_edit) popover.append(button('Přejmenovat', () => openEdit(c, 'collection')));
            if (!cfg.write || !cfg.admin) popover.append(permissions.locked('Smazat'));
            if (cfg.write && cfg.admin) popover.append(button('Smazat', () => remove(c, 'collection', true), 'danger'));
            menu.append(popover); row.append(menu);
            $('collections').append(row);
        });
        // Players live outside the catalogue; rebuilding cards cannot detach them.
        const c = data.collections.find(c => String(c.id) === String(selected));
        const uploadOpen = $('upload-open'), uploadDialog = $('upload-dialog');
        if (uploadOpen) uploadOpen.hidden = !c || c.lifecycle !== 'active';
        if (uploadDialog) {
            if (uploadDialog.open) uploadDialog.close();
            uploadDialog.replaceChildren(...(c && c.lifecycle === 'active' ? [uploadForm(c)] : []));
        }
        $('collection-title-name').textContent = c?.title || 'Zatím tu nic není';
        $('collection-title').title = c?.title || '';
        window.Vz2SongDetails.mount($('song-details'), c, {
            canWrite: cfg.write, save: api,
            reload: async id => { await refresh(); return data.collections.find(row => String(row.id) === String(id)); },
            onSaved: () => { message('Uloženo.'); refresh().catch(err => message(err.message, true)); }
        });
        if ($('create-collection-open')) $('create-collection-open').textContent = kind === 'rehearsal' ? '+ Nová zkouška' : '+ Nová skladba';
        window.Vz2Layout.setCollectionKind(c?.kind || kind);
        const savedScroll = surfaceMemory.get(String(selected)) || {};
        const recordings = c ? data.recordings.filter(r => String(r.collection_id) === String(c.id)) : [];
        window.Vz2Content.mountPreviews(c, savedScroll, c?.kind === 'rehearsal'
            ? recordings.map(r => ({ id: r.id, name: recordingName(r) })) : []);
        $('collections').scrollTop = catalogMemory[kind].scroll;
        indexRecordings.mount(c, data, recordings);
        renderedCollection = selected; renderedData = data;
        $('panel-recordings').querySelector('.panel-body').scrollTop = savedScroll.recordings || 0;
        $('operations').hidden = !data.operations.length;
        const operations = $('operations').querySelector('div'); operations.replaceChildren();
        data.operations.forEach(op => { const row = node('p', '#' + op.id + ' · ' + op.target_title + ' · ' + op.state + ' '); if (cfg.write) row.append(button('Dokončit', async () => { await api({ action: 'retry', operation_id: Number(op.id) }); await refresh(); })); operations.append(row); });
    }
    document.addEventListener('vz2:workspace-request', e => {
        if (!data) return;
        const { workspace } = e.detail;
        if (!mixerPanel.hidden) leaveMixer();
        const nextKind = workspace === 'rehearsals' ? 'rehearsal' : workspace === 'songs' ? 'song' : kind;
        const params = { workspace, kind: nextKind };
        if (collectionMemory[nextKind]) params.collection_id = collectionMemory[nextKind];
        navigate(params).catch(e => message(e.message, true));
    });
    $('workspace-surfaces').addEventListener('click', e => {
        const link = e.target.closest('#segments-open[href], #overview-workspace .overview-collection-heading a[href]');
        if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(Object.fromEntries(new URL(link.href).searchParams)).catch(error => message(error.message, true));
    });
    $('looper-compare-segments').addEventListener('click', async () => {
        const player = window.Vz2Player, id = player.getState()?.id;
        const file = data?.recordings.find(r => String(r.id) === id)?.files[0];
        if (!id) return;
        const seq = window.Vz2Playback.sequence(), nav = navigationSerial;
        const valid = () => !locked && nav === navigationSerial && player.getState()?.id === id &&
            window.Vz2Playback.sequence() === seq && player.sameFile(file);
        try {
            const ok = await window.Vz2Segments.receiveLooper({id, file, valid, matches:player.sameFile,
                position:() => Math.round(player.getState().position * 1000)});
            if (!ok || !valid()) return;
            player.pause();
            if (await navigate({workspace:'segments',kind,collection_id:String(selected ?? '')})) player.collapse();
        } catch(e) { message(e.message,true); }
    });
    document.addEventListener('vz2:player-source', () => {
        const current = window.Vz2Player.getState();
        const recording = data?.recordings.find(r => String(r.id) === current?.id);
        if (recording) navigate({ collection_id: String(recording.collection_id) }).then(changed => {
            if (changed) {
                window.Vz2Layout.revealRecording();
                indexRecordings.showFile(recording.id);
            }
        }).catch(e => message(e.message, true));
    });
    if (cfg.canUpload) $('upload-open').addEventListener('click', () => {
        const dialog = $('upload-dialog');
        if (!dialog.querySelector('form')) return;
        dialog.showModal(); dialog.querySelector('[name=title]').focus();
    });
    $('mixer-copy-link').addEventListener('click', async () => {
        $('looper-options').open = false;
        try {
            const current = window.MultitrackApp?.getState();
            if (!current || String(current.id) !== mixerId) throw new Error('Nejdříve načtěte nahrávku.');
            if (!share?.available) return window.Vz2CarMode.openShare(mixerId, 'mixer', Math.round(current.position * 1000));
            const files = data.recordings.find(r => String(r.id) === mixerId)?.files;
            const target = {target:'mixer',recording_id:mixerId,view:'mixer',manifest_sha256:await share.manifest(files)};
            share.present(share.timeOptions(target,Math.round(current.position * 1000)));
        } catch (e) { message(e.message, true); }
    });
    $('mixer-export').addEventListener('click', () => {
        $('looper-options').open = false;
        mixerNotes?.export();
    });
    window.addEventListener('popstate', async () => {
        window.Vz2CarMode.close();
        share?.cancel();
        sharedEntry = !!share?.hasVersion();
        if (sharedEntry) {
            if (data) share.applyLocation(true);
            return;
        }
        if (!mixerPanel.hidden) leaveMixer();
        const serial = ++navigationSerial;
        const next = new URLSearchParams(location.search);
        if (!await canNavigate(Object.fromEntries(next))) { setRoute(Object.fromEntries(qs), true); return; }
        if (serial !== navigationSerial) return;
        rememberSurface(); qs = next;
        // History may restore a paused local link, never replace the Looper or Mixer.
        if (data) {
            const audioLink = !next.has('listen') && (!next.has('view') || next.get('view') === 'audio')
                && data.recordings.some(r => r.kind === 'single' && String(r.id) === next.get('recording_id'));
            applyRoute(audioLink).catch(e => message(e.message, true));
        }
    });
    $('create-collection')?.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.currentTarget, b = f.querySelector('button'); b.disabled = true;
        if (kind === 'song' && !await window.Vz2SongMap.canLeave()) { b.disabled = false; return; }
        try { const r = await api({ action: 'collection_create', kind, title: f.elements.title.value }); rememberSurface(); setRoute({ collection_id: String(r.id), kind }); f.reset(); $('create-collection-dialog').close(); window.Vz2Layout.closeCatalog(); await refresh(); }
        catch (err) { f.querySelector('.edit-error').textContent = err.message; } finally { b.disabled = false; }
    });
    const editForm = $('edit-form');
    function editValues() {
        return JSON.stringify([editForm.elements.title.value, editForm.elements.summary.value]);
    }
    function editAtRisk() {
        return $('editor').open && (edit.busy || edit.compare || editValues() !== edit.baseline);
    }
    function warnEdit(event) {
        if (editAtRisk()) { event.preventDefault(); event.returnValue = ''; }
    }
    function syncEdit() {
        if (editAtRisk()) window.addEventListener('beforeunload', warnEdit);
        else window.removeEventListener('beforeunload', warnEdit);
    }
    async function closeEdit() {
        const current = edit;
        if (current.busy) return;
        if (!editAtRisk()) return $('editor').close();
        const choice = await window.Vz2TimestampEditor.chooseDraft();
        if (edit !== current || current.busy || !$('editor').open) return;
        if (choice === 'discard') $('editor').close();
        if (choice === 'save') editForm.requestSubmit();
    }
    editForm.addEventListener('input', syncEdit);
    $('editor').addEventListener('close', syncEdit);
    $('editor').addEventListener('cancel', e => { e.preventDefault(); closeEdit(); });
    $('edit-cancel').addEventListener('click', closeEdit);
    $('move-cancel').addEventListener('click', () => $('move-dialog').close());
    $('move-dialog').addEventListener('close', () => { move = null; });
    $('move-form').addEventListener('submit', async e => {
        e.preventDefault();
        const form = e.currentTarget, submit = form.querySelector('button[type=submit]');
        const current = move;
        if (!current) return;
        submit.disabled = true;
        try {
            await mutate({ action: current.type + '_move', id: Number(current.item.id), revision: Number(current.item.revision), collection_id: Number(form.elements.collection_id.value) });
            $('move-dialog').close();
        } catch (err) { form.querySelector('.edit-error').textContent = err.message; }
        finally { submit.disabled = false; }
    });
    editForm.addEventListener('submit', async e => {
        e.preventDefault();
        if (edit.busy) return;
        if (edit.compare) return $('edit-reload').focus();
        const f = e.currentTarget, { item, type, parent } = edit;
        const fields = { action: type === 'collection' ? 'collection_rename' : type + '_update', id: Number(parent?.id || item.id), revision: Number(parent?.revision || item.revision), title: f.elements.title.value, summary: f.elements.summary.value };
        if (type === 'track') fields.file_id = Number(item.id);
        edit.busy = true; syncEdit();
        for (const control of f.elements) control.disabled = true;
        try { await api(fields); $('editor').close(); }
        catch (err) {
            edit.compare = err.status === 409 || !err.status || err.status >= 500;
            f.querySelector('.edit-error').textContent = err.message + (edit.compare ? ' Před dalším zápisem porovnejte stav na serveru.' : '');
            $('edit-reload').hidden = !edit.compare;
            return;
        } finally {
            edit.busy = false; syncEdit();
            for (const control of f.elements) control.disabled = false;
        }
        message('Uloženo.');
        try { await refresh(); } catch (e) { message('Uloženo. Seznam se nepodařilo obnovit. ' + e.message, true); }
    });
    $('edit-reload').addEventListener('click', async () => {
        const current = edit, { type } = current;
        $('edit-reload').disabled = $('edit-rebase').hidden = $('edit-current').hidden = true;
        current.pending = null;
        try {
            const latest = await api();
            if (current !== edit || !$('editor').open) return;
            const rows = type === 'collection' ? latest.collections : type === 'attachment' ? latest.attachments : latest.recordings;
            const row = rows.find(r => String(r.id) === String(current.parent?.id || current.item.id));
            const item = type === 'track' ? row?.files.find(f => String(f.id) === String(current.item.id)) : row;
            if (!item) throw new Error('Položka již neexistuje.');
            if (!row.can_edit) throw new Error('Položku již nelze upravit.');
            const title = type === 'track' ? fileName(item) : item.title || '';
            $('edit-current').textContent = ['Na serveru', title, item.summary || ''].join('\n');
            current.pending = { item, parent: type === 'track' ? row : null, baseline: JSON.stringify([title,item.summary || '']) };
            $('edit-current').hidden = $('edit-rebase').hidden = false;
        } catch (e) { if (current === edit) editForm.querySelector('.edit-error').textContent = e.message; }
        finally { $('edit-reload').disabled = false; }
    });
    $('edit-rebase').addEventListener('click', () => {
        if (!edit.pending || edit.busy) return;
        Object.assign(edit, edit.pending, { pending: null, compare: false });
        $('edit-reload').hidden = $('edit-rebase').hidden = true;
        editForm.querySelector('.edit-error').textContent = 'Zkontrolujte svoje údaje a znovu uložte.';
        syncEdit();
    });
    async function openActivityTarget(target, signal) {
        if (!mixerPanel.hidden) leaveMixer();
        if (target.playlist_id) {
            if (!await navigate({ workspace: 'playlists' })) return false;
            return window.Vz2IndexPlaylists.open(target.playlist_id, signal);
        }
        const { collection_id, kind, recording_id, segment_id, attachment_id, panel } = target;
        if (segment_id) return navigate({ workspace: 'segments', recording_id, segment_id });
        const available = () => data?.collections.some(c => c.id === collection_id && c.lifecycle === 'active' && c.kind === kind)
            && (!recording_id || data.recordings.some(r => r.id === recording_id && r.collection_id === collection_id && r.lifecycle === 'active'))
            && (!attachment_id || data.attachments.some(a => a.id === attachment_id && a.collection_id === collection_id && a.url));
        if (!available()) await refresh();
        if (signal.aborted) return false;
        if (!available()) throw Error('Položka už není v dostupném katalogu.');
        if (!await navigate({ collection_id, kind })) return false;
        if (recording_id || attachment_id) {
            window.Vz2Layout.revealRecording();
            if (recording_id) {
                if ($('recording-' + recording_id)) indexRecordings.showFile(recording_id);
                else indexRecordings.reveal(recording_id);
            } else $('attachment-body-' + attachment_id)?.closest('article').scrollIntoView({ block: 'nearest' });
        } else if (panel) window.Vz2Layout.revealPanel(panel);
        return true;
    }
    if ($('show-log')) window.Vz2Activity.mount($('activity'), $('show-log'), api, node, openActivityTarget);
    let downloadsPanel;
    async function showOffline() {
        const panel = $('offline-files'), opening = panel.hidden;
        panel.hidden = false;
        downloadsPanel = downloadsPanel || window.Vz2DownloadsPanel.mount(panel.querySelector('.offline-files-list'), () => data);
        downloadsPanel.open(opening);
        $('offline-clear').disabled = false;
    }
    $('show-offline').addEventListener('click', () => showOffline().catch(e => message(e.message, true)));
    $('offline-clear').addEventListener('click', async () => {
        if (!confirm('Odebrat všechny offline kopie tohoto prostředí z prohlížeče?')) return;
        try {
            await window.Vz2Downloads.clear();
            await showOffline();
        } catch (e) { message(e.message, true); }
    });
    $('logout').addEventListener('click', () => {
        document.querySelector('.shell-menu').open = false;
        $('logout-error').hidden = true;
        $('logout-dialog').showModal();
    });
    $('logout-cancel').addEventListener('click', () => $('logout-dialog').close());
    $('logout-confirm').addEventListener('click', async () => {
        const confirmButton = $('logout-confirm');
        if (!await window.Vz2SongMap.canLeave()) return;
        confirmButton.disabled = true;
        try { await api({ action: 'logout' }); revokeSession(); location.href = 'index.php?v=2'; }
        catch (e) { $('logout-error').textContent = e.message; $('logout-error').hidden = false; confirmButton.disabled = false; }
    });
    let connectionProbe;
    const connectionStatus = (text, level = 'error') => window.Vz2Notices.show($('connection-status'), text, level, $('workspace-frame'));
    window.addEventListener('offline', () => {
        connectionProbe?.abort(); connectionProbe = null;
        connectionStatus('Offline · uložené nahrávky můžete dál přehrávat.');
    });
    window.addEventListener('pageshow', event => { if (event.persisted) verifyConnection(); });
    window.addEventListener('online', verifyConnection);
    async function verifyConnection() {
        if (!data || locked) return;
        const generation = catalogSerial;
        connectionProbe?.abort();
        const probe = new AbortController(); connectionProbe = probe;
        const timeout = setTimeout(() => probe.abort(), 8000);
        connectionStatus('Ověřuji připojení k serveru…', 'info');
        try {
            // Reconnecting must not rebuild the catalog or any mounted player.
            const latest = await api(undefined, 'catalog', probe.signal);
            if (probe !== connectionProbe || generation !== catalogSerial || locked) return;
            if (verifySources(latest)) {
                data = latest;
                downloadsPanel?.refresh();
                render();
                if (!mixerPanel.hidden) populateMixes();
            }
            if (connectionProbe === probe) connectionStatus('');
        } catch (e) {
            if (connectionProbe === probe) connectionStatus(e.status === 401 || e.status === 403
                ? 'Přihlášení je potřeba obnovit.'
                : 'Server není dostupný. Uložené nahrávky můžete dál přehrávat.');
        } finally { clearTimeout(timeout); if (connectionProbe === probe) connectionProbe = null; }
    }
    function seekMixerLink() {
        const current = window.MultitrackApp.getState();
        if (mixerSeek && current?.phase === 'ready' && String(current.id) === mixerSeek.id && Number.isFinite(mixerSeek.seconds)) {
            window.MultitrackApp.seek(mixerSeek.seconds); mixerSeek = null;
        }
    }
    document.addEventListener('multitrack:ready', seekMixerLink);
    document.addEventListener('vz2:player-close', closePlayer);
    document.addEventListener('multitrack:selected', e => {
        mixerNotes?.destroy();
        mixerId = String(e.detail.id);
        const recording = data.recordings.find(r => String(r.id) === mixerId);
        mixVersion = signature(recording);
        showMixerConsole(true);
        if (!mixerPanel.hidden) $('mt-play').focus({preventScroll:true});
        if (recording) {
            const title = [mixName(recording), withSource(recording).collection_title].filter(Boolean).join(' · ');
            $('mixer-context').textContent = $('mixer-context').title = title;
        }
        const channels = $('mt-mixer-toggle');
        if (!channels.hidden && $('mt-mixer').hidden) channels.click();
        mixerNotes = window.Vz2Timestamps.mount($('mixer-timestamps'), e.detail.id, mixerAdapter(e.detail.id));
        $('mixer-export').disabled = false;
    });
    document.addEventListener('vz2:timestamps-updated', event => {
        const list = event.detail, recording = data?.recordings.find(r => Number(r.id) === Number(list.recording_id));
        if (!recording || Number(recording.timestamps_revision || 0) > list.timestamps_revision) return;
        if (Number(recording.timestamps_revision || 0) !== Number(list.timestamps_revision)) indexRecordings.reload();
        Object.assign(recording, { timestamps: list.entries, annotations: list.annotations, annotation_version: list.annotation_version,
            timestamps_revision: list.timestamps_revision, duration_ms: list.duration_ms });
        if (list.detached_history_links?.length) {
            const detached = new Map(list.detached_history_links.map(link => [Number(link.id), link]));
            data.recording_links = (data.recording_links || []).flatMap(link => {
                const change = detached.get(Number(link.id));
                if (!change) return [link];
                return change.kept_clip ? [{ ...link, source_recording_id: null, start_timestamp_id: null, end_timestamp_id: null, start_ms: null, end_ms: null, start_body: null, end_body: null }] : [];
            });
            renderedCollection = null;
        }
    });
    window.Vz2App = {
        canReceivePlay: () => !!data && !locked, receivePlay,
        openTimestampEditor(recordingId) {
            const recording = data?.recordings.find(r => String(r.id) === String(recordingId) && r.lifecycle === 'active');
            if (!recording) throw new Error('Nahrávka již není dostupná. Obnovte seznam.');
            return navigate({ workspace: 'rehearsals', collection_id: String(recording.collection_id),
                recording_id: String(recording.id), view: 'looper', edit_timestamps: '1' });
        },
        openRecording(recordingId, timeMs = null) {
            const recording = data?.recordings.find(r => String(r.id) === String(recordingId));
            if (!recording) throw new Error('Nahrávka není v aktuálním seznamu. Obnovte stránku.');
            return navigate({ collection_id: String(recording.collection_id), recording_id: String(recording.id),
                view: recording.kind === 'multitrack' ? 'mixer' : 'looper', ...(timeMs == null ? {} : { time_ms: String(Math.max(0, Number(timeMs) || 0)) }) });
        },
        fileName,
        getCarContext() { return data; },
        clearListenRoute() {
            if (!sharedEntry && qs.get('listen') !== '1') return;
            const params = Object.fromEntries(qs);
            for (const key of ['listen','recording_id','time_ms','view']) delete params[key];
            setRoute(params, true);
        }
    };
    const indexRecordings = window.Vz2IndexRecordings.create({ renderFiles, showOwner, receivePlay, navigate });
    if (share?.available) {
        $('catalog-picker').after(share.button(() => {
            const collection = data?.collections.find(row => row.id === selected);
            if (!collection) return;
            share.present([{label:collection.kind === 'song' ? 'Skladba' : 'Zkouška',
                target:{target:collection.kind,kind:collection.kind,collection_id:collection.id}}]);
        }));
        async function activateShared(params, live) {
            if (!await canNavigate(params) || !live()) return false;
            rememberSurface();
            if (!mixerPanel.hidden) leaveMixer();
            qs = new URLSearchParams(params);
            sharedEntry = true;
            await applyRoute(false);
            return live();
        }
        window.Vz2App.activateShared = activateShared;
        share.register(['song','rehearsal','recording','play','time','range','loop','timestamp','mixer'], {
            async resolve(link, signal) {
                let catalog;
                try { catalog = await api(undefined,'catalog',signal); }
                catch (error) {
                    const prior = data?.recordings.find(r => r.lifecycle === 'active' && r.id === link.recording_id);
                    const file = prior?.files.find(item => share.matches(link,prior.id,item));
                    if (!(error instanceof TypeError) || signal.aborted || locked || !file ||
                        !await window.Vz2Downloads.local(file)) throw error;
                    catalog = data;
                }
                const collection = catalog.collections.find(row => row.id === link.collection_id && row.lifecycle === 'active');
                if (link.kind) {
                    if (collection?.kind !== link.kind) throw share.unavailable();
                    return {collection};
                }
                const audioView = link.view === 'audio';
                const payload = audioView || link.play_id ? await share.resolvePlay(link,'recordings',signal,(fields,at) => ({
                    ...fields,target:'time',view:link.view,listen:link.listen,time_ms:at,collection_id:link.collection_id
                }),indexRecordings.sharePayload(link.play_id ? 'play:'+link.play_id : 'recording:'+link.recording_id,link.source)) : null;
                const recording = catalog.recordings.find(row => row.lifecycle === 'active' &&
                    row.id === (payload?.source.recording_id ?? link.recording_id));
                if (!recording) throw share.unavailable();
                if (link.target === 'mixer') {
                    if (recording.kind !== 'multitrack' || !availableMix(recording)) throw share.unavailable();
                    const manifest = await share.manifest(recording.files);
                    if (manifest !== link.manifest_sha256) throw Object.assign(share.unavailable(),{fallback:{
                        target:'mixer',view:'mixer',recording_id:recording.id,manifest_sha256:manifest,time_ms:0
                    },warning:'Sada stop se změnila. Můžete otevřít aktuální sadu od začátku.'});
                    return {recording};
                }
                const file = recording.files.find(item => payload
                    ? item.id === payload.file.id && item.sha256 === payload.file.sha256 && item.url
                    : share.matches(link,recording.id,item));
                if (recording.kind !== 'single') throw share.unavailable();
                if (!file) {
                    const replacement = !payload && recording.files.find(item => item.url);
                    if (!replacement) throw share.unavailable();
                    throw Object.assign(share.unavailable(),{fallback:{
                        ...share.physical(recording.id,replacement),target:'time',view:'looper',listen:link.listen,time_ms:0
                    },warning:'Verze zdroje se změnila. Můžete otevřít dostupnou nahrávku od začátku.'});
                }
                let marker;
                if (link.timestamp_id) {
                    const list = await window.Vz2TimestampStore.load(recording.id);
                    marker = window.Vz2TimestampModel.items(list).find(row => row.timestamp_id === link.timestamp_id);
                    if (!marker || link.listen && marker.kind !== 'take') throw Object.assign(share.unavailable(),{fallback:{
                        ...share.physical(recording.id,file),target:'time',view:'looper',listen:link.listen,time_ms:0
                    },warning:'Značka už není dostupná. Můžete otevřít celou nahrávku.'});
                }
                const ranges = link.end_ms === undefined ? null : {start:link.start_ms,end:link.end_ms};
                const position = link.time_ms ?? link.start_ms ?? marker?.start_ms ??
                    (payload ? payload.source.start_ms ?? 0 : undefined);
                if (payload && position !== undefined) {
                    const bounds = window.Vz2PlaySource.bounds(window.Vz2PlaySource.snapshot(payload));
                    if (position < bounds.start || bounds.end !== null && position > bounds.end ||
                        ranges && bounds.end !== null && ranges.end > bounds.end) throw share.unavailable();
                }
                const owner = collection && payload && (collection.id === payload.item.song_id ||
                    collection.id === payload.item.rehearsal_id || collection.id === recording.collection_id)
                    ? collection : catalog.collections.find(row => row.id === recording.collection_id && row.lifecycle === 'active');
                if (link.collection_id && owner?.id !== link.collection_id)
                    throw share.unavailable();
                if (!owner || position !== undefined && file.duration_ms != null && position > file.duration_ms) throw share.unavailable();
                return {recording,file,payload,collection:owner,marker,position,range:ranges};
            },
            async apply(link, plan, job) {
                const {collection,recording,file,payload,marker,position,range} = plan;
                if (link.target === 'mixer') {
                    const known = data.recordings.find(row => row.id === recording.id);
                    if (!known || signature(known) !== signature(recording)) throw share.unavailable();
                    return openMix(known,link.time_ms,job);
                }
                if (link.listen) {
                    await window.Vz2SegmentsSource.checkPhysical(file, recording.id, job.signal);
                    if (!job.live()) return false;
                    if (payload) {
                        // Shared times use the physical file axis. The queue seeks relative to its item.
                        const relative = position - (payload.source.start_ms ?? 0);
                        return window.Vz2CarMode.openPlay(recording,payload,relative,job.signal,true);
                    }
                    return window.Vz2CarMode.openRecording(recording, {}, position ?? 0, job.signal, true);
                }
                const route = {collection_id:collection.id,kind:collection.kind};
                if (link.kind) {
                    if (!await activateShared(route,job.live)) return false;
                    $('catalog-picker').focus();
                    return true;
                }
                if (!await canNavigate(route) || !job.live()) return false;
                if (link.view === 'audio' && payload?.item.kind !== 'rehearsal_recording') {
                    if (!await activateShared(route,job.live)) return false;
                    window.Vz2Layout.revealRecording();
                    await indexRecordings.openShared(payload,position,job.live);
                    if (payload.alternative && job.live()) message('Otevřen alternativní zdroj se stejnou časovou osou.');
                    return job.live();
                }
                const transportSequence = window.Vz2Playback.sequence();
                const opened = await window.Vz2Player.openLooper(withSource(recording),file,0,true,null,{
                    signal:job.signal, protectDraft:!!range || !!marker,
                    valid:() => job.live() && transportSequence === window.Vz2Playback.sequence(),
                    async prepare(signal) {
                        await window.Vz2SegmentsSource.checkPhysical(file,recording.id,signal);
                        if (marker) {
                            const fresh = await window.Vz2TimestampStore.reload(recording.id);
                            const match = window.Vz2TimestampModel.items(fresh).find(item => item.id === marker.id);
                            if (!match || match.start_ms !== marker.start_ms || match.end_ms !== marker.end_ms) throw share.unavailable();
                        }
                    },
                    selection(duration) {
                        if (position > duration || range?.end > duration) throw share.unavailable();
                        return {range, position_ms:position ?? 0,marker:marker?.id,loop:link.target === 'loop'};
                    }
                });
                if (!opened || !job.live() || !await activateShared(route,job.live)) return false;
                window.Vz2CarMode.close();
                $('player-title')?.focus();
                if (payload?.alternative) message('Otevřen alternativní zdroj se stejnou časovou osou.');
                return true;
            }
        });
    }
    const initialise = () => refresh().catch(e => { window.Vz2Boot?.fail(); stopMixer(); message(e.message, true); $('content').replaceChildren(node('p', 'Seznam se nepodařilo načíst.')); });
    // All index scripts use defer. During this script readyState is already
    // interactive, but the routing modules after it may still be downloading.
    document.addEventListener('DOMContentLoaded', initialise, { once: true });
}());
