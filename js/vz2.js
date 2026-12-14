(function () {
    'use strict';
    const cfg = window.VZ2;
    let qs = new URLSearchParams(location.search);
    let data, selected, kind = 'song', edit, move, logBefore, mixerId = null;
    let navigationSerial = 0, catalogSerial = 0, mixerSeek = null;
    let renderedCollection, renderedData;
    const collectionMemory = { song: null, rehearsal: null };
    try { const saved = JSON.parse(localStorage.getItem(cfg.cachePrefix + 'workspaces:collections')); for (const k of Object.keys(collectionMemory)) if (saved?.[k] != null) collectionMemory[k] = String(saved[k]); } catch (_) { /* First visit / private storage. */ }
    const surfaceMemory = new Map(), catalogMemory = { song: { scroll: 0 }, rehearsal: { scroll: 0 } };
    const audioSources = [];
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
        const host = $('message'); host.replaceChildren(); host.className = error ? 'error' : '';
        if (!text) return;
        const close = button('×', () => message(''), 'message-close');
        close.setAttribute('aria-label', 'Zavřít hlášení'); close.title = 'Zavřít hlášení';
        host.append(node('span', text, 'message-text'), close);
    }
    function recordingActionsDialog(recording) {
        const dialog = node('dialog', undefined, 'recording-actions-dialog');
        dialog.id = 'recording-actions-' + recording.id;
        const titleId = 'recording-actions-title-' + recording.id;
        dialog.setAttribute('aria-labelledby', titleId);
        const header = node('div', undefined, 'dialog-header');
        const heading = node('div');
        const title = node('h2', 'Akce nahrávky'); title.id = titleId;
        heading.append(title, node('p', recordingName(recording), 'recording-actions-context'));
        if (recording.title) heading.append(node('small', recording.title, 'vz2-attribution'));
        const close = button('×', () => dialog.close(), 'modal-close');
        close.setAttribute('aria-label', 'Zavřít akce nahrávky'); close.title = 'Zavřít';
        const help = window.Vz2CardHelp?.createTrigger(recording.kind === 'multitrack' ? 'multitrack' : 'recording_management');
        header.append(heading);
        if (help) header.append(help);
        header.append(close);
        const options = node('div', undefined, 'recording-action-options');
        const section = (cls, icon, name, description) => {
            const card = node('section', undefined, 'recording-action-card ' + cls);
            const cardHeading = node('div', undefined, 'recording-action-heading');
            const symbol = node('i', undefined, 'ti ti-' + icon); symbol.setAttribute('aria-hidden', 'true');
            const copy = node('div'); copy.append(node('h3', name), node('p', description));
            const actions = node('div', undefined, 'recording-action-buttons');
            cardHeading.append(symbol, copy); card.append(cardHeading, actions);
            return { card, actions };
        };
        const fileNames = recording.files.map(fileName).join(', ');
        const file = section('recording-action-files', 'file-download', 'Soubor', fileNames || 'Soubor není dostupný.');
        const danger = section('recording-action-danger', 'alert-triangle', 'Odstranění', 'Audio lze odstranit se zachováním zápisu, nebo smazat celou nahrávku.');
        const footer = node('div', undefined, 'recording-action-footer');
        footer.append(button('Zavřít', () => dialog.close()));
        dialog.append(header, options, footer);
        dialog.addEventListener('click', e => {
            if (e.target === dialog) {
                const box = dialog.getBoundingClientRect();
                if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
            }
        });
        dialog.addEventListener('click', e => {
            if (!e.target.closest('.recording-action-buttons > button, .recording-action-buttons > a')) return;
            dialog.close();
            // Editors are separate modal dialogs. Once an editor is closed, return
            // to this recording's actions (using the freshly rendered dialog when
            // saving the edit refreshed the catalog).
            queueMicrotask(() => {
                const child = Array.from(document.querySelectorAll('dialog[open]')).find(candidate => candidate !== dialog);
                if (!child) return;
                const restore = () => {
                    // The conflict reload flow closes and immediately reopens the
                    // same editor, so wait for its final close in that case.
                    if (child.open) { child.addEventListener('close', restore, { once: true }); return; }
                    queueMicrotask(() => {
                        if (document.querySelector('dialog[open]')) return;
                        const current = $('recording-actions-' + recording.id);
                        if (!current?.isConnected || current.open) return;
                        current.showModal();
                        current.querySelector('.modal-close')?.focus();
                    });
                };
                child.addEventListener('close', restore, { once: true });
            });
        }, true);
        const toggle = recordingIconButton('Další', 'dots', () => { dialog.showModal(); close.focus(); }, 'recording-menu-toggle');
        toggle.setAttribute('aria-haspopup', 'dialog'); toggle.setAttribute('aria-controls', dialog.id);
        return {
            dialog, toggle, fileActions: file.actions, dangerActions: danger.actions,
            finish() {
                [file, danger].forEach(group => { if (group.actions.childElementCount) options.append(group.card); });
                document.body.append(dialog);
            }
        };
    }
    let locked = false;
    function revokeSession() {
        if (locked) return;
        locked = true;
        ++catalogSerial; ++navigationSerial;
        window.Vz2Playback.revoke();
        window.Vz2Downloads.revoke();
        window.Vz2CarMode?.close();
        stopMixer();
        window.Vz2Player.closeLooper();
        audioSources.splice(0).forEach(release => release());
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
    const selector = $('mixer-recording'), mix = window.MultitrackApp;
    const availableMix = r => r.kind === 'multitrack' && r.lifecycle === 'active' && r.files.some(f => f.url);
    const signature = r => JSON.stringify(r?.files.map(f => [String(f.id), f.sha256, Number(f.byte_size), !!f.url]));
    let mixRequest = 0, mixVersion, previousFocus;
    function populateMixes(preferred) {
        const choices = data.recordings.filter(availableMix);
        selector.replaceChildren(...choices.map(r => new Option([withSource(r).collection_title, recordingName(r)].filter(Boolean).join(' · '), r.id)));
        if (!choices.length) selector.add(new Option('Žádná dostupná nahrávka', ''));
        selector.disabled = $('mixer-load').disabled = !choices.length;
        const id = preferred || mixerId || mix.lastId();
        if (choices.some(r => String(r.id) === String(id))) selector.value = String(id);
    }
    function enterMixer(preferred) {
        if (!data || locked) return;
        if (mixerPanel.hidden) {
            previousFocus = document.activeElement;
            window.Vz2Playback.pauseActive();
            window.Vz2Layout.closeCatalog();
            document.querySelector('.shell-menu').open = false;
            document.body.classList.add('mix-workspace');
            mixerPanel.hidden = false;
        }
        populateMixes(preferred);
        $('mixer-back').focus();
    }
    function leaveMixer() {
        mix.pause();
        mixerPanel.hidden = true;
        document.body.classList.remove('mix-workspace');
        previousFocus?.focus?.({preventScroll:true});
        window.dispatchEvent(new Event('resize'));
    }
    async function openMix(recording, milliseconds, listen = false) {
        if (locked || !availableMix(recording)) { message('Sada není dostupná.', true); return false; }
        const id = String(recording.id), version = signature(recording);
        const serial = ++mixRequest;
        mix.cancelCandidate();
        const seconds = milliseconds == null ? null : Math.max(0, Number(milliseconds) / 1000);
        const same = mixerId === id && version === mixVersion && mix.getState()?.phase === 'ready';
        const permit = same ? () => true : await window.Vz2TimestampEditor.permit(mixerNotes);
        if (!permit || serial !== mixRequest) return false;
        if (!listen) enterMixer(id);
        if (same) {
            if (Number.isFinite(seconds)) { window.Vz2TimestampPlayback.clear(mixerNotes); mix.seek(seconds); }
            return true;
        }
        const valid = () => !locked && serial === mixRequest && permit() && data?.recordings.some(r =>
            String(r.id) === id && availableMix(r) && signature(r) === version);
        try {
            if (!valid()) return false;
            mixerSeek = { id, seconds };
            const matches = tracks => tracks.length === recording.files.length && new Set(tracks.map(t => String(t.fileId))).size === tracks.length && tracks.every(t =>
                recording.files.some(f => String(f.id) === String(t.fileId) && f.sha256 && f.sha256 === t.sha256 &&
                    Number(f.byte_size) === Number(t.byteSize) && !!f.url === !t.unavailable));
            mix.openCatalog(recording, { valid, matches });
            return true;
        } catch (e) {
            if (serial === mixRequest) { $('mt-notice').hidden = false; $('mt-notice').textContent = e.message; }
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
    $('mixer-load').onclick = () => {
        const target = data.recordings.find(r => String(r.id) === selector.value);
        if (target) void openMix(target);
    };
    $('mixer-options').querySelector('.toolbar').prepend($('mt-offline'));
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
        $('mt-mute').firstElementChild.className = muted ? 'ti ti-volume-off' : 'ti ti-volume';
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
        $('mixer-context').textContent = '';
    }
    function setRoute(params, replace = false) {
        const url = new URL('index.php', location.href);
        url.search = new URLSearchParams({ v: '2', ...params });
        if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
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
        if (params.listen === '1') route.listen = '1';
        if (selected != null) route.collection_id = String(selected);
        if (next.workspace === 'segments' && params.recording_id) {
            route.recording_id = params.recording_id;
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
        setRoute(route, true);
        openRecording = openRecording && canOpenPlayer;
        const nextMixer = !next.editTimestamps && openRecording && target?.kind === 'multitrack' && target.lifecycle === 'active' ? String(target.id) : null;
        const nextCarAudio = openRecording && params.listen === '1' && matchMedia('(max-width: 767px)').matches
            && target?.kind === 'single' && target.lifecycle === 'active' && target.files.some(file => file.url) ? String(target.id) : null;
        const looperFile = target?.kind === 'single' && target.files[0]?.url ? target.files[0] : null;
        const nextLooper = !nextCarAudio && openRecording && target?.lifecycle === 'active'
            && (next.editTimestamps || looperFile && params.view === 'looper') ? String(target.id) : null;
        const rebuild = renderedCollection !== selected || renderedData !== data;
        if (rebuild) render();
        window.Vz2Layout.showWorkspace(next.workspace);
        if (route.segment_id) document.dispatchEvent(new Event('vz2:segments-route'));
        if (rebuild && !next.auxiliary) {
            $('panel-recordings').querySelector('.panel-body').scrollTop = surfaceMemory.get(String(selected))?.recordings || 0;
            $('collections').scrollTop = catalogMemory[kind].scroll;
        }
        if (target && openRecording && !next.auxiliary && !next.editTimestamps) window.Vz2Layout.revealRecording();
        if (params.recording_id && !target) message('Odkazovaná nahrávka již neexistuje.', true);
        window.Vz2Boot?.ready();
        document.dispatchEvent(new Event('vz2:car-context'));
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
        if (nextMixer) await openMix(target, params.time_ms, params.listen === '1' && matchMedia('(max-width: 767px)').matches);
    }
    function withSource(recording) {
        return { ...recording, collection_title: data.collections.find(c => String(c.id) === String(recording.collection_id))?.title || '' };
    }
    async function closePlayer() {
        const permit = await window.Vz2Player.permit();
        if (!permit?.()) return;
        window.Vz2Player.closeLooper();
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
            const next = byId.get(String(r.id));
            for (const f of r.files) if (!next?.files.some(n => n.url && n.id === f.id && n.sha256 === f.sha256)) window.Vz2Downloads.revoke(f);

            if (mixerId === String(r.id)) {
                if (next?.lifecycle === 'active') {
                    ++mixRequest; mix.destroy(); mixVersion = null;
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
        verifySources(latest);
        data = latest;
        if (!mixerPanel.hidden) populateMixes();
        await applyRoute(initial);
    }
    const recordingsReload = $('recordings-reload');
    recordingsReload.addEventListener('click', async () => {
        recordingsReload.disabled = true;
        try { await refresh(); }
        catch (e) { message(e.message, true); }
        finally { recordingsReload.disabled = false; }
    });
    async function mutate(fields) { await api(fields); message('Uloženo.'); await refresh(); }
    function reorderControls(parent, list, item, params, afterReorder) {
        if (!cfg.write || !cfg.canReorder) return;
        const index = list.indexOf(item);
        [-1, 1].forEach(delta => {
            const b = button(delta < 0 ? '↑' : '↓', async () => {
                const ids = list.map(x => Number(x.id));
                [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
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
    function moveControl(parent, item, type) {
        if (!cfg.write || !item.can_move) return;
        parent.append(button('Přesunout', () => {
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
        }));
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
    async function receivePlay(job) {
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
        return window.Vz2Player.openLooper(withSource(recording), file, 0, true, null, {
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
                return { range, position_ms:!from && !range ? null : Math.min(b.end, converted.position_ms),
                    warning:fallback ? 'Přesnou pozici nelze převést. Otevírám na začátku zahrání.' : '' };
            }
        }).catch(e => {
            if (valid()) message(e.message, true);
            throw e;
        });
    }

    // Existing catalogue rows remain in place until the stage 6 list migration.
    async function transferInline(recording, audio, range = null) {
        const file = recording.files[0], seq = window.Vz2Playback.sequence();
        const active = window.Vz2Playback.current();
        const wasPlaying = !audio.paused;
        const valid = () => !locked && audio.isConnected && seq === window.Vz2Playback.sequence()
            && (!wasPlaying || active?.current() && !audio.paused)
            && data.recordings.some(r => r.id === recording.id && r.lifecycle === 'active' && signature(r) === signature(recording));
        try {
            const ok = await window.Vz2Player.openLooper(withSource(recording), file, 0, true, null, {
                valid,
                async prepare(signal) {
                    let latest;
                    try { latest = await api(null, 'catalog', signal); }
                    catch (e) {
                        if (e instanceof TypeError && !signal.aborted && await window.Vz2Downloads.local(file)) return;
                        throw e;
                    }
                    if (!latest.recordings.some(r => r.id === recording.id && r.lifecycle === 'active' && signature(r) === signature(recording))) {
                        if (!signal.aborted && verifySources(latest)) { data = latest; render(); }
                        throw Error('Zdroj se změnil. Obnovte seznam.');
                    }
                },
                selection(duration) {
                    const start = range?.start ?? 0, end = Math.min(duration, range?.end ?? duration);
                    if (start < 0 || start >= end) throw Error('Neplatné hranice zahrání.');
                    const p = wasPlaying || audio.played.length || audio.currentTime || range
                        ? Math.min(end, Math.max(start, Math.round(audio.currentTime * 1000))) : null;
                    return { position_ms:p, range:range && {start,end} };
                }
            });
            if (ok && wasPlaying && valid()) window.Vz2Playback.pause(audio);
        } catch (e) { message(e.message, true); }
    }
    function singlePlayer(parent, file, recording, actions, menuActions) {
        if (!file?.url) return;
        const audio = node('audio'); audio.preload = 'none';
        let source, offlineSaved = false;
        audioSources.push(() => { unwatch(); source?.release(); source = null; });
        const sourceStatus = node('small', 'Ověřuji místní kopii…', 'recording-audio-source vz2-attribution');
        parent.append(sourceStatus);
        const updateSource = () => { audio.dispatchEvent(new Event('vz2:source-change')); sourceStatus.textContent = (offlineSaved ? 'Uloženo v zařízení · ' : '') + (audio.dataset.source === 'offline' ? 'Přehrávání ze zařízení' : 'Přehrávání ze sítě'); };
        const useLocal = blob => {
            const url = window.Vz2Offline.useBlob(audio, blob, text => message(text, true));
            source?.release();
            source = { release: () => URL.revokeObjectURL(url) };
            updateSource();
        };
        const cache = button('Podržet v zařízení', async () => {
            await sourceReady;
            const current = await window.Vz2Downloads.local(file);
            if (current) {
                if (!confirm('Odebrat místní kopii z tohoto prohlížeče?')) return;
                await window.Vz2Downloads.removeKey(window.Vz2Downloads.key(file)); setCacheLabel('Podržet v zařízení');
            } else {
                setCacheLabel('Stahuji do zařízení…');
                try {
                    const blob = await window.Vz2Downloads.enqueue(file);
                    if (audio.isConnected && audio.dataset.source !== 'offline') useLocal(blob);
                    setCacheLabel('Odebrat ze zařízení', true);
                } catch (error) { setCacheLabel('Podržet v zařízení'); throw error; }
            }
        }, 'recording-text-action recording-offline');
        const setCacheLabel = (label, saved = false) => {
            cache.setAttribute('aria-label', label); cache.title = label;
            cache.setAttribute('aria-pressed', String(saved));
            cache.textContent = label;
            offlineSaved = saved;
            if (audio.hasAttribute('src')) updateSource();
        };
        const unwatch = window.Vz2Downloads.watch(file, audio, (saved, blob) => {
            if (saved && audio.dataset.source === 'web') useLocal(blob);
            setCacheLabel(saved ? 'Odebrat ze zařízení' : 'Podržet v zařízení', saved);
        });
        cache.setAttribute('aria-pressed', 'false');
        actions.append(cache);
        const sourceReady = window.Vz2Downloads.source(file).then(next => {
            if (locked || !audio.isConnected) { next.release(); return; }
            source = next; audio.src = next.url; audio.dataset.source = next.local ? 'offline' : 'web'; updateSource();
            if (next.local) setCacheLabel('Odebrat ze zařízení', true);
            if (next.storageError) { setCacheLabel('Offline úložiště není dostupné'); cache.disabled = true; }
        }).catch(e => {
            // Access can be revoked while the passive catalogue read is in flight.
            if (locked || !audio.isConnected) return;
            sourceStatus.textContent = e.message;
            cache.disabled = true;
        });
        const seek = () => {
            const seconds = Number(qs.get('time_ms') || 0) / 1000;
            if (String(recording.id) === qs.get('recording_id') && Number.isFinite(seconds)) audio.currentTime = Math.min(audio.duration || 0, Math.max(0, seconds));
        };
        audio.addEventListener('loadedmetadata', seek, { once: true });
        menuActions.append(button('Kopírovat odkaz na čas', () => window.Vz2CarMode.openShare(recording.id, '', Math.round(audio.currentTime * 1000))));
        return {
            audio,
            source: () => audio.dataset.source,
            cache,
            file,
            prepare: async () => { await sourceReady; if (!source || locked) throw Error('Nahrávka již není dostupná.'); if (audio.preload === 'none') { audio.preload = 'metadata'; audio.load(); } },
            isPlaying: () => !audio.paused && !audio.ended,
            pause: () => window.Vz2Playback.pause(audio),
            play: () => window.Vz2Playback.play(audio, async () => { await sourceReady; return !!source && !locked && audio.isConnected; }),
            isLoading: () => audio.dataset.sourceSwitching === 'true',
            canPlay: () => audio.isConnected && audio.readyState >= 1 && !audio.error,
            currentTimeMs: () => Math.round(audio.currentTime * 1000),
            durationMs: () => Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : null,
            seek: ms => { audio.currentTime = ms / 1000; },
            playRange: async (start, end, ticket) => {
                if (!audio.isConnected) throw new Error('Přehrávač již není otevřený.');
                audio.currentTime = start / 1000;
                await (ticket ? window.Vz2Playback.startMedia(audio, ticket) : window.Vz2Playback.play(audio));
            }
        };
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
    function recordingCard(r, list, collection) {
        const card = node('article', undefined, 'recording-card'); card.id = 'recording-' + r.id;
        const body = node('div', undefined, 'recording-body'); body.id = 'recording-body-' + r.id;
        let adapter;
        const prepareAudio = () => {
            if (adapter?.audio?.preload === 'none') {
                adapter.audio.preload = 'metadata';
                adapter.audio.load();
            }
        };
        const primaryName = recordingName(r);
        const title = node('span', primaryName, 'recording-title');
        title.title = r.files.map(fileName).filter(Boolean).join(', ') || primaryName;
        const meta = node('small', r.duration_ms == null ? 'délka nezjištěna' : time(r.duration_ms), 'recording-duration');
        const toggle = node('button', undefined, 'recording-toggle'); toggle.type = 'button';
        toggle.append(title, meta); toggle.setAttribute('aria-controls', body.id);
        const id = String(r.id);
        function setExpanded(open) {
            body.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
            if (open) expandedRecordings.add(id); else expandedRecordings.delete(id);
            if (open && body.isConnected) prepareAudio();
        }
        setExpanded(expandedRecordings.has(id));
        toggle.addEventListener('click', () => setExpanded(body.hidden));
        const heading = node('div', undefined, 'recording-heading');
        heading.append(toggle);
        card.append(heading);
        if (r.lifecycle === 'active') window.Vz2Downloads.markLocal(title, r.files);

        const caption = node('div', undefined, 'recording-caption');
        const canEditCaption = cfg.write && r.can_edit;
        if (r.title || canEditCaption) {
            caption.append(node('span', r.title || 'Přidat popisek', 'recording-caption-text' + (r.title ? '' : ' is-empty')));
            if (canEditCaption) {
                const editCaption = button('✎', () => openEdit(r, 'recording'), 'recording-caption-edit');
                editCaption.setAttribute('aria-label', r.title ? 'Upravit krátký popisek' : 'Přidat krátký popisek');
                editCaption.title = editCaption.getAttribute('aria-label');
                editCaption.setAttribute('aria-haspopup', 'dialog'); editCaption.setAttribute('aria-controls', 'editor');
                caption.append(editCaption);
            }
        }
        caption.append(node('small', 'Vložil ' + r.author, 'recording-author vz2-attribution'));
        const audioState = r.lifecycle === 'active' ? r.audio_state : r.lifecycle;
        const singleFile = r.kind === 'single' ? r.files[0] : null;
        const status = node('p', undefined, 'recording-status');
        if (singleFile && r.lifecycle === 'active') {
            if (audioState === 'deleted') status.append(node('span', state(audioState), 'recording-deleted'));
            else if (audioState !== 'available') status.append(node('span', state(audioState)));
        } else if (audioState !== 'available') status.append(node('span', state(audioState)));
        status.dataset.state = audioState;
        const description = node('div', undefined, 'recording-description');
        if (status.textContent) description.append(status);
        if (description.childElementCount) body.append(description);
        if (r.summary) body.append(node('p', r.summary, 'recording-summary'));
        if (r.summary_author) body.append(node('small', 'Souhrn: ' + r.summary_author + (r.summary_editor ? ' · upravil/a ' + r.summary_editor : ''), 'vz2-attribution'));
        const actions = node('div', undefined, 'action-list recording-actions');
        actions.setAttribute('role', 'toolbar'); actions.setAttribute('aria-label', 'Akce nahrávky ' + primaryName);
        const recordingMenu = recordingActionsDialog(r);
        const fileActions = recordingMenu.fileActions;
        const dangerActions = recordingMenu.dangerActions;
        if (!r.title && cfg.write && r.can_edit) fileActions.append(button('Přidat popisek', () => openEdit(r, 'recording')));
        if (r.lifecycle === 'active' && r.kind === 'single') adapter = singlePlayer(body, r.files[0], r, actions, fileActions);
        const mixed = mixerId === String(r.id);
        if (r.lifecycle === 'active' && r.kind === 'single' && r.files[0]?.url) actions.insertBefore(button('Otevřít v editoru', async () => {
            await transferInline(r, adapter.audio);
        }, 'recording-text-action recording-looper-entry'), adapter.cache);
        const inlinePlayer = adapter?.audio ? window.Vz2Audio.mount(adapter.audio, {
            file: adapter.file, prepare: async () => { await adapter.prepare(); return true; }, inlineControls: true, knownDurationMs: r.duration_ms, label: primaryName, minimal: true
        }) : null;
        if (inlinePlayer) audioSources.push(inlinePlayer.unwatch);
        if (r.lifecycle === 'active' && r.kind === 'multitrack') actions.append(recordingIconButton('Otevřít v Mixéru', 'adjustments-horizontal', async () => {
            await navigate({ collection_id: String(r.collection_id), recording_id: String(r.id), view: 'mixer' });
        }));
        if (r.lifecycle === 'active' && r.files.some(file => file.url)) {
            actions.append(recordingIconButton('Poslech v autě', 'car', () => window.Vz2CarMode.openRecording(r), 'recording-car-entry'));
        }
        if (mixed) {
            mixerPanel.querySelector('#mixer-context').textContent = (collection.kind === 'song' ? 'Skladba: ' : 'Zkouška: ') + collection.title;
            mixerPanel.querySelector('#mt-playing-name').textContent = primaryName;
        }
        const files = node('ul', undefined, 'files');
        r.files.forEach(f => {
            const li = node('li', fileName(f) + (f.url ? '' : ' · ' + state(f.state)));
            if (f.url) fileActions.append(fileLink(f));
            if (cfg.write && r.can_edit) fileActions.append(button(r.files.length > 1 ? 'Přejmenovat soubor: ' + fileName(f) : 'Přejmenovat soubor', () => openEdit(f, 'track', r)));
            if (cfg.write && r.can_replace && r.lifecycle === 'active' && ['available', 'deleted', 'missing'].includes(f.state))
                fileActions.append(button((f.state === 'deleted' || f.state === 'missing' ? 'Nahrát náhradu' : 'Nahradit soubor') + (r.files.length > 1 ? ': ' + fileName(f) : ''), () => openAudioReplacement(r, f)));
            if (r.kind !== 'single') {
                if (cfg.write && cfg.canReorder && r.can_edit && r.files.length > 1) {
                    li.classList.add('recording-track-row');
                    const label = node('span', li.textContent, 'recording-track-label');
                    li.replaceChildren(label);
                    const controls = node('div', undefined, 'recording-track-order');
                    reorderControls(controls, r.files, f, { scope: 'tracks', recording_id: Number(r.id), revision: Number(r.revision) });
                    li.append(controls);
                }
                if (r.lifecycle === 'active') window.Vz2Downloads.markLocal(li.querySelector('.recording-track-label') || li, [f]);
                files.append(li);
            }
        });
        if (files.childElementCount) body.append(files);
        moveControl(fileActions, r, 'recording');
        if (cfg.write && r.can_remove && r.audio_state !== 'deleted') dangerActions.append(button('Odstranit audio', () => remove(r, 'recording'), 'danger'));
        if (cfg.write && r.can_remove) dangerActions.append(button('Úplně smazat', () => remove(r, 'recording', true), 'danger'));
        if (cfg.write && cfg.canReorder) {
            const controls = node('div', undefined, 'recording-order-controls');
            reorderControls(controls, list, r, { scope: 'recordings', collection_id: Number(collection.id), revision: Number(collection.recordings_revision) });
            heading.append(controls);
        }
        if (fileActions.childElementCount || dangerActions.childElementCount) {
            recordingMenu.finish(); actions.append(recordingMenu.toggle);
        }
        body.prepend(...[inlinePlayer?.root, actions.childElementCount ? actions : null].filter(Boolean));
        if (r.title || canEditCaption) card.append(caption);
        else body.prepend(node('small', 'Vložil ' + r.author, 'recording-author vz2-attribution'));
        if (!body.hidden) prepareAudio();
        card.append(body);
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
                form.querySelector('.upload-error').textContent = text; message(text, true);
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
            if (recording.lifecycle === 'active') window.Vz2Downloads.markLocal(toggle.querySelector('.recording-title'), recording.files);
            let audio, player;
            const prepareAudio = () => {
                if (audio?.preload === 'none') { audio.preload = 'metadata'; void player.prepare(); }
            };
            const setExpanded = open => {
                body.hidden = !open; toggle.setAttribute('aria-expanded', String(open));
                if (open) expandedLinkedRecordings.add(key); else expandedLinkedRecordings.delete(key);
                if (open) prepareAudio();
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
            const file = recording.kind === 'single' ? recording.files[0] : null;
            if (playable && file?.url) {
                player = window.Vz2Audio.mountFile(file, {
                    start: hasRange ? link.start_ms / 1000 : 0,
                    end: hasRange ? link.end_ms / 1000 : undefined,
                    knownDurationMs: recording.duration_ms,
                    label: name, inlineControls: true
                });
                audio = player.audio;
                audio.setAttribute('aria-label', (hasRange ? 'Přehrát úsek ' : 'Přehrát nahrávku ') + name);
                audioSources.push(player.destroy); body.append(player.root);
            } else if (playable && recording.kind === 'multitrack') {
                body.append(node('p', 'Přehrávání vícestopé nahrávky je v mixéru.', 'linked-recording-context'));
            }
            const actions = node('div', undefined, 'action-list linked-recording-actions');
            const open = button(recording.kind === 'multitrack' ? 'Otevřít v mixéru' : 'Otevřít v editoru', async () => {
                if (audio) return transferInline(recording, audio, hasRange ? {start:link.start_ms, end:link.end_ms} : null);
                await navigate({
                    workspace: collection.kind === 'rehearsal' ? 'rehearsals' : 'songs', kind: collection.kind,
                    collection_id: String(collection.id), keep_collection: '1',
                    recording_id: String(recording.id), view: recording.kind === 'multitrack' ? 'mixer' : 'looper',
                    ...(hasRange ? {time_ms: String(link.start_ms)} : {})
                });
            });
            open.disabled = !playable;
            const source = button(owner.kind === 'rehearsal' ? 'Najít ve zkoušce' : 'Otevřít ve skladbě', async () => {
                const changed = await navigate({ workspace: owner.kind === 'rehearsal' ? 'rehearsals' : 'songs', kind: owner.kind, collection_id: String(owner.id) });
                if (!changed) return;
                window.Vz2Layout.revealRecording();
                const sourceCard = $('recording-' + recording.id);
                const disclosure = sourceCard?.querySelector('.recording-toggle');
                if (disclosure?.getAttribute('aria-expanded') === 'false') disclosure.click();
                sourceCard?.scrollIntoView({ block: 'nearest' });
            });
            actions.append(open, source);
            body.append(actions);
            if (!body.hidden) prepareAudio();
            item.append(body); return item;
        }
        if (collection.kind === 'song') {
            const groups = new Map();
            rows.forEach(row => {
                const id = String(row.recording.id);
                if (!groups.has(id)) groups.set(id, []);
                groups.get(id).push(row);
            });
            groups.forEach(group => {
                const { recording, owner } = group[0];
                const item = node('li', undefined, 'linked-recording-group');
                const header = node('div', undefined, 'linked-recording-group-header');
                const heading = node('h4', recordingName(recording), 'linked-recording-group-title');
                if (recording.lifecycle === 'active') window.Vz2Downloads.markLocal(heading, recording.files);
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
    function render() {
        const liveIds = new Set(data.recordings.map(r => String(r.id)));
        for (const id of expandedRecordings) if (!liveIds.has(id)) expandedRecordings.delete(id);
        const liveAttachmentIds = new Set(data.attachments.map(a => String(a.id)));
        for (const id of expandedAttachments) if (!liveAttachmentIds.has(id)) expandedAttachments.delete(id);
        document.querySelectorAll('.recording-actions-dialog').forEach(dialog => dialog.remove());
        audioSources.splice(0).forEach(release => release());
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
            if (cfg.write && c.can_edit) popover.append(button('Přejmenovat', () => openEdit(c, 'collection')));
            if (cfg.write && cfg.admin) popover.append(button('Smazat', () => remove(c, 'collection', true), 'danger'));
            menu.append(popover); row.append(menu);
            $('collections').append(row);
        });
        // Players live outside the catalogue; rebuilding cards cannot detach them.
        const content = $('content'); content.replaceChildren();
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
        if (!c) content.append(node('h1', 'Zatím tu nic není'), node('p', 'Vytvořte skladbu nebo zkoušku. Audio můžete přidat později.'));
        else {
            content.append(node('small', 'Vytvořil/a ' + c.author, 'collection-attribution vz2-attribution'));
            const linked = linkedRecordingRows(c);
            if (!recordings.length) content.append(node('p', linked.length ? 'V této složce nejsou vlastní nahrávky.' : 'Tento celek zatím nemá žádné nahrávky.'));
            recordings.forEach(r => content.append(recordingCard(r, recordings, c)));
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
                if (cfg.write && a.can_edit) actions.append(button('Upravit', () => openEdit(a, 'attachment')));
                moveControl(actions, a, 'attachment');
                if (cfg.write && a.can_remove) actions.append(button(a.state === 'deleted' ? 'Smazat položku' : 'Odstranit přílohu', () => remove(a, 'attachment'), 'danger'));
                if (actions.childElementCount) body.append(actions);
                setExpanded(expandedAttachments.has(id));
                card.append(body); content.append(card);
            });
            renderLinkedRecordings(content, c, linked);
        }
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
    $('looper-compare-segments').addEventListener('click', () => {
        const recording = data?.recordings.find(r => String(r.id) === window.Vz2Player.getState()?.id);
        if (!recording) return;
        navigate({ workspace: 'segments', kind, collection_id: String(selected ?? recording.collection_id), keep_collection: '1',
            recording_id: String(recording.id), segment_id: 'recording' })
            .then(changed => { if (changed) window.Vz2Player.collapse(); })
            .catch(error => message(error.message, true));
    });
    document.addEventListener('vz2:player-source', () => {
        const current = window.Vz2Player.getState();
        const recording = data?.recordings.find(r => String(r.id) === current?.id);
        if (recording) navigate({ collection_id: String(recording.collection_id) }).then(changed => { if (changed) window.Vz2Layout.revealRecording(); }).catch(e => message(e.message, true));
    });
    if ($('upload-open')) $('upload-open').addEventListener('click', () => {
        const dialog = $('upload-dialog');
        if (!dialog.querySelector('form')) return;
        dialog.showModal(); dialog.querySelector('[name=title]').focus();
    });
    $('mixer-copy-link').addEventListener('click', () => {
        $('looper-options').open = false;
        try {
            const current = window.MultitrackApp?.getState();
            if (!current || String(current.id) !== mixerId) throw new Error('Nejdříve načtěte nahrávku.');
            window.Vz2CarMode.openShare(mixerId, 'mixer', Math.round(current.position * 1000));
        } catch (e) { message(e.message, true); }
    });
    $('mixer-export').addEventListener('click', () => {
        $('looper-options').open = false;
        mixerNotes?.export();
    });
    window.addEventListener('popstate', async () => {
        if (!mixerPanel.hidden) leaveMixer();
        const serial = ++navigationSerial;
        const next = new URLSearchParams(location.search);
        if (!await canNavigate(Object.fromEntries(next))) { setRoute(Object.fromEntries(qs), true); return; }
        if (serial !== navigationSerial) return;
        rememberSurface(); qs = next;
        // In-page history restores browsing. Only an explicit Open action or a
        // newly loaded deep link may replace or seek the shared player.
        if (data) applyRoute().catch(e => message(e.message, true));
    });
    $('create-collection')?.addEventListener('submit', async e => {
        e.preventDefault(); const f = e.currentTarget, b = f.querySelector('button'); b.disabled = true;
        if (kind === 'song' && !await window.Vz2SongMap.canLeave()) { b.disabled = false; return; }
        try { const r = await api({ action: 'collection_create', kind, title: f.elements.title.value }); rememberSurface(); setRoute({ collection_id: String(r.id), kind }); f.reset(); $('create-collection-dialog').close(); window.Vz2Layout.closeCatalog(); await refresh(); }
        catch (err) { f.querySelector('.edit-error').textContent = err.message; } finally { b.disabled = false; }
    });
    $('edit-cancel').addEventListener('click', () => $('editor').close());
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
    $('edit-form').addEventListener('submit', async e => {
        e.preventDefault(); const f = e.currentTarget, b = f.querySelector('button'); b.disabled = true;
        const { item, type, parent } = edit;
        const fields = { action: type === 'collection' ? 'collection_rename' : type + '_update', id: Number(parent?.id || item.id), revision: Number(parent?.revision || item.revision), title: f.elements.title.value, summary: f.elements.summary.value };
        if (type === 'track') fields.file_id = Number(item.id);
        try { await mutate(fields); $('editor').close(); }
        catch (err) { f.querySelector('.edit-error').textContent = err.message; $('edit-reload').hidden = err.status !== 409; }
        finally { b.disabled = false; }
    });
    $('edit-reload').addEventListener('click', async () => {
        if (!confirm('Zahodit rozepsanou úpravu a načíst aktuální verzi?')) return;
        try { const previous = edit; await refresh(); const rows = previous.type === 'collection' ? data.collections : previous.type === 'attachment' ? data.attachments : data.recordings;
            if (previous.type === 'track') { const parent = rows.find(r => String(r.id) === String(previous.parent.id)); const file = parent?.files.find(f => String(f.id) === String(previous.item.id)); if (!file) throw new Error('Stopa již neexistuje.'); $('editor').close(); openEdit(file, 'track', parent); }
            else { const item = rows.find(r => String(r.id) === String(previous.item.id)); if (!item) throw new Error('Položka již neexistuje.'); $('editor').close(); openEdit(item, previous.type); }
        } catch (e) { message(e.message, true); }
    });
    async function loadLog(reset) {
        if (reset) { logBefore = null; $('activity').querySelector('.log-entries').replaceChildren(); }
        const r = await api(null, 'log' + (logBefore ? '&before=' + encodeURIComponent(logBefore) : ''));
        $('activity').hidden = false;
        r.entries.forEach(e => { const row = node('div', undefined, 'log-entry'); row.append(node('strong', e.target_title + ' · ' + e.action), node('div', e.actor_name + ' · ' + new Date(e.occurred_at.replace(' ', 'T') + 'Z').toLocaleString('cs-CZ') + ' · ' + e.environment, 'vz2-attribution'), node('small', e.detail)); $('activity').querySelector('.log-entries').append(row); });
        logBefore = r.entries.at(-1)?.id; $('log-more').hidden = r.entries.length < 50;
    }
    $('show-log')?.addEventListener('click', () => loadLog(true).catch(e => message(e.message, true)));
    $('log-more').addEventListener('click', () => loadLog(false).catch(e => message(e.message, true)));
    let downloadsPanel;
    async function showOffline() {
        const panel = $('offline-files'); panel.hidden = false;
        downloadsPanel = downloadsPanel || window.Vz2DownloadsPanel.mount(panel.querySelector('.offline-files-list'), () => data);
        downloadsPanel.open();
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
    const connectionStatus = text => { $('connection-status').textContent = text; $('connection-status').hidden = !text; };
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
        connectionStatus('Ověřuji připojení k serveru…');
        try {
            // Reconnecting must not rebuild the catalog or any mounted player.
            const latest = await api(undefined, 'catalog', probe.signal);
            if (probe !== connectionProbe || generation !== catalogSerial || locked) return;
            if (verifySources(latest)) {
                data = latest;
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
        if (recording) $('mixer-context').textContent = withSource(recording).collection_title + ' · ' + recordingName(recording);
        mixerNotes = window.Vz2Timestamps.mount($('mixer-timestamps'), e.detail.id, mixerAdapter(e.detail.id));
        $('mixer-export').disabled = false;
    });
    document.addEventListener('vz2:timestamps-updated', event => {
        const list = event.detail, recording = data?.recordings.find(r => Number(r.id) === Number(list.recording_id));
        if (!recording || Number(recording.timestamps_revision || 0) > list.timestamps_revision) return;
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
        getCarContext() { return { collections: data?.collections || [], recordings: data?.recordings || [], linkedRecordings: Object.fromEntries((data?.collections || []).map(c => [String(c.id), linkedRecordingRows(c).map(row => row.recording.id)])), selected, kind, player: window.Vz2Player.getState() }; },
        openCarRecording(recording) { return navigate({ collection_id: String(recording.collection_id), recording_id: String(recording.id), view: recording.kind === 'multitrack' ? 'mixer' : 'audio', time_ms: '0', listen: '1' }); },
        setCarRoute(enabled, player = null) {
            const params = Object.fromEntries(qs);
            if (enabled) {
                params.listen = '1';
                if (player?.id) { params.recording_id = String(player.id); params.view = player.mode === 'mixer' ? 'mixer' : 'audio'; params.time_ms = String(Math.round((player.position || 0) * 1000)); }
            } else {
                delete params.listen;
                ++navigationSerial;
                delete params.recording_id; delete params.view; delete params.time_ms;
            }
            setRoute(params, true);
        }
    };
    const initialise = () => refresh().catch(e => { window.Vz2Boot?.fail(); stopMixer(); message(e.message, true); $('content').replaceChildren(node('p', 'Seznam se nepodařilo načíst.')); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
    else initialise();
}());
