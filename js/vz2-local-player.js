(function (root) {
    'use strict';
    const sources = root.Vz2PlaySource, playback = root.Vz2Playback;
    const time = ms => ms == null ? '–:––' : root.Vz2PlaysModel.time(ms);
    function create({ header, ownerId = header, context = 'recordings', onOpenLooper, onChange, onError }) {
        const rows = new Set(), events = new AbortController();
        const controls = document.createElement('div'), mini = document.createElement('div');
        controls.className = 'vz2-local-controls';
        controls.innerHTML = '<output></output><input type="range" min="0" step="1" aria-label="Pozice v nahrávce"><output></output><small role="status"></small>';
        const [elapsed, slider, total, status] = controls.children;
        for (const [delta, before] of [[-10, slider], [10, total]]) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = delta < 0 ? '−10' : '+10';
            button.setAttribute('aria-label', delta < 0 ? 'Zpět o 10 sekund' : 'Vpřed o 10 sekund');
            button.onclick = () => seek(snapshot().relative_ms + delta * 1000);
            controls.insertBefore(button, before);
        }
        mini.className = 'vz2-local-summary';
        mini.innerHTML = '<span></span><button type="button" aria-label="Pozastavit">Ⅱ</button>';
        mini.hidden = true;
        header.append(mini);
        const pauseButton = mini.lastElementChild;
        let current, timer, visible = true, destroyed = false, revision = 0, handoff, probe;
        let restoreFocus;
        function restore(row) {
            if (!restoreFocus || row.id !== restoreFocus.id || !visible) return;
            const saved = restoreFocus;
            restoreFocus = null;
            queueMicrotask(() => {
                if (destroyed || !row.node.isConnected || document.activeElement !== document.body) return;
                (saved.slider ? slider : row.button).focus({preventScroll:true});
            });
        }
        const handle = playback.register(ownerId, { pause() {
            clearTimeout(timer);
            if (!current) return;
            current.audio?.pause();
            if (current.phase === 'loading' && !current.ready) release(current);
            if (current.phase !== 'error' && current.phase !== 'ended') current.phase = 'paused';
            paint();
        } });
        const position = s => s.ready ? Math.round(s.audio.currentTime * 1000) : s.initial ?? s.start;
        function snapshot() {
            const s = current;
            if (!s) return null;
            const p = s.phase === 'ended' ? s.end : Math.max(s.start, Math.min(position(s), s.end ?? Infinity));
            return { id:s.source.id, phase:s.phase, source:s.source, position_ms:p,
                relative_ms:p - s.start, duration_ms:s.end == null ? null : s.end - s.start,
                playing:!!s.audio && !s.audio.paused, local:s.media?.local };
        }
        function paintTime() {
            const state = snapshot();
            if (!state) return;
            elapsed.textContent = time(state.relative_ms);
            total.textContent = time(state.duration_ms);
            elapsed.setAttribute('aria-label', 'Čas od začátku');
            total.setAttribute('aria-label', 'Délka přehrávání');
            slider.disabled = !current.ready || state.phase === 'loading';
            for (const button of controls.querySelectorAll(':scope > button')) button.disabled = slider.disabled;
            slider.max = state.duration_ms ?? 0;
            slider.value = state.relative_ms;
            slider.setAttribute('aria-valuetext', elapsed.textContent + ' z ' + total.textContent);
            onChange?.(state);
        }
        function paint() {
            const s = current, busy = !!handle.current();
            let found = false;
            for (const row of rows) {
                const selected = !found && row.id === s?.source.id;
                row.node.classList.toggle('is-playing-item', selected);
                row.button.textContent = selected && busy ? 'Ⅱ' : '▶';
                row.button.setAttribute('aria-label', (selected && busy ? 'Pozastavit' : 'Přehrát') + ' · ' + row.title);
                const actual = selected && s.media ? (s.media.local ? 'offline' : 'web') : row.available;
                root.Vz2Downloads.playSource(row.button, actual);
                if (selected) {
                    found = true;
                    if (controls.parentNode !== row.node) row.node.insertBefore(controls, row.node.lastElementChild);
                    s.title = row.title;
                    restore(row);
                }
            }
            if (!found) controls.remove();
            mini.hidden = !busy || visible && found;
            if (!s) { root.Vz2Notices.show(status, ''); onChange?.(null); return; }
            mini.firstElementChild.textContent = s.title;
            root.Vz2Downloads.playSource(pauseButton, s.media?.local ? 'offline' : 'web');
            const inRow = visible && found;
            const text = s.error || (s.phase === 'loading' ? 'Načítám audio…' :
                s.phase === 'ended' ? 'Nahrávka dohrála.' :
                s.open ? 'Konec úseku není určen. Přehrává se do konce nahrávky.' : '');
            root.Vz2Notices.show(status, text, s.error ? 'error' : s.phase === 'ended' ? 'success' : 'info',
                inRow ? controls : header, s);
            const copy = status.querySelector('.vz2-notice-text');
            if (copy && !inRow && s.error) copy.dataset.source = s.title + ' · ';
            else if (copy) delete copy.dataset.source;
            paintTime();
        }
        function release(s) {
            clearTimeout(timer);
            if (s.audio) {
                s.listeners.abort();
                s.audio.pause();
                playback.detach(s.audio);
                s.audio.removeAttribute('src');
                s.audio.load();
                s.audio.remove();
                s.media.release();
                s.audio = s.media = null;
            }
            s.ready = false;
        }
        function close() {
            ++revision;
            handoff?.abort();
            probe?.abort();
            handle.pause();
            if (current) release(current);
            current = null;
            restoreFocus = null;
            paint();
        }
        function fail(s, message) {
            if (s !== current || s.phase === 'error') return;
            ++revision;
            handoff?.abort();
            handle.pause();
            release(s);
            s.phase = 'error';
            s.error = message;
            paint();
        }
        function update(s) {
            if (s !== current || !s.ready || s.audio.dataset.sourceSwitching) return;
            clearTimeout(timer);
            const audio = s.audio, p = position(s);
            if (p < s.start) audio.currentTime = s.start / 1000;
            const bounded = s.end < Math.round(audio.duration * 1000);
            if (audio.ended || (bounded || audio.paused) && p >= s.end) {
                if (s.phase !== 'ended' || p > s.end) {
                    s.phase = 'ended';
                    handle.pause();
                    if (bounded && audio.currentTime !== s.end / 1000) audio.currentTime = s.end / 1000;
                    paint();
                }
                return;
            }
            if (handle.current() && !audio.paused && !audio.seeking && p < s.end)
                timer = setTimeout(() => update(s), Math.min(120, Math.max(4, s.end - p)));
            paintTime();
        }
        function prepare(s, ticket) {
            const audio = s.audio = document.createElement('audio');
            s.listeners = new AbortController();
            const signal = s.listeners.signal;
            audio.preload = 'metadata';
            audio.dataset.source = s.media.local ? 'offline' : 'web';
            audio.hidden = true;
            audio.setAttribute('playsinline', '');
            header.append(audio);
            return new Promise((resolve, reject) => {
                let done = false;
                const finish = error => {
                    if (done) return;
                    done = true;
                    clearTimeout(timeout);
                    ticket.signal.removeEventListener('abort', abort);
                    if (error) reject(error); else resolve();
                };
                const abort = () => finish(new DOMException('Zrušeno', 'AbortError'));
                const timeout = setTimeout(() => finish(Error('Načítání trvá příliš dlouho.')), 30000);
                ticket.signal.addEventListener('abort', abort, { once:true });
                audio.addEventListener('error', () => {
                    const message = 'Audio nelze přehrát.';
                    if (done) fail(s, message); else finish(Error(message));
                }, { signal });
                audio.addEventListener('loadedmetadata', () => {
                    if (!ticket.current()) return;
                    try {
                        Object.assign(s, sources.bounds(s.source, Math.round(audio.duration * 1000)));
                        if (!s.start) return finish();
                        audio.addEventListener('seeked', () => positionReady(), { once:true, signal });
                        function positionReady() {
                            if (Math.abs(audio.currentTime * 1000 - s.start) > 2) finish(Error('Nelze nastavit začátek úseku.'));
                            else finish();
                        }
                        audio.currentTime = s.start / 1000;
                    } catch (e) { finish(e); }
                }, { signal, once:true });
                for (const name of ['timeupdate','seeking','seeked','ended','playing'])
                    audio.addEventListener(name, () => update(s), { signal });
                audio.src = s.media.url;
            });
        }
        function select(payload) {
            const source = sources.snapshot(payload, context);
            if (destroyed) throw Error('Seznam je zavřený.');
            if (current && sources.key(current.source) === sources.key(source)) return;
            close();
            current = { source, ...sources.bounds(source), phase:'paused', title:payload.item.label || source.file.display_name };
            paint();
        }
        function openAt(payload, positionMs) {
            select(payload);
            pause();
            if (Number.isSafeInteger(positionMs) && positionMs >= 0) {
                if (current.ready) seek(positionMs - current.start);
                else current.initial = positionMs;
            }
            paint();
        }
        // Explicit saving may switch the live transport, preserving its own ticket.
        function useLocal(file, blob) {
            const s = current;
            if (!s?.ready || s.phase === 'loading' || s.media.local || s.audio.dataset.sourceSwitching ||
                root.Vz2Downloads.key(s.source.file) !== root.Vz2Downloads.key(file) ||
                !(blob instanceof Blob) || blob.size !== s.source.file.byte_size) return;
            sources.verify(s.source);
            const url = root.Vz2Offline.useBlob(s.audio, blob, text => {
                if (s === current) { pause(); onError?.(text); }
            }, handle);
            s.media.release();
            s.media = { local:true, release:() => URL.revokeObjectURL(url) };
            paint();
        }
        async function play(payload) {
            if (destroyed) return;
            if (payload) select(payload);
            const s = current;
            if (!s || handle.current()) return;
            ++revision;
            handoff?.abort();
            probe?.abort();
            const ticket = handle.request();
            if (!ticket) return;
            s.phase = 'loading';
            s.error = '';
            paint();
            try {
                const source = await sources.resolve(s.source, ticket.signal);
                if (!ticket.current()) return;
                const resumeAt = position(s);
                if (s.ready && source.localOnly && !s.media.local) release(s);
                if (!s.ready) {
                    const media = await sources.acquire(source, ticket.signal);
                    if (!ticket.current()) { media.release(); return; }
                    s.media = media;
                    await prepare(s, ticket);
                    if (!ticket.current()) return;
                    s.ready = true;
                    s.initial = null;
                    if (resumeAt > s.start && resumeAt < s.end) s.audio.currentTime = resumeAt / 1000;
                }
                if (position(s) >= s.end || position(s) < s.start) s.audio.currentTime = s.start / 1000;
                if (!await playback.startMedia(s.audio, ticket) || !ticket.current()) return;
                s.phase = 'playing';
                paint();
                update(s);
            } catch (e) { if (ticket.current()) fail(s, e.message); }
        }
        function pause() { ++revision; handoff?.abort(); handle.pause(); }
        function seek(relative) {
            if (!current?.ready || !Number.isSafeInteger(relative) || current.phase === 'loading') return;
            ++revision;
            handoff?.abort();
            current.audio.currentTime = Math.max(current.start, Math.min(current.start + relative, current.end)) / 1000;
            if (!handle.current()) current.phase = 'paused';
            update(current);
            paint();
        }
        async function transfer(payload) {
            if (destroyed || !onOpenLooper) return false;
            handoff?.abort();
            const controller = handoff = new AbortController();
            const serial = ++revision, seq = playback.sequence();
            const valid = () => !destroyed && !controller.signal.aborted && revision === serial && playback.sequence() === seq;
            try {
                const target = sources.snapshot(payload, context);
                const sender = current?.source.id === target.id && (current.ready || current.initial != null) ? current : null;
                if (current?.phase === 'loading' && current.source.id === target.id) throw Error('Počkejte na načtení audia.');
                const ok = await onOpenLooper({ document, target, from:sender?.source, valid, signal:controller.signal,
                    position:() => sender ? snapshot()?.position_ms : null });
                if (!ok || !valid()) return false;
                if (sender && current === sender && handle.current()) handle.pause();
                return true;
            } catch (error) {
                if (valid()) onError?.(error.message);
                return false;
            } finally {
                if (handoff === controller) handoff = null;
            }
        }
        function bindRow(payload, node, button, title) {
            const row = { id:payload.id, node, button, title, available:'web' };
            rows.add(row);
            button.onclick = () => {
                if (current?.source.id === row.id && handle.current()) pause();
                else play(payload).catch(e => onError?.(e.message));
            };
            if (current?.source.id === row.id) paint();
            return {
                available(value) {
                    row.available = value;
                    if (current?.source.id !== row.id || !current.media) root.Vz2Downloads.playSource(button, value);
                },
                remove() {
                    if (document.activeElement === button || node.contains(slider) && document.activeElement === slider)
                        restoreFocus = { id:row.id, slider:document.activeElement === slider };
                    rows.delete(row);
                    button.onclick = null;
                    if (current?.source.id === row.id) paint();
                }
            };
        }
        function reconcile(data) {
            sources.checkSession(data);
            if (!current) return;
            const item = data.items[current.source.id];
            const action = item && root.Vz2PlaysModel.action(data, item, current.source.name);
            try { if (action && sources.key(sources.snapshot(action, context)) === sources.key(current.source)) return; }
            catch { /* Missing or unusable new version. */ }
            close();
        }
        async function recheck() {
            const s = current;
            if (!s) return;
            probe?.abort();
            const check = probe = new AbortController();
            try { await sources.resolve(s.source, check.signal, {offline:false}); }
            catch (e) {
                // Only transient network failures may leave an authorised stream running.
                if (check.signal.aborted || current !== s || s.phase === 'error' || e instanceof TypeError || e.status >= 500) return;
                fail(s, e.message);
            }
        }
        function destroy() {
            if (destroyed) return;
            destroyed = true;
            events.abort();
            close();
            handle.dispose();
            rows.clear();
            mini.remove();
        }
        const options = {signal:events.signal};
        document.addEventListener('visibilitychange', () => { if (current) update(current); }, options);
        document.addEventListener('vz2:play-invalid', e => {
            if (current && sources.accessKey(current.source) === e.detail) fail(current, sources.reason(current.source));
        }, options);
        document.addEventListener('vz2:audio-denied', e => {
            if (current && root.Vz2Downloads.key(e.detail) === root.Vz2Downloads.key(current.source.file))
                fail(current, 'Audio už není dostupné. Obnovte seznam nahrávek.');
        }, options);
        document.addEventListener('vz2:session-revoked', destroy, options);
        root.addEventListener('online', recheck, options);
        root.addEventListener('pageshow', event => { if (event.persisted) recheck(); }, options);
        root.addEventListener('pagehide', event => { if (!event.persisted) destroy(); else { pause(); handoff?.abort(); } }, options);
        pauseButton.onclick = pause;
        slider.oninput = () => seek(Number(slider.value));
        return { select, openAt, useLocal, play, pause, seek, bindRow, transfer, snapshot, reconcile, close, destroy,
            setVisibility(value) { visible = value; paint(); } };
    }
    function editorBridge(notify) {
        // Keep this document alive until the same-origin editor confirms adoption.
        // No position, file URL or permission is transported in a public link.
        let editor, opening = 0;
        return async function openLooper(job) {
            const attempt = ++opening;
            try { if (editor?.closed || editor && !editor.Vz2App) editor = null; }
            catch { editor = null; } // The tab may have navigated to a different origin.
            if (!editor) editor = window.open('index.php?v=2', '_blank');
            if (!editor) throw Error('Povolte otevření karty s Looperem a zkuste to znovu.');
            const tab = editor;
            tab.focus();
            notify('Otevírám v Looperu…');
            const deadline = Date.now() + 30000;
            while (!tab.closed && !tab.Vz2App?.canReceivePlay() && Date.now() < deadline && job.valid()) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            if (!job.valid()) { if (opening === attempt) notify(''); return false; }
            if (tab.closed || !tab.Vz2App?.canReceivePlay()) throw Error('Karta s Looperem není připravena.');
            const receiver = tab.Vz2App;
            try {
                const ok = await receiver.receivePlay({ ...job,
                    valid:() => job.valid() && !tab.closed && tab.Vz2App === receiver });
                if (opening === attempt) notify(ok || !job.valid() ? '' : 'Předání do Looperu nebylo dokončeno.');
                return ok;
            } catch (error) {
                if (opening === attempt) notify('');
                throw error;
            }
        };
    }
    root.Vz2LocalPlayer = { create, editorBridge };
})(window);
