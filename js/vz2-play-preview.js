(function (root) {
    'use strict';

    const refused = new Set();
    const version = file => JSON.stringify([file.id, file.sha256, file.byte_size, file.url]);

    function detail(context, id, signal) {
        const url = 'php/ajax/vz2_plays.php?' + new URLSearchParams({ context, id });
        return fetch(url, { signal, cache:'no-store', credentials:'same-origin' });
    }

    async function resolve(item, signal, context, { accept = () => true } = {}) {
        const key = context + ':' + item.id + ':' + version(item.file);
        let response;
        try { response = await detail(context, item.id, signal); }
        catch (error) {
            if (!signal.aborted && error instanceof TypeError && !refused.has(key)
                && await root.Vz2Downloads.local(item.file).catch(() => null)
                && !signal.aborted && !refused.has(key)) return item;
            if (!signal.aborted && error instanceof TypeError) {
                if (refused.has(key)) throw TypeError('Přístup k této nahrávce je nutné znovu ověřit.');
                throw root.Vz2Downloads.connectionError();
            }
            throw error;
        }
        signal.throwIfAborted();
        if (context === 'playlists') root.Vz2PlaySource?.checkSession(null, response.status);
        if (!response.ok) {
            const message = {
                401:'Přihlášení vypršelo. Obnov stránku a přihlas se.',
                403:'K nahrávce nemáš přístup.',
                404:'Nahrávka už není dostupná.'
            }[response.status];
            if (message) refused.add(key);
            throw Object.assign(Error(message || 'Aktuální dostupnost nahrávky nelze ověřit.'),
                { refused:!!message, status:response.status });
        }
        const data = await response.json();
        signal.throwIfAborted();
        if (context === 'playlists') root.Vz2PlaySource?.checkSession(data);
        const playback = data.version === 1 && data.context === context && data.item?.id === item.id && accept(data.item)
            ? root.Vz2PlaysModel.action(data, data.item, 'play') : null;
        if (!playback?.file?.url) {
            refused.add(key);
            throw Object.assign(Error('Audio už není dostupné. Obnov seznam nahrávek.'), { refused:true });
        }
        if (version(playback.file) === version(item.file)) refused.delete(key);
        else refused.add(key);
        return queueItem(playback);
    }

    function queueItem({ id, item, source, file }) {
        return { id, available:true, file, start_ms:source.start_ms, end_ms:source.end_ms,
            title:[item.song_title, item.label, item.rehearsal_title].filter(Boolean).join(' · ') || file.display_name,
            technical:root.Vz2PlaysModel.technical(item) };
    }

    root.Vz2PlayPreview = { queueItem, resolve, detail };
})(window);
