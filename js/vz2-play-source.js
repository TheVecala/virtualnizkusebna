// A play and a file have different identities. All times here are integer ms.
(function (root) {
    'use strict';
    const refused = new Map();
    const ms = n => Number.isSafeInteger(n) && n >= 0;
    const version = s => JSON.stringify([s.cachePrefix, s.userId, s.source.recording_id,
        s.file.id, s.file.sha256, s.file.byte_size]);
    const key = s => JSON.stringify([s.context, s.id, s.name, s.sourceKey, version(s),
        s.source.start_ms, s.source.end_ms,
        s.context === 'matrix' && [s.song_id, s.rehearsal_id, s.range.start_ms, s.range.end_ms, s.originalId, s.clipId]]);
    const invalid = () => Error('Neplatný zdroj nebo časový rozsah nahrávky.');
    let revoked = false;
    document.addEventListener('vz2:session-revoked', () => { revoked = true; });
    function checkSession(data, status) {
        if (status === 401 || data && data.userId !== root.VZ2.userId) {
            if (!revoked) document.dispatchEvent(new Event('vz2:session-revoked'));
        }
        if (revoked) throw Error('Přihlášení vypršelo. Obnovte stránku.');
    }
    function bounds(s, duration = s.source.duration_ms) {
        const original = s.sourceKey === 'original';
        const start = original ? s.source.start_ms : 0;
        const end = original ? s.source.end_ms : null;
        if (!ms(start) || end !== null && (!ms(end) || end <= start)
            || duration != null && (!ms(duration) || duration <= start)) throw invalid();
        return { start, end: end == null ? duration ?? null : Math.min(end, duration ?? end),
            open: original && end === null };
    }
    function snapshot(payload, context = 'recordings') {
        if (!payload) throw invalid();
        const { item, id, file, source, name, rule } = payload;
        if (!['play','open_original'].includes(name) || !rule?.allowed || id !== item.id ||
            !source?.available || source.state !== 'available' || !file?.url || !file.sha256 ||
            file.id !== source.file_id || !source.recording_id || !file.id || !(file.byte_size > 0) ||
            !['original','clip','recording'].includes(rule.source) ||
            name === 'open_original' && rule.source !== 'original') throw invalid();
        if (context === 'matrix' && (!item.song_id || !item.rehearsal_id || id !== 'play:' + item.play_id
            || item.range?.completeness === 'open' || item.range?.start_ms != null && item.range.end_ms == null)) throw invalid();
        const s = Object.freeze({ context, id, name, play_id:item.play_id, song_id:item.song_id,
            rehearsal_id:item.rehearsal_id, sourceKey:rule.source,
            originalId:item.sources.original?.recording_id, clipId:item.sources.clip?.recording_id,
            source:Object.freeze({...source}), file:Object.freeze({...file}), range:Object.freeze({...item.range}),
            cachePrefix:root.VZ2.cachePrefix, userId:root.VZ2.userId });
        bounds(s);
        return s;
    }
    // A denied cell entry also invalidates its alternate preview (clip or original).
    const accessKey = s => s.context === 'matrix'
        ? JSON.stringify([s.context, s.cachePrefix, s.userId, s.song_id, s.rehearsal_id, s.id])
        : key(s);
    function invalidate(s, message = 'Audio už není dostupné. Obnovte seznam nahrávek.') {
        refused.set(accessKey(s), message);
        document.dispatchEvent(new CustomEvent('vz2:play-invalid', { detail:accessKey(s) }));
    }
    function verify(s) {
        checkSession(s);
        if (s.cachePrefix !== root.VZ2.cachePrefix || refused.has(accessKey(s)))
            throw Error(refused.get(accessKey(s)) || 'Audio už není dostupné. Obnovte seznam nahrávek.');
    }
    async function resolve(s, signal, { offline = true } = {}) {
        checkSession(s);
        if (s.cachePrefix !== root.VZ2.cachePrefix) throw invalid();
        let response;
        try { response = await root.Vz2PlayPreview.detail(s.context, s.id, signal); }
        catch (error) {
            signal.throwIfAborted();
            if (!(error instanceof TypeError) || !offline) throw error;
            verify(s);
            let storageError = false;
            const local = await root.Vz2Downloads.local(s.file).catch(() => { storageError = true; });
            signal.throwIfAborted();
            verify(s);
            if (!local) throw root.Vz2Downloads.connectionError(storageError);
            return Object.freeze({...s, localOnly:true});
        }
        signal.throwIfAborted();
        checkSession(null, response.status);
        if (!response.ok) {
            const reason = {403:'Audio už není dostupné. Přístup byl zamítnut.',
                404:'Audio už není dostupné. Nahrávka nebyla nalezena.'}[response.status];
            if (reason) invalidate(s, reason);
            throw Object.assign(Error(reason || 'Dostupnost nahrávky nelze ověřit. Chyba serveru (HTTP ' +
                response.status + '). Zkuste to později.'), {status:response.status});
        }
        const data = await response.json();
        signal.throwIfAborted();
        checkSession(data);
        if (!data.ok || data.version !== 1 || data.context !== s.context || data.item?.id !== s.id) throw invalid();
        const reported = data.item.sources?.[s.sourceKey];
        const file = data.files?.[reported?.file_id];
        if (reported?.recording_id === s.source.recording_id &&
            (['restricted','deleted','missing','unsafe_path','deleting'].includes(reported.state) ||
             file && file.id === s.file.id && file.sha256 !== s.file.sha256)) {
            root.Vz2Downloads.revoke(s.file);
            document.dispatchEvent(new CustomEvent('vz2:audio-denied', {detail:s.file}));
        }
        const action = root.Vz2PlaysModel.action(data, data.item, s.name);
        let fresh;
        try { fresh = snapshot(action, s.context); }
        catch { invalidate(s); throw Error('Audio už není dostupné. Obnovte seznam nahrávek.'); }
        if (key(fresh) !== key(s)) {
            invalidate(s);
            throw Error('Zdroj nebo hranice se změnily. Obnovte seznam nahrávek.');
        }
        root.Vz2Downloads.allow(fresh.file);
        refused.delete(accessKey(s));
        return fresh;
    }
    async function acquire(s, signal) {
        verify(s);
        const result = await root.Vz2Downloads.source(s.file, { signal });
        try {
            signal.throwIfAborted();
            verify(s);
            if (s.localOnly && !result.local) throw invalid();
            return result;
        } catch (e) { result.release(); throw e; }
    }
    // A verified edit map must identify BOTH physical versions. Neither a link
    // nor matching durations establish an offset. VZ2.6 supplies no such map.
    function convert(from, to, position, mapping) {
        const inside = (s, p) => {
            const b = bounds(s);
            return ms(p) && p >= b.start && (b.end == null || p <= b.end);
        };
        if (from && inside(from, position)) {
            if (version(from) === version(to) && inside(to, position))
                return { exact:true, position_ms:position, reason:'same' };
            const original = from.sourceKey === 'original' ? from : to;
            const clip = from.sourceKey === 'clip' ? from : to;
            if (mapping && from.id === to.id && original !== clip && original.sourceKey === 'original'
                && clip.sourceKey === 'clip' && mapping.original === version(original) && mapping.clip === version(clip)
                && ms(mapping.original_ms) && ms(mapping.clip_ms)) {
                const offset = mapping.original_ms - mapping.clip_ms;
                const p = position + (from === clip ? offset : -offset);
                if (inside(to, p)) return { exact:true, position_ms:p, reason:'offset' };
            }
        }
        return { exact:false, position_ms:bounds(to).start, reason:'unknown' };
    }
    root.Vz2PlaySource = { reason:s => refused.get(accessKey(s)), snapshot, version, key, accessKey, bounds, convert, resolve, acquire, invalidate, verify, checkSession };
})(window);
