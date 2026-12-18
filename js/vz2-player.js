(function () {
    'use strict';
    const $ = id => document.getElementById(id), shell = $('player-shell'), body = $('player-body');
    let mode = 'empty', id = null, looper = null, collapsed = false, fullscreen = null;
    const stepMs = Number.isSafeInteger(window.VZ2.loopStepMs) && window.VZ2.loopStepMs > 0
        ? window.VZ2.loopStepMs : 50;
    const nudges = [...$('looper-range').querySelectorAll('[data-edge]')];
    let waveColors;
    let looperView = 'slider';
    const showWave = { wave: true, segments: false };
    function waveformColors() {
        if (waveColors) return waveColors;
        const styles = getComputedStyle(document.documentElement);
        waveColors = {
            idle: styles.getPropertyValue('--color-waveform-idle').trim(),
            played: styles.getPropertyValue('--color-waveform-played').trim(),
            playhead: styles.getPropertyValue('--color-waveform-playhead').trim()
        };
        return waveColors;
    }
    const mixer = $('mixer-panel');
    function fileName(file) {
        const name = file?.title || file?.display_name || file?.original_name || '';
        const extension = file?.format || /\.([^.]+)$/.exec(file?.original_name || file?.display_name || '')?.[1];
        return name && extension && !name.toLowerCase().endsWith('.' + extension.toLowerCase()) ? name + '.' + extension : name;
    }
    const copy = $('looper-copy-link'), offline = $('looper-offline'), download = $('looper-export');
    const looperMenu = $('looper-options');
    function offlineLabel(cached) {
        $('looper-offline-label').textContent = cached ? 'Odebrat ze zařízení' : 'Podržet v zařízení';
        $('looper-offline-status').textContent = cached ? 'uloženo v zařízení · ' + (looper?.source === 'offline' ? 'přehrávání ze zařízení' : 'přehrávání z původního zdroje')
            : looper?.blob ? 'přehrávání z načteného souboru · kopie není uložená' : 'přehrávání ze sítě';
        $('looper-offline-icon').className = cached ? 'ti ti-trash' : 'ti ti-wifi-off';
    }
    function positionKey(recording, file) {
        const config = window.VZ2;
        if (!config?.userId || !file?.id || !file.sha256 || !file.byte_size) return null;
        return config.cachePrefix + 'looper:' + JSON.stringify([config.userId, recording.id, file.id, file.sha256, file.byte_size]);
    }
    function savedPosition(key) {
        if (!key) return 0;
        try {
            const ms = Number(localStorage.getItem(key));
            return Number.isSafeInteger(ms) && ms > 0 ? ms / 1000 : 0;
        } catch { return 0; }
    }
    function remember(current, force = false) {
        if (!current?.positionKey || current.phase !== 'ready' || current.audio.dataset.sourceSwitching || current.audio.error) return;
        const now = Date.now();
        if (!force && now - current.lastWrite < 5000) return;
        const audio = current.audio;
        const ms = audio.ended ? 0 : Math.round(audio.currentTime * 1000);
        if (!Number.isSafeInteger(ms) || ms === current.savedMs) return;
        current.lastWrite = now;
        try {
            localStorage.setItem(current.positionKey, String(ms));
            current.savedMs = ms;
        } catch { /* Playback is independent of persistent storage. */ }
    }
    window.addEventListener('pagehide', () => remember(looper, true));
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) remember(looper, true);
        else update();
    });

    // An open take ends at the next start for display only.
    function chapters() {
        if (!looper?.file) return [];
        const list = window.Vz2TimestampStore.peek(id);
        const duration = Math.round(looper.audio.duration * 1000);
        if (!list || !Number.isFinite(duration)) return [];
        if (looper.chapterList !== list || looper.chapterDuration !== duration) {
            looper.chapterList = list;
            looper.chapterDuration = duration;
            const takes = window.Vz2TimestampModel.items(list)
                .filter(row => row.kind === 'take' && row.start_ms < duration)
                .sort((a,b) => a.start_ms - b.start_ms);
            const counts = new Map(), seen = new Map();
            for (const row of takes) if (row.song_id) counts.set(row.song_id, (counts.get(row.song_id) || 0) + 1);
            looper.chapters = takes.map((row, i) => {
                const n = (seen.get(row.song_id) || 0) + 1;
                seen.set(row.song_id, n);
                const attempt = row.source?.attempt_number ?? (counts.get(row.song_id) > 1 ? n : null);
                return {row, attempt, until:Math.min(duration, row.end_ms ?? takes[i + 1]?.start_ms ?? duration)};
            });
        }
        return looper.chapters;
    }
    function activeChapters() {
        const time = Math.round(looper.audio.currentTime * 1000);
        return chapters().filter(({row, until}) => row.start_ms <= time && time < until);
    }
    let systemOwner;
    function clearSystem() {
        if (!systemOwner) return;
        const { session, actions } = systemOwner;
        systemOwner = null;
        for (const action of actions) {
            try { session.setActionHandler(action, null); } catch { /* optional action */ }
        }
        try { session.metadata = null; session.playbackState = 'none'; } catch { /* optional metadata */ }
        try { session.setPositionState?.(); } catch { /* unsupported */ }
    }
    function publishSystem() {
        if (!systemOwner) return;
        const { session, current, valid } = systemOwner;
        if (!valid()) return clearSystem();
        const audio = current.audio;
        const take = activeChapters().at(-1)?.row;
        const title = take?.song_title || take?.label || fileName(current.file) || current.recording.title;
        if (title !== systemOwner.title) {
            systemOwner.title = title;
            try {
                session.metadata = new MediaMetadata({ title, album: current.recording.collection_title || '',
                    artist: current.recording.title || fileName(current.file) });
            } catch { /* optional metadata */ }
        }
        const state = audio.paused ? 'paused' : 'playing';
        const second = Math.floor(audio.currentTime);
        if (systemOwner.state === state && systemOwner.second === second && !audio.seeking) return;
        systemOwner.state = state;
        systemOwner.second = second;
        try { session.playbackState = state; } catch { /* unsupported */ }
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
            try { session.setPositionState?.({duration:audio.duration, position:Math.min(audio.duration, audio.currentTime),
                playbackRate:audio.playbackRate}); } catch { /* unsupported */ }
        }
    }
    window.Vz2Playback.onOwnerChange((owner, ticket) => {
        clearSystem();
        const current = looper;
        if (!current || owner !== current.audio || !navigator.mediaSession) return;
        const session = navigator.mediaSession;
        const valid = () => current === looper && current.phase === 'ready' && !current.abort.signal.aborted &&
            ticket.sequence === window.Vz2Playback.sequence() && systemOwner?.ticket === ticket;
        const actions = [];
        systemOwner = { current, valid, ticket, session, actions };
        const commands = {
            play: () => { if (owner.paused && !ticket.current()) window.Vz2Player.play().catch(e => error(e.message)); },
            pause: () => window.Vz2Player.pause(),
            seekbackward: () => seek(owner.currentTime - 10),
            seekforward: () => seek(owner.currentTime + 10)
        };
        for (const [action, command] of Object.entries(commands)) {
            try {
                session.setActionHandler(action, () => { if (valid()) command(); });
                actions.push(action);
            } catch { /* Some systems implement only play and pause. */ }
        }
        publishSystem();
    });
    function getState() {
        if (mode === 'looper' && looper) return { mode, id, range:looper.transferRange, source: looper.source, phase: looper.phase, error: looper.error, loading: looper.phase === 'loading', playing: !looper.audio.paused, position: looper.audio.currentTime, duration: looper.audio.duration, collapsed, fullscreen: !!fullscreen };
        return null;
    }
    function clock(value) { return window.Vz2Timestamps.format(Number.isFinite(value) ? value * 1000 : 0); }
    const feedback = (text, level) => window.Vz2Notices.show($('looper-status'), text, level, $('looper-panel'), looper);
    function error(text) {
        if (mode === 'looper') {
            if (looper.phase === 'error') feedback('');
            looper.error = text;
            window.Vz2Notices.show($('looper-error'), text, 'error', $('looper-panel'), looper);
        } else window.Vz2Notices.show($('mt-notice'), text, 'error');
    }
    function update() {
        const s = getState();
        publishSystem();
        window.Vz2CarMode?.render(s);
        shell.dataset.source = s?.source || '';
        for (const control of ['player-play', 'looper-play']) window.Vz2Downloads.playSource($(control), s?.source);
        $('player-play').disabled = !s || s.phase !== 'ready';
        $('player-play').textContent = s?.playing ? '❚❚' : '▶';
        $('player-play').setAttribute('aria-label', s?.playing ? 'Pozastavit' : 'Přehrát');
        if (mode !== 'looper' || !looper) return;
        updateWaveActions();
        const a = looper.audio, ready = looper.phase === 'ready';
        for (const control of ['looper-restart', 'looper-back', 'looper-play', 'looper-forward', 'looper-loop', 'looper-seek']) $(control).disabled = !ready;
        $('looper-play').firstElementChild.className = s.playing ? 'ti ti-player-pause-filled' : 'ti ti-player-play-filled';
        $('looper-play').setAttribute('aria-label', s.playing ? 'Pozastavit' : 'Přehrát');
        $('looper-play').title = s.playing ? 'Pozastavit' : 'Přehrát';
        $('looper-seek').max = Number.isFinite(a.duration) ? a.duration : 0;
        if (document.activeElement !== $('looper-seek')) $('looper-seek').value = a.currentTime;
        $('looper-time').textContent = clock(a.currentTime); $('looper-duration').textContent = clock(a.duration);
        $('looper-loop').setAttribute('aria-pressed', String(a.loop || !!looper.notes?.loop));
        const bounds = looper.transferRange;
        $('looper-a').disabled = !ready || Math.round(a.currentTime * 1000) >= Math.round(a.duration * 1000);
        for (const button of nudges) button.disabled = !adjustedRange(button);
        $('looper-b').disabled = !ready || Math.round(a.currentTime * 1000) <= (bounds?.start ?? 0);
        $('looper-clear').disabled = !bounds;
        for (const [key, ms] of [['A', bounds?.start], ['B', bounds?.end]]) {
            const button = $('looper-' + key.toLowerCase());
            const text = ms == null ? '' : clock(ms / 1000) + '.' + String(ms % 1000).padStart(3, '0');
            if (button.dataset.time !== text) {
                button.dataset.time = text;
                button.setAttribute('aria-label', button.title + (text ? ', ' + key + ' ' + text : ', ' + key));
            }
        }
        $('looper-mute').setAttribute('aria-pressed', String(a.muted));
        $('looper-mute').firstElementChild.className = a.muted || a.volume === 0 ? 'ti ti-volume-off' : 'ti ti-volume';
        $('looper-mute').setAttribute('aria-label', a.muted ? 'Zapnout zvuk' : 'Ztlumit zvuk');
        $('looper-mute').title = a.muted ? 'Zapnout zvuk' : 'Ztlumit zvuk';
        $('looper-volume-value').textContent = Math.round(a.volume * 100) + '%';
        if (!collapsed && mixer.hidden) {
            draw();
            if (looperView === 'segments') looper.segments?.setPlayhead(id, a.currentTime * 1000);
        }
    }
    const sidePanel = () => window.Vz2Layout.usesSidePanel?.();
    function layout() {
        if (mode === 'looper' && !collapsed && !fullscreen && sidePanel()) {
            window.Vz2Layout.maximizePlayer();
            return;
        }
        shell.dataset.mode = mode; shell.classList.toggle('player-collapsed', collapsed);
        const timestampsOnly = mode === 'looper' && !looper?.file;
        shell.querySelector('.looper-header-controls').hidden = timestampsOnly;
        $('looper-visuals').hidden = $('looper-offline-status').hidden = timestampsOnly;
        copy.hidden = offline.hidden = timestampsOnly;
        $('looper-compare-segments').disabled = mode !== 'looper' || timestampsOnly;
        for (const name of ['looper-restart', 'looper-back', 'looper-play', 'looper-forward', 'looper-loop']) {
            const control = $(name);
            if (mode === 'empty') {
                // Keep help reachable by mouse and keyboard; playback is blocked below.
                control.disabled = false;
                control.setAttribute('aria-disabled', 'true');
                control.setAttribute('aria-haspopup', 'dialog');
                control.setAttribute('aria-controls', 'card-help-dialog');
            } else {
                control.removeAttribute('aria-disabled');
                control.removeAttribute('aria-haspopup');
                control.removeAttribute('aria-controls');
            }
        }
        if (mode === 'empty') {
            $('looper-play').firstElementChild.className = 'ti ti-player-play-filled';
            $('looper-play').setAttribute('aria-label', 'Přehrát'); $('looper-play').title = 'Přehrát';
            $('looper-loop').setAttribute('aria-pressed', 'false');
        }
        body.hidden = mode === 'empty' || collapsed;
        $('looper-panel').hidden = mode !== 'looper';
        $('player-mode').textContent = mode === 'looper' ? 'Editor' : 'Přehrávač';
        window.Vz2CardHelp?.labelContext($('player-help'), mode === 'empty' ? 'recordings' : mode);
        window.Vz2Layout.updatePlayerPosition();
        for (const name of ['player-collapse', 'player-fullscreen', 'player-close']) $(name).disabled = mode === 'empty';
        $('player-collapse').disabled = mode === 'empty' || !!fullscreen;
        $('player-collapse').setAttribute('aria-expanded', String(!collapsed));
        $('player-collapse').setAttribute('aria-label', collapsed ? 'Rozbalit přehrávač' : 'Sbalit přehrávač');
        $('player-collapse').firstElementChild.className = collapsed ? 'ti ti-chevron-down' : 'ti ti-chevron-up';
        $('looper-menu-actions').hidden = mode !== 'looper';
        looperMenu.querySelector('summary').setAttribute('aria-label', 'Otevřít nabídku editoru');
        $('looper-close').querySelector('span').textContent = 'Zavřít editor';
        if (mode === 'empty') looperMenu.open = false;
        update();
    }
    function exitFullscreen() { window.Vz2Layout.exitFullscreen(shell); }
    function restoreFullscreen() {
        if (!fullscreen) return;
        const previous = fullscreen; fullscreen = null;
        shell.classList.remove('player-fullscreen'); collapsed = sidePanel() || previous.collapsed;
        layout(); body.scrollTop = previous.scroll; $('looper-wave-scroll').scrollLeft = previous.waveScroll;
    }
    function resetShell() {
        exitFullscreen(); mode = 'empty'; id = null; collapsed = false;
        $('player-title').disabled = true; $('player-title-full').textContent = ''; $('player-title-mobile').textContent = ''; $('player-title').title = ''; $('looper-wave-name').textContent = '';
        looperMenu.open = false; layout();
    }
    let pending;
    function closeLooper() {
        stopNudge();
        pending?.abort();
        pending = null;
        remember(looper, true);
        clearSystem();
        const old = looper; looper = null;
        if (old) {
            old.segments?.destroy();
            old.abort.abort(); old.unwatch?.(); old.notes?.destroy(); window.Vz2Playback.release(old.audio); old.audio.removeAttribute('src'); old.audio.load(); old.audio.remove();
            old.audioSource?.release();
            if (old.url) URL.revokeObjectURL(old.url);
            old.peaks = null;
        }
        $('looper-wave-markers').replaceChildren();
        for (const name of ['looper-status', 'looper-error', 'looper-storage-error', 'looper-boundary-warning', 'looper-transfer-status']) window.Vz2Notices.show($(name), '');
        if (mode === 'looper') resetShell();
    }
    function select(nextMode, recording) {
        if (mode !== nextMode || id !== String(recording.id)) { exitFullscreen(); collapsed = false; looperMenu.open = false; }
        mode = nextMode; id = String(recording.id);
        const names = (recording.files || []).map(fileName).filter(Boolean);
        const title = (nextMode === 'looper' && fileName(looper?.file)) || names.join(', ') || recording.title || 'Nahrávka';
        const sourceTitle = recording.collection_title ? recording.collection_title + ' · ' + title : title;
        $('player-title-full').textContent = sourceTitle;
        $('player-title-mobile').textContent = sourceTitle;
        $('player-title').title = 'Přejít k nahrávce: ' + sourceTitle; $('player-title').disabled = false;
        $('looper-wave-name').textContent = nextMode === 'looper' ? title : '';
        layout();
    }
    function sameFile(file) {
        const old = looper?.file;
        return !file && !old || !!file?.sha256 && file.sha256 === old?.sha256 &&
            String(file.id) === String(old.id) && Number(file.byte_size) === Number(old.byte_size);
    }
    // Wait for this particular medium. Neither metadata nor a seek requests Play.
    function prepareAudio(audio, url, target, signal) {
        return new Promise((resolve, reject) => {
            const events = new AbortController();
            const options = { signal:events.signal };
            let wanted;
            const finish = error => {
                events.abort();
                signal.removeEventListener('abort', fail);
                clearTimeout(timer);
                if (error) reject(error); else resolve();
            };
            const fail = () => finish(Error('Nelze načíst nahrávku nebo nastavit její pozici.'));
            const timer = setTimeout(fail, 30000);
            if (signal.aborted) return fail();
            signal.addEventListener('abort', fail, { once:true });
            audio.addEventListener('error', fail, options);
            function ready() {
                try {
                    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return fail();
                    wanted = target(audio.duration);
                    if (wanted == null || audio.currentTime === wanted) return finish();
                    if (!Number.isFinite(wanted) || wanted < 0 || wanted > audio.duration + .001) return fail();
                    audio.addEventListener('seeked', () => {
                        if (Math.abs(audio.currentTime - wanted) > .05) fail(); else finish();
                    }, options);
                    audio.currentTime = wanted;
                } catch (e) { finish(e); }
            }
            if (!url) ready();
            else {
                audio.addEventListener('loadedmetadata', ready, { ...options, once:true });
                audio.preload = 'metadata';
                audio.src = url;
            }
        });
    }
    function applyTransfer(current, selection) {
        window.Vz2Playback.pause(current.audio);
        current.audio.loop = false;
        window.Vz2TimestampPlayback.clear(current.notes);
        current.playKey = selection.playKey;
        window.Vz2Notices.show($('looper-boundary-warning'), '');
        current.transferRange = selection.range;
        if (selection.loop && selection.range) current.notes.loop = {
            recording_id:current.recording.id, id:selection.marker || null, sharedRange:true,
            start_ms:selection.range.start, end_ms:selection.range.end
        };
        if (selection.marker) window.Vz2TimestampStore.select({recording_id:current.recording.id,item_id:selection.marker});
        current.segments?.setDraftRange(current.annotationRange || selection.range);
        current.markersDirty = true;
        if (collapsed) { collapsed = false; layout(); }
        update();
        window.Vz2Notices.show($('looper-transfer-status'), selection.warning, 'warning', $('looper-panel'), current);
    }
    async function openLooper(recording, file, seconds = null, seekRequested = seconds != null, takeAudio, transfer) {
        pending?.abort();
        const controller = pending = new AbortController();
        const signal = transfer?.signal && AbortSignal.any
            ? AbortSignal.any([controller.signal, transfer.signal]) : controller.signal;
        const same = looper && id === String(recording.id) && looper.phase !== 'error' && sameFile(file);
        if (same && !transfer) {
            pending = null;
            if (seekRequested && Number.isFinite(seconds)) {
                if (looper.phase === 'ready') seek(seconds);
                else { looper.startAt = seconds; looper.explicit = true; }
            }
            return true;
        }
        const key = positionKey(recording, file);
        const restore = !seekRequested && !transfer && !takeAudio;
        if (restore) seconds = savedPosition(key);
        const permit = same && !transfer?.protectDraft ? () => true : await window.Vz2TimestampEditor.permit(looper?.notes);
        const valid = () => !signal.aborted && permit?.() && (!transfer || transfer.valid());
        if (!valid()) { if (pending === controller) pending = null; return false; }
        let transferred = file && takeAudio?.(file), selection;
        if (file && !transferred && (looper || transfer)) {
            const audio = same ? looper.audio : document.createElement('audio');
            const previous = audio.currentTime;
            let source, sought = false;
            try {
                if (!valid()) return false;
                if (same && looper.phase !== 'ready') throw Error('Počkejte na načtení Looperu.');
                const checked = await transfer?.prepare(signal);
                if (!valid()) return false;
                if (!same) source = checked ? await window.Vz2PlaySource.acquire(checked, signal)
                    : await window.Vz2Downloads.source(file, { signal });
                await prepareAudio(audio, source?.url, duration => {
                    if (!valid()) throw Error('Požadavek na předání již není aktuální.');
                    if (restore && seconds >= duration) return 0;
                    if (!transfer) return Math.max(0, Math.min(seconds, duration));
                    selection = transfer.selection(Math.round(duration * 1000), checked);
                    if (selection.implicit) {
                        if (same && (!selection.playKey || looper.playKey === selection.playKey)) {
                            selection.preserve = true;
                            return null;
                        }
                        if (!selection.range) {
                            const saved = savedPosition(key);
                            return saved < duration ? saved : 0;
                        }
                    }
                    sought = selection.position_ms != null;
                    return sought ? selection.position_ms / 1000 : null;
                }, signal);
                if (!valid()) throw Error('Předání bylo zrušeno.');
                if (checked) window.Vz2PlaySource.verify(checked);
                if (same) {
                    permit.commitDiscard?.();
                    if (!selection.preserve) applyTransfer(looper, selection);
                    return true;
                }
                transferred = { audio, source };
            } catch (e) {
                if (same && sought && looper?.audio === audio && Math.abs(audio.currentTime - selection.position_ms / 1000) < .05)
                    audio.currentTime = previous;
                if (!signal.aborted) {
                    if (transfer) throw e;
                    error(e.message);
                }
                return false;
            } finally {
                if (!same && !transferred) { audio.removeAttribute('src'); audio.load(); source?.release(); }
                if (!transferred && pending === controller) pending = null;
            }
        }
        pending = null;
        closeLooper();
        const audio = transferred?.audio || document.createElement('audio'); audio.id = 'looper-audio'; audio.preload = 'auto'; audio.setAttribute('playsinline', ''); audio.hidden = true;
        const phase = transferred ? 'ready' : file ? 'loading' : 'archived';
        const current = { audio, abort: new AbortController(), phase, startAt: seconds, file, recording, peaks: null, url: null, blob: null, timestamps: [], markersDirty: true };
        looper = current;
        current.positionKey = key;
        current.lastWrite = 0;
        audio.addEventListener('timeupdate', () => remember(current), {signal:current.abort.signal});
        for (const name of ['pause', 'seeked', 'ended', 'playing']) {
            audio.addEventListener(name, () => {
                if (looper !== current) return;
                remember(current, name === 'pause' || name === 'ended' || name === 'seeked');
                publishSystem();
            }, {signal:current.abort.signal});
        }
        const panel = $('looper-panel');
        if (audio.isConnected && panel.moveBefore) panel.moveBefore(audio, null);
        else if (file) panel.append(audio);
        select('looper', recording);
        feedback(file ? 'Načítám audio…' : 'Ruční úprava časových značek');
        $('looper-wave-scroll').scrollLeft = 0; offlineLabel(false);
        audio.volume = Number($('looper-volume').value);
        const live = () => looper === current && !current.abort.signal.aborted;
        const adapter = {
            file,
            source: () => current.source,
            isPlaying: () => live() && !audio.paused && !audio.ended,
            pause: () => { if (live()) window.Vz2Playback.pause(audio); },
            play: () => { if (!live()) throw Error('Editor již není otevřený.'); return window.Vz2Playback.play(audio); },
            showWave: () => { if (file && live() && looperView === 'slider') setLooperView('wave'); },
            fitRange: (start, end) => {
                if (!file || !live() || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return;
                current.waveRange = { start, end }; current.markersDirty = true;
                $('looper-wave-scroll').scrollLeft = 0;
                if (current.phase === 'ready' && (audio.currentTime * 1000 < start || audio.currentTime * 1000 >= end)) seek(start / 1000);
                setLooperView(looperView === 'slider' ? 'wave' : looperView);
            },
            setAnnotationRange: range => {
                if (!live() || JSON.stringify(current.annotationRange) === JSON.stringify(range)) return;
                current.annotationRange = range; current.markersDirty = true; current.segments?.setDraftRange(range || current.transferRange); draw();
            },
            waveform: () => current.peaks ? { peaks: current.peaks, duration_ms: file.duration_ms || Math.round(audio.duration * 1000) } : null,
            isLoading: () => audio.dataset.sourceSwitching === 'true',
            canPlay: () => live() && current.phase === 'ready' && !audio.error,
            currentTimeMs: () => Math.round(audio.currentTime * 1000),
            durationMs: () => Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : recording.duration_ms ?? null,
            seek: ms => { if (live()) audio.currentTime = Math.max(0, Math.min(audio.duration || 0, ms / 1000)); },
            timestampsChanged: entries => { if (live()) { current.timestamps = entries; current.markersDirty = true; refreshSegments(current); if (!collapsed) draw(); } },
            playRange: async (start, end, ticket) => {
                if (!live() || current.phase !== 'ready') throw new Error('Editor není připravený.');
                audio.loop = false;
                audio.currentTime = start / 1000;
                await (ticket ? window.Vz2Playback.startMedia(audio, ticket) : window.Vz2Playback.play(audio));
            }
        };
        current.notes = window.Vz2Timestamps.mount($('looper-timestamps'), recording.id, adapter);
        download.href = 'php/ajax/vz2_timestamps.php?action=export&recording_id=' + encodeURIComponent(recording.id);
        if (!file) return;
        current.segments = window.Vz2SegmentsPanel.mount($('looper-segments'), {
            options: { compact: true }, controls: false,
            onViewportChange: setLooperViewport,
            onSelect: ({ segment }) => {
                if (!live()) return;
                window.Vz2TimestampStore.select({ recording_id: recording.id, item_id: segment.id });
            },
            onSeek: ({ time_ms }) => { if (live()) seek(time_ms / 1000); },
            onActivate: async ({ segment }) => {
                if (!live() || !adapter.canPlay()) return;
                try { await window.Vz2TimestampPlayback.play(adapter, { ...segment, recording_id: recording.id }, { owner: current.notes, onError: error }); }
                catch (e) { if (live()) error(e.message); }
            }
        });
        showWave.wave = true;
        refreshSegments(current); setLooperView('wave');
        if (!transferred) audio.addEventListener('loadedmetadata', () => {
            if (!live()) return;
            audio.currentTime = restore && !current.explicit && current.startAt >= audio.duration
                ? 0 : Math.max(0, Math.min(audio.duration || 0, current.startAt));
        }, { once: true });
        audio.addEventListener('loadedmetadata', () => { if (live()) { current.phase = 'ready'; refreshSegments(current); update(); } });
        audio.addEventListener('error', () => { if (live()) { current.phase = 'error'; error('Audio nelze přehrát. Zavřete editor a obnovte seznam.'); update(); } });
        current.unwatch = window.Vz2Downloads.watch(file, audio, saved => {
            if (looper !== current) return;
            current.cached = saved; offlineLabel(saved);
        });
        current.cacheKey = window.Vz2Downloads.key(file);
        offline.disabled = true;
        try {
            const source = transferred?.source || await window.Vz2Downloads.source(file, { signal: current.abort.signal });
            if (!live()) { source.release(); return; }
            current.audioSource = source; current.blob = source.blob; current.cached = source.local;
            current.source = source.local ? 'offline' : source.blob ? 'memory' : 'web';
            if (!transferred) audio.src = source.url;
            offlineLabel(current.cached); offline.disabled = false; feedback('');
            ensureWaveform(current);
            if (selection) applyTransfer(current, selection);
            else update();
            return true;
        } catch (e) { if (live()) { current.phase = 'error'; error(e.message); update(); } return false; }
    }
    function updateWaveActions() {
        const visible = looper?.file && looperView !== 'slider' && !looper.peaks;
        $('looper-wave-create').hidden = !visible;
        $('looper-wave-create').disabled = !looper?.audioSource || !!looper?.wavePromise;
        $('looper-wave-retry').hidden = !visible || !looper.waveFailed || !$('looper-show-wave').checked;
        $('looper-wave-retry').disabled = !!looper?.wavePromise;
    }
    function ensureWaveform(current = looper, { create = false } = {}) {
        if (!current || !current.audioSource || current.peaks || current.wavePromise ||
            (!create && (looperView === 'slider' || !$('looper-show-wave').checked))) return;
        current.waveFailed = false;
        feedback(create ? 'Vytvářím křivku…' : 'Načítám křivku…');
        current.wavePromise = window.Vz2TimestampControls.fileWaveform(current.file, current.abort.signal,
            { blob: current.blob, decode: create || !!current.blob }).then(data => {
            if (looper !== current) return;
            current.peaks = data?.peaks || null;
            current.waveFailed = !data;
            current.segments.setWaveform(current.recording.id, data);
            feedback(data ? '' : 'Křivka zatím není uložená (JSON chybí). Můžete ji vytvořit z audia.', 'warning');
        }).catch(error => {
            if (looper === current && error.name !== 'AbortError') {
                current.waveFailed = true;
                feedback(create ? 'Křivku se nepodařilo vytvořit. Zkuste to znovu.' : error.message, 'error');
            }
        }).finally(() => {
            current.wavePromise = null;
            if (looper === current) update();
        });
        updateWaveActions();
    }
    $('looper-wave-retry').onclick = () => ensureWaveform();
    $('looper-wave-create').onclick = () => {
        if (!looper || looper.wavePromise) return;
        showWave[looperView] = true;
        $('looper-show-wave').checked = true;
        looper.segments?.setOptions({ wave: true });
        ensureWaveform(looper, { create: true });
    };

    function renderWaveTimestamps(current, width, durationMs, view) {
        const markers = document.createDocumentFragment();
        const entries = window.Vz2TimestampModel.items({ id: current.recording.id, entries: current.timestamps || [], duration_ms: Math.round(durationMs) }).flatMap(item => {
            const start = { ...item.source, body: window.Vz2TimestampModel.timelineLabel(item), annotationId: item.id };
            if (item.end_ms === null) return [start];
            return [start, { annotationId: item.id, id: item.end_timestamp_id || item.timestamp_id, kind: item.kind === 'take' ? 'song_end' : 'passage_end', time_ms: item.end_ms,
                body: item.end_source?.body?.replace(/^[↑↓]$/, '') || window.Vz2TimestampModel.timelineLabel(item) }];
        }).sort((a, b) => a.time_ms - b.time_ms || Number(a.id) - Number(b.id));
        const visuals = {
            song_start: { arrow: 'M1 1V9H15 M10 4L15 9L10 14', name: 'Začátek skladby' },
            song_end: { arrow: 'M19 1V9H5 M10 4L5 9L10 14', name: 'Konec skladby' },
            passage: { name: 'Začátek pasáže' },
            passage_end: { name: 'Konec pasáže' },
            note: { name: 'Poznámka' }
        };
        if (durationMs > 0) entries.forEach(entry => {
            const ms = Number(entry.time_ms), visual = visuals[entry.kind];
            if (!visual || !Number.isFinite(ms) || ms < view.start || ms > view.end) return;
            const x = Math.min(width - 1, (ms - view.start) / (view.end - view.start) * width);
            const marker = document.createElement('button'); marker.type = 'button';
            const labelOnLeft = entry.kind === 'song_end' ? x >= 155 : x > width - 155;
            marker.className = 'looper-wave-marker' + (labelOnLeft ? ' is-label-left' : '');
            marker.dataset.timestampId = entry.id;
            marker.dataset.annotationId = entry.annotationId;
            const selected = window.Vz2TimestampStore.selection(current.recording.id);
            marker.setAttribute('aria-pressed', String(selected?.recording_id === Number(current.recording.id) && selected?.item_id === entry.annotationId));
            marker.dataset.kind = entry.kind;
            marker.style.left = x + 'px';
            const description = visual.name + ': ' + entry.body + ' (' + window.Vz2Timestamps.format(ms) + ')';
            marker.title = description; marker.setAttribute('aria-label', description);
            if (visual.arrow) {
                const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                arrow.classList.add('looper-wave-boundary'); arrow.setAttribute('viewBox', '0 0 20 16');
                arrow.setAttribute('aria-hidden', 'true');
                const path = document.createElementNS(arrow.namespaceURI, 'path'); path.setAttribute('d', visual.arrow);
                arrow.append(path); marker.append(arrow);
            }
            if (entry.kind !== 'song_end' && entry.kind !== 'passage_end') {
                const label = document.createElement('span'); label.className = 'looper-wave-marker-label';
                const text = document.createElement('span'); text.className = 'looper-wave-marker-text'; text.textContent = entry.body;
                label.append(text); marker.append(label);
            }
            marker.onclick = event => { event.stopPropagation(); window.Vz2TimestampStore.select({ recording_id: current.recording.id, item_id: entry.annotationId }); seek(ms / 1000); };
            markers.append(marker);
        });
        for (const [edge, ms] of Object.entries(current.annotationRange || current.transferRange || {})) {
            if (ms == null || ms < view.start || ms > view.end) continue;
            const marker = document.createElement('span'); marker.className = 'looper-draft-edge';
            marker.style.left = Math.min(width - 2, (ms - view.start) / (view.end - view.start) * width) + 'px';
            marker.textContent = edge === 'start' ? 'A' : 'B'; marker.setAttribute('aria-hidden', 'true'); markers.append(marker);
        }
        $('looper-wave-markers').replaceChildren(markers);
        current.markerWidth = width; current.markerDuration = durationMs; current.markersDirty = false;
    }
    function refreshSegments(current) {
        // Catalogue annotations are a snapshot; rebuild segments from the live timestamp list.
        current.segments?.setData([{ ...current.recording, annotations: undefined, entries: current.timestamps, timestamps: current.timestamps,
            duration_ms: Number.isFinite(current.audio.duration) ? Math.round(current.audio.duration * 1000) : current.recording.duration_ms }]);
    }
    function setLooperView(view) {
        looperView = view;
        $('looper-show-wave').checked = showWave[view] || false;
        const segments = view === 'segments';
        for (const name of ['slider', 'wave', 'segments']) $('looper-view-' + name).setAttribute('aria-pressed', String(view === name));
        $('looper-seek').hidden = view !== 'slider';
        $('looper-wave-scroll').hidden = view !== 'wave';
        $('looper-segments').hidden = !segments;
        $('looper-wave-option').hidden = view === 'slider';
        $('looper-zoom-controls').hidden = view === 'slider';
        if (segments) looper?.segments?.setOptions({ wave: $('looper-show-wave').checked, viewRange: looper.waveRange || null });
        ensureWaveform();
        update();
    }
    $('looper-show-wave').onchange = () => { showWave[looperView] = $('looper-show-wave').checked; setLooperView(looperView); };
    $('looper-view-slider').onclick = () => setLooperView('slider');
    $('looper-view-wave').onclick = () => setLooperView('wave');
    $('looper-view-segments').onclick = () => setLooperView('segments');
    const waveDuration = () => Math.max(1, Number.isFinite(looper?.audio.duration) ? looper.audio.duration * 1000 : looper?.file?.duration_ms || 1);
    function waveRange() {
        const total = waveDuration();
        const range = looper?.waveRange;
        return range && range.start < total ? { start: range.start, end: Math.min(total, range.end) } : { start: 0, end: total };
    }
    function draw() {
        if (!$('looper-wave-scroll').clientWidth) return;
        const canvas = $('looper-wave'), width = Math.max(1, $('looper-wave-scroll').clientWidth), height = fullscreen && innerHeight >= 520 && innerWidth >= 768 ? 180 : 90;
        if (!looper || !width) return;
        $('looper-wave-track').style.width = width + 'px'; $('looper-wave-track').style.height = height + 'px';
        canvas.style.width = width + 'px'; canvas.style.height = height + 'px';
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        const durationMs = Number.isFinite(looper.audio.duration) ? looper.audio.duration * 1000 : 0;
        const view = waveRange(), span = view.end - view.start;
        canvas.dataset.rangeStart = view.start; canvas.dataset.rangeEnd = view.end;
        if (looper.markersDirty || looper.markerWidth !== width || looper.markerDuration !== durationMs) renderWaveTimestamps(looper, width, durationMs, view);
        const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, width, height);
        const colors = waveformColors();
        const peaks = $('looper-show-wave').checked ? looper.peaks : null;
        const x = (looper.audio.currentTime * 1000 - view.start) / span * width;
        if (peaks) {
            for (const played of [false, true]) {
                ctx.strokeStyle = played ? colors.played : colors.idle; ctx.beginPath();
                for (let i = 0; i < peaks.length; i++) {
                    const px = (i / peaks.length * durationMs - view.start) / span * width;
                    if (px < 0 || px > width) continue;
                    if ((px <= x) !== played) continue;
                    const h = Math.max(1, peaks[i] * (height / 2 - 3));
                    ctx.moveTo(px, height / 2 - h); ctx.lineTo(px, height / 2 + h);
                }
                ctx.stroke();
            }
        }
        ctx.strokeStyle = colors.playhead; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    shell.addEventListener('click', e => {
        if (mode !== 'empty' || e.target.closest('[data-card-help]')) return;
        e.preventDefault(); e.stopImmediatePropagation();
        window.Vz2CardHelp?.openContext('recordings');
    }, true);
    document.addEventListener('vz2:layout-changed', () => {
        if (mode !== 'looper') return;
        if (fullscreen?.side && !sidePanel()) exitFullscreen();
        else if (!fullscreen && sidePanel() && !collapsed) {
            // A maximized content panel has priority over the editor beneath it.
            if (document.querySelector('.panel-fullscreen')) collapsed = true;
            layout();
        }
    });
    $('player-collapse').onclick = () => { collapsed = !collapsed; layout(); };
    window.Vz2Layout.registerFullscreen(shell, {
        enter() {
            fullscreen = { side: sidePanel(), collapsed, scroll: body.scrollTop, waveScroll: $('looper-wave-scroll').scrollLeft };
            collapsed = false; shell.classList.add('player-fullscreen');
            layout();
        },
        exit: restoreFullscreen
    });
    $('looper-close').onclick = () => { looperMenu.open = false; $('player-close').click(); };
    $('player-close').onclick = () => document.dispatchEvent(new Event('vz2:player-close'));
    $('player-title').onclick = () => document.dispatchEvent(new Event('vz2:player-source'));
    async function toggle() {
        if (looper?.phase !== 'ready') return;
        const transport = window.Vz2Playback.forMedia(looper.audio);
        if (transport.current()) transport.pause();
        else if (!window.Vz2TimestampPlayback.resume(looper.notes)) await transport.play();
        update();
    }
    $('player-play').onclick = () => toggle().catch(e => error(e.message));
    $('looper-play').onclick = () => $('player-play').click();
    const seek = seconds => {
        if (!looper || looper.phase !== 'ready') return;
        pending?.abort();
        const loop = looper.notes.loop;
        if (loop && (seconds * 1000 < loop.start_ms || seconds * 1000 >= loop.end_ms))
            window.Vz2TimestampPlayback.clear(looper.notes);
        looper.audio.currentTime = Math.max(0, Math.min(looper.audio.duration || 0, seconds));
        update();
    };
    $('looper-restart').onclick = () => seek(0);
    $('looper-back').onclick = () => seek((looper?.audio.currentTime || 0) - 5);
    $('looper-forward').onclick = () => seek((looper?.audio.currentTime || 0) + 5);
    $('looper-seek').oninput = e => seek(Number(e.target.value));
    function setLooperViewport(range) {
        if (!looper) return;
        const total = waveDuration();
        looper.waveRange = range.start === 0 && range.end === 1 ? null : { start: range.start * total, end: range.end * total };
        looper.markersDirty = true;
        looper.segments?.setOptions({ viewRange: looper.waveRange });
        draw();
    }
    const timeline = window.Vz2Timeline.mount($('looper-wave-scroll'), {
        accepts: () => true,
        getRect: () => $('looper-wave').getBoundingClientRect(),
        getRange: () => { const range = waveRange(), total = waveDuration(); return { start: range.start / total, end: range.end / total }; },
        setRange: setLooperViewport
    });
    $('looper-zoom-out').onclick = () => timeline.zoomBy(.5);
    $('looper-zoom-in').onclick = () => timeline.zoomBy(2);
    $('looper-zoom-reset').onclick = () => timeline.reset();
    $('looper-wave').onclick = e => { if (looper) { const range = waveRange(); seek((range.start + e.offsetX / $('looper-wave').clientWidth * (range.end - range.start)) / 1000); } };
    $('looper-volume').oninput = e => {
        if (looper) { looper.audio.volume = Number(e.target.value); looper.audio.muted = false; update(); }
    };
    $('looper-mute').onclick = () => {
        if (looper) { looper.audio.muted = !looper.audio.muted; update(); }
    };
    function markRange(range) {
        if (!range || range.end != null) window.Vz2Notices.show($('looper-boundary-warning'), '');
        looper.transferRange = range;
        looper.markersDirty = true;
        looper.segments?.setDraftRange(looper.annotationRange || range);
        update();
    }
    function adjustedRange(button) {
        const range = looper?.transferRange, edge = button.dataset.edge;
        if (looper?.phase !== 'ready' || range?.[edge] == null) return null;
        const duration = looper.notes?.adapter.durationMs();
        if (!Number.isSafeInteger(duration) || duration <= 0) return null;
        const next = { ...range, [edge]:range[edge] + Number(button.dataset.direction) * stepMs };
        return next.start >= 0 && next.start < (next.end ?? duration) && (next.end ?? duration) <= duration
            ? next : null;
    }
    function nudge(button) {
        const range = adjustedRange(button);
        if (!range) return false;
        window.Vz2TimestampPlayback.adjustLoop(looper.notes, range);
        markRange(range);
        return true;
    }
    let holdTimer, heldButton;
    function stopNudge() {
        clearTimeout(holdTimer);
        heldButton = null;
    }
    for (const button of nudges) {
        button.title = button.getAttribute('aria-label') + ' o ' + stepMs + ' ms';
        button.setAttribute('aria-label', button.title);
        let repeated = false;
        button.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0 || button.disabled) return;
            stopNudge();
            repeated = false;
            heldButton = button;
            const source = looper;
            button.setPointerCapture(event.pointerId);
            holdTimer = setTimeout(function repeat() {
                if (looper !== source || !button.getClientRects().length || button.disabled) return;
                repeated = true;
                if (nudge(button) && !button.disabled) holdTimer = setTimeout(repeat, 100);
            }, 400);
        });
        button.addEventListener('click', event => {
            if (!repeated || !event.detail) nudge(button);
            repeated = false;
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])
            button.addEventListener(type, () => { if (heldButton === button) stopNudge(); });
    }
    window.addEventListener('blur', stopNudge);
    window.addEventListener('pagehide', stopNudge);
    document.addEventListener('visibilitychange', stopNudge);
    function editBoundary(edge) {
        if (looper?.phase !== 'ready') return;
        looper.audio.loop = false;
        window.Vz2TimestampPlayback.clear(looper.notes);
        const at = Math.round(looper.audio.currentTime * 1000);
        const {start = 0, end} = looper.transferRange || {};
        markRange(edge === 'A' ? {start:at, end:end > at ? end : null} :
            edge === 'B' ? {start, end:at} : null);
    }
    $('looper-a').onclick = () => editBoundary('A');
    $('looper-b').onclick = () => editBoundary('B');
    $('looper-clear').onclick = () => editBoundary(null);
    document.addEventListener('vz2:timestamp-playback', () => {
        const item = looper?.notes?.loop;
        if (item && !item.sharedRange) markRange({start:item.start_ms, end:item.end_ms});
    });
    $('looper-loop').onclick = () => {
        if (looper?.phase !== 'ready') return;
        const {audio, notes} = looper;
        const range = looper.transferRange;
        if (audio.loop || notes.loop) {
            audio.loop = false;
            window.Vz2TimestampPlayback.clear(notes);
        } else if (!range) audio.loop = true;
        else if (range.end == null) {
            return window.Vz2Notices.show($('looper-boundary-warning'),
                'Nejprve nastavte konec smyčky tlačítkem B.', 'error', $('looper-panel'), looper);
        } else {
            const item = {recording_id:looper.recording.id, sharedRange:true, start_ms:range.start, end_ms:range.end};
            const at = notes.adapter.currentTimeMs();
            const ticket = window.Vz2Playback.forMedia(audio).current();
            if (ticket && !audio.paused) {
                void window.Vz2TimestampPlayback.play(notes.adapter, item, { owner:notes, repeat:true, ticket,
                    position:at >= range.start && at < range.end ? at : range.start, onError:error }).catch(e => error(e.message));
            } else notes.loop = item;
        }
        update();
    };
    function shareOptions(listen = false) {
        if (!looper?.file?.sha256 || looper.phase !== 'ready') return [];
        const share = window.Vz2Share;
        const medium = {...share.physical(id,looper.file), page:'index.php', view:'looper', listen:listen ? '1' : undefined};
        const choices = [
            {label:'Celá nahrávka',target:{...medium,target:'time',time_ms:0}},
            {label:'Aktuální čas',target:{...medium,target:'time',time_ms:Math.round(looper.audio.currentTime * 1000)}}
        ];
        if (listen) return choices;
        const selected = window.Vz2TimestampStore.selection(id);
        const list = window.Vz2TimestampStore.peek(id);
        const marker = list && window.Vz2TimestampModel.items(list).find(row => row.id === selected?.item_id);
        const range = looper.transferRange || looper.annotationRange ||
            (marker?.end_ms != null ? {start:marker.start_ms,end:marker.end_ms} : null);
        if (range?.end > range?.start) choices.push({label:'Označený rozsah',
            target:{...medium,target:'range',start_ms:range.start,end_ms:range.end}});
        const loop = looper.notes.loop;
        if (loop?.end_ms > loop?.start_ms) choices.push({label:'Aktivní smyčka',
            target:{...medium,target:'loop',start_ms:loop.start_ms,end_ms:loop.end_ms}});
        if (looper.audio.loop && Number.isFinite(looper.audio.duration)) choices.push({label:'Aktivní smyčka',
            target:{...medium,target:'loop',start_ms:0,end_ms:Math.round(looper.audio.duration * 1000)}});
        if (marker?.timestamp_id) choices.push({label:'Časová značka',
            target:{...medium,target:'timestamp',timestamp_id:marker.timestamp_id}});
        return choices;
    }
    copy.onclick = () => {
        if (!looper) return;
        looperMenu.open = false;
        if (window.Vz2Share?.available) window.Vz2Share.present(shareOptions());
        else window.Vz2CarMode.openShare(id,'looper',Math.round(looper.audio.currentTime * 1000));
    };
    download.onclick = () => { looperMenu.open = false; };
    offline.onclick = async () => {
        const current = looper; if (!current) return;
        if (current.cached && !confirm('Odebrat tuto offline kopii pouze z prohlížeče?')) return;
        offline.disabled = true;
        const wasCached = current.cached;
        try {
            if (wasCached) await window.Vz2Downloads.removeKey(current.cacheKey);
            else {
                $('looper-offline-status').textContent = 'ukládám do zařízení…';
                current.blob = await window.Vz2Downloads.enqueue(current.file, { blob: current.blob, decode: !!current.blob });
                if (looper !== current || current.abort.signal.aborted) return;
                if (!current.audioSource?.blob && !current.url) {
                    current.url = window.Vz2Offline.useBlob(current.audio, current.blob, error);
                    current.audioSource?.release();
                }
                current.source = 'offline';
            }
            current.cached = !wasCached;
            if (looper === current) {
                offlineLabel(current.cached);
                window.Vz2Notices.show($('looper-storage-error'), '');
            }
        }
        catch (e) {
            if (looper === current) {
                offlineLabel(current.cached);
                window.Vz2Notices.show($('looper-storage-error'), e.message, 'error', $('looper-panel'), current);
            }
        }
        finally { if (looper === current) offline.disabled = false; }
    };
    document.addEventListener('vz2:timestamp-selected', e => {
        if (e.detail?.recording_id === Number(looper?.recording.id)) looper.segments?.select(e.detail.recording_id, e.detail.item_id, false);
        else return;
        $('looper-wave-markers').querySelectorAll('[data-annotation-id]').forEach(marker => marker.setAttribute('aria-pressed',
            String(e.detail?.recording_id === Number(looper?.recording.id) && e.detail?.item_id === marker.dataset.annotationId)));
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && looperMenu.open) { looperMenu.open = false; e.preventDefault(); return; }
    });
    document.addEventListener('click', e => { if (looperMenu.open && !looperMenu.contains(e.target)) looperMenu.open = false; });
    new ResizeObserver(() => { if (looper && !collapsed) draw(); }).observe($('looper-wave-scroll'));
    new ResizeObserver(() => {
        if (!looper) return;
        const width = $('looper-segments').clientWidth;
        if (width === looper.segmentsWidth) return;
        looper.segmentsWidth = width;
        if (width) looper.segments?.setOptions({});
    }).observe($('looper-segments'));
    setInterval(update, 100);
    window.Vz2Player = {
        getState, openLooper, closeLooper, sameFile, toggle, chapters, activeChapters, shareOptions,
        listenContinuously() {
            if (!looper?.file) return;
            looper.audio.loop = false;
            window.Vz2TimestampPlayback.clear(looper.notes);
            update();
        },
        revokeSource() {
            pending?.abort();
            if (!looper) return;
            clearSystem();
            const old = looper;
            old.abort.abort(); old.unwatch?.();
            window.Vz2Playback.release(old.audio);
            old.audio.removeAttribute('src'); old.audio.load();
            old.audioSource?.release();
            if (old.url) URL.revokeObjectURL(old.url);
            old.peaks = old.blob = old.url = old.audioSource = old.file = null;
            old.phase = 'archived';
            old.segments?.setWaveform(old.recording.id, null);
            layout();
            error('Audio se změnilo. Otevřete nahrávku znovu.');
        },
        cancelPending: () => pending?.abort(),
        permit: () => window.Vz2TimestampEditor.permit(looper?.notes),
        collapse() {
            if (mode === 'empty') return;
            exitFullscreen();
            if (collapsed) return;
            collapsed = true; layout();
        },
        openTimestamps() {
            if (!looper) return;
            collapsed = false; layout();
            $('looper-action-row').querySelector('[aria-controls="looper-timestamps"]')?.focus();
            looper.notes.openDrawer();
        },
        seek(seconds) {
            if (mode === 'looper') seek(seconds);
        },
        async play() {
            if (looper?.phase === 'ready' && !window.Vz2TimestampPlayback.resume(looper.notes)) await window.Vz2Playback.play(looper.audio);
            update();
        },
        pause() { if (mode === 'looper') looper && window.Vz2Playback.pause(looper.audio); update(); },

    };
    layout();
}());
