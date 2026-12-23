/* One queue per page, shared by all views; compatible with existing audio keys. */
(function (root) {
    'use strict';
    const db = root.idbKeyval.createStore('zkusebna-vz2-cache', 'audio'), tasks = new Map(), listeners = new Set();
    const prefix = () => root.VZ2.cachePrefix;
    const key = f => prefix() + 'audio:' + f.id + ':' + f.sha256;
    let denied = false;
    const blocked = new Set();
    function checkAccess(file) {
        if (denied || blocked.has(key(file))) throw Error('Nahrávka již není dostupná.');
    }
    const valid = (blob, f) => blob instanceof Blob && (f.byte_size == null || blob.size === Number(f.byte_size));
    const checkAbort = signal => { if (signal?.aborted) throw new DOMException('Načítání audia bylo zrušeno.', 'AbortError'); };
    let running = false, cacheRevision = 0;
    const cacheChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(prefix() + 'audio-cache') : null;
    if (cacheChannel) cacheChannel.onmessage = () => {
        ++cacheRevision;
        listeners.forEach(fn => fn());
    };
    const cacheChanged = () => { ++cacheRevision; cacheChannel?.postMessage(null); };
    const notify = () => {
        if (snapshot().some(t => ['queued', 'checking', 'downloading', 'saving'].includes(t.state)))
            root.addEventListener('beforeunload', warn);
        else root.removeEventListener('beforeunload', warn);
        try { sessionStorage.setItem(prefix() + 'downloads:pending', JSON.stringify(snapshot().filter(t => !['complete', 'cancelled'].includes(t.state)).map(t => t.file))); } catch (_) { /* Queue can still run when session storage is full. */ }
        listeners.forEach(fn => fn()); document.dispatchEvent(new Event('vz2:downloads-updated'));
    };
    const reads = new Map();
    async function local(file) {
        checkAccess(file);
        const id = key(file);
        if (!reads.has(id)) {
            const read = root.idbKeyval.get(id, db).finally(() => reads.delete(id));
            reads.set(id, read);
        }
        const blob = await reads.get(id);
        checkAccess(file);
        return valid(blob, file) ? blob : null;
    }
    async function downloadFile(file, progress, signal) {
        try {
            return await root.Vz2Offline.download(file.url, file.byte_size, progress, signal);
        } catch (error) {
            if (error.status === 401) document.dispatchEvent(new Event('vz2:session-revoked'));
            if ([403, 404].includes(error.status)) {
                api.revoke(file);
                document.dispatchEvent(new CustomEvent('vz2:audio-denied', {detail:file}));
            }
            throw error;
        }
    }
    // Playback never saves implicitly. Only decoders request a full download;
    // media elements can stream the URL when no complete local copy exists.
    async function read(file, { download = false, signal, onProgress = () => {} } = {}) {
        checkAbort(signal);
        let blob = null, storageError = false;
        try { blob = await local(file); } catch (_) { storageError = true; }
        checkAbort(signal);
        checkAccess(file);
        const saved = !!blob;
        if (!blob && download) {
            onProgress(0);
            blob = await downloadFile(file, onProgress, signal);
            checkAbort(signal);
        }
        checkAccess(file);
        return { blob, local: saved, storageError };
    }
    function snapshot() { return [...tasks.values()].map(t => ({ key: t.key, file: t.file, state: t.state, progress: t.progress, error: t.error })); }
    function releaseTask(task) {
        task.blob = null; task.promise = null; task.resolve = null; task.reject = null;
    }
    async function pump() {
        if (running) return;
        running = true;
        try {
            for (const task of tasks.values()) {
                if (task.state !== 'queued') continue;
                task.state = 'checking'; notify();
                try {
                    let blob = await local(task.file);
                    if (task.cancelled) throw new DOMException('Stažení zrušeno.', 'AbortError');
                    if (!blob) {
                        task.state = 'downloading'; notify();
                        blob = task.blob || await downloadFile(task.file, value => {
                            task.progress = value; notify();
                        }, task.controller.signal);
                        if (!valid(blob, task.file)) throw Error('Audio se nestáhlo celé.');
                        if (task.cancelled) throw new DOMException('Stažení zrušeno.', 'AbortError');
                        task.state = 'saving'; notify();
                        const name = task.file.original_name;
                        await root.idbKeyval.set(task.key, name ? new File([blob], name, { type: blob.type }) : blob, db);
                        // Cancellation during the IndexedDB transaction must not leave a new copy behind.
                        if (task.cancelled) { await root.idbKeyval.del(task.key, db); throw new DOMException('Stažení zrušeno.', 'AbortError'); }
                    }
                    task.state = 'complete'; task.progress = 100; task.resolve(blob);
                    cacheChannel?.postMessage(null);
                } catch (e) {
                    task.state = task.cancelled ? 'cancelled' : 'failed';
                    task.error = e.name === 'QuotaExceededError' ? 'V zařízení není dost místa. Odeberte nepotřebné místní kopie.' : e.message;
                    task.reject(e);
                } finally { releaseTask(task); notify(); }
            }
        } finally { running = false; if ([...tasks.values()].some(t => t.state === 'queued')) void pump(); }
    }
    function enqueue(file, options = {}) {
        if (denied || file && blocked.has(key(file))) return Promise.reject(Error('Soubor není dostupný.'));
        if (!file?.id || !file.sha256 || !file.url) return Promise.reject(Error('Soubor není dostupný.'));
        const id = key(file), old = tasks.get(id);
        if (old && ['queued', 'checking', 'downloading', 'saving'].includes(old.state)) return old.promise;
        const task = { key: id, file: { ...file }, state: 'queued', progress: 0, controller: new AbortController(), blob: options.blob, cancelled: false };
        const promise = task.promise = new Promise((resolve, reject) => { task.resolve = resolve; task.reject = reject; });
        task.promise.catch(() => {}); // UI callers may only observe the queue.
        tasks.set(id, task); notify(); void pump(); return promise;
    }
    async function cancel(id) {
        const task = tasks.get(id);
        if (!task || !['queued', 'checking', 'downloading', 'saving'].includes(task.state)) return;
        task.cancelled = true; task.controller.abort();
        if (task.state === 'queued') {
            task.state = 'cancelled';
            task.reject(new DOMException('Stažení zrušeno.', 'AbortError'));
            releaseTask(task);
            notify();
            return;
        }
        await task.promise.catch(() => {});
    }
    async function removeKey(id) {
        if (!id.startsWith(prefix())) throw Error('Neplatný místní soubor.');
        await cancel(id); await root.idbKeyval.del(id, db); tasks.delete(id); cacheChanged(); notify();
    }
    async function storedBlob(id) {
        const permitted = () => !denied && !blocked.has(id) && typeof id === 'string' && id.startsWith(prefix() + 'audio:');
        if (!permitted()) return null;
        const blob = await root.idbKeyval.get(id, db);
        return permitted() && blob instanceof Blob ? blob : null;
    }
    async function inventory(files) {
        if (denied) return [];
        const rows = [];
        for (const id of await root.idbKeyval.keys(db)) {
            if (denied) return [];
            if (files && !files.has(id)) continue;
            const blob = await storedBlob(id);
            if (blob && (!files || valid(blob, files.get(id)))) rows.push({ key: id, name: blob.name || 'Audio ' + id.slice((prefix() + 'audio:').length).split(':')[0], size: blob.size });
        }
        return denied ? [] : rows.filter(row => !blocked.has(row.key));
    }
    const api = root.Vz2Downloads = {
        // Tabler wifi-off 3.19.0 (MIT, licence in vz2-ratings.js).
        offlineIconPath: 'M12 18l.01 0M9.172 15.172a4 4 0 0 1 5.656 0M6.343 12.343a7.963 7.963 0 0 1 3.864 -2.14m4.163 .155a7.965 7.965 0 0 1 3.287 2M3.515 9.515a12 12 0 0 1 3.544 -2.455m3.101 -.92a12 12 0 0 1 10.325 3.374M3 3l18 18',
        connectionError(storageError = false) {
            return TypeError('Spojení se serverem se nezdařilo. Zkontrolujte připojení. ' + (storageError
                ? 'Místní úložiště nelze ověřit.'
                : 'Nahrávka není v zařízení. Pro poslech bez připojení ji předem uložte volbou „Podržet v zařízení“.'));
        },
        revoke(file) {
            if (file) blocked.add(key(file)); else denied = true;
            for (const id of tasks.keys()) if (denied || blocked.has(id)) void cancel(id);
        },
        allow(file) { blocked.delete(key(file)); },
        key, local, read, enqueue, cancel, removeKey, snapshot, inventory, storedBlob,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        watch(file, element, fn, onError) {
            let previous, active = true;
            const listener = () => {
                if (!active || !element.isConnected) { listeners.delete(listener); return; }
                const state = tasks.get(key(file))?.state || 'absent';
                if (['queued', 'checking', 'downloading', 'saving'].includes(state)) return;
                const version = state + ':' + cacheRevision;
                if (version === previous) return;
                previous = version;
                local(file).then(blob => {
                    if (active && previous === version && element.isConnected) fn(!!blob, blob);
                }).catch(error => {
                    if (active && previous === version && element.isConnected) onError?.(error);
                });
            };
            listeners.add(listener);
            queueMicrotask(listener);
            return () => { active = false; listeners.delete(listener); };
        },
        playSource(button, source) {
            const value = source ? source === 'offline' ? 'offline' : 'web' : '';
            if ((button.dataset.playSource || '') === value) return;
            if (value) {
                button.dataset.playSource = value;
                button.setAttribute('aria-description', value === 'offline' ? 'Přehrávání ze zařízení' : 'Přehrávání ze sítě');
            } else {
                delete button.dataset.playSource;
                button.removeAttribute('aria-description');
            }
        },
        watchFiles(files, element, onChange) {
            const playable = files.filter(file => file?.url);
            if (!playable.length) return () => {};
            const saved = new Set();
            const update = () => onChange(saved.size === playable.length ? 'offline' : 'web', saved.size, playable.length);
            update();
            const watches = playable.filter(file => file.sha256).map(file => api.watch(file, element, available => {
                if (available) saved.add(file);
                else saved.delete(file);
                update();
            }));
            return () => watches.forEach(unwatch => unwatch());
        },
        markLocal(label, files, onChange) {
            if (!files.some(file => file?.url)) return () => {};
            const dot = document.createElement('span');
            dot.className = 'device-audio-dot';
            dot.setAttribute('role', 'img');
            label.prepend(dot);
            return api.watchFiles(files, dot, (source, saved, total) => {
                const text = source === 'offline' ? 'V zařízení' : saved ? saved + ' z ' + total + ' stop v zařízení' : 'Ze sítě';
                label.dataset.deviceSource = source;
                dot.dataset.partial = String(saved > 0 && saved < total);
                dot.title = text;
                dot.setAttribute('aria-label', text);
                onChange?.(source);
            });
        },
        async source(file, options) {
            const result = await read(file, options);
            checkAbort(options?.signal);
            checkAccess(file);
            if (!result.blob && root.navigator?.onLine === false) throw api.connectionError(result.storageError);
            const url = result.blob ? URL.createObjectURL(result.blob) : file.url;
            let released = false;
            return { ...result, url, release() { if (!released && result.blob) URL.revokeObjectURL(url); released = true; } };
        },
        async clear() {
            await Promise.all([...tasks.keys()].map(cancel));
            for (const id of await root.idbKeyval.keys(db)) if (typeof id === 'string' && id.startsWith(prefix())) await root.idbKeyval.del(id, db);
            tasks.clear(); cacheChanged(); notify();
        },
        async plan(recordings) {
            const files = new Map();
            for (const r of recordings) for (const f of r.files || []) if (f.url && f.sha256) files.set(key(f), { ...f, recording_title: r.title });
            const saved = new Map((await inventory(files)).map(r => [r.key, r]));
            let stored = 0, missingBytes = 0, unknown = 0;
            const missing = [];
            for (const [id, f] of files) {
                if (saved.has(id)) stored++;
                else { missing.push(f); if (f.byte_size == null) unknown++; else missingBytes += Number(f.byte_size); }
            }
            return { total: files.size, stored, missing, missingBytes, unknown };
        },
        async enqueueRecordings(recordings) { const plan = await api.plan(recordings); return Promise.allSettled(plan.missing.map(f => enqueue(f))); }
    };
    // Restored tasks require an explicit retry; reopening a page never downloads audio by itself.
    try {
        const saved = JSON.parse(sessionStorage.getItem(prefix() + 'downloads:pending') || '[]');
        for (const file of Array.isArray(saved) ? saved : []) if (file?.id && file.sha256 && file.url) {
            tasks.set(key(file), { key: key(file), file, state: 'interrupted', error: 'Stránka byla zavřena. Stažení lze spustit znovu.', progress: 0 });
        }
    } catch (_) { /* No pending queue. */ }
    function warn(event) { event.preventDefault(); event.returnValue = ''; }
})(window);
