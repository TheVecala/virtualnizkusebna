(function (root) {
    'use strict';

    async function resolve(item, signal, context) {
        const url = 'php/ajax/vz2_plays.php?' + new URLSearchParams({ context, id:item.id });
        let response;
        try { response = await fetch(url, { signal }); }
        catch (error) {
            if (!signal.aborted && error instanceof TypeError && await root.Vz2Downloads.local(item.file).catch(() => null)) return item;
            throw error;
        }
        if (!response.ok) {
            if (response.status === 404) throw new Error('Zahrání už není dostupné.');
            if (response.status === 401) throw new Error('Přihlášení vypršelo. Obnov stránku a přihlas se.');
            throw new Error('Aktuální dostupnost nahrávky nelze ověřit.');
        }
        const data = await response.json();
        const playback = data.version === 1 && data.context === context && data.item?.id === item.id
            ? root.Vz2PlaysModel.action(data, data.item, 'play') : null;
        if (!playback?.file?.url) throw new Error('Audio už není dostupné. Obnov seznam nahrávek.');
        return queueItem(playback);
    }

    function queueItem({ id, item, source, file }) {
        return { id, available:true, file, start_ms:source.start_ms, end_ms:source.end_ms,
            title:[item.song_title, item.label, item.rehearsal_title].filter(Boolean).join(' · ') || file.display_name,
            technical:root.Vz2PlaysModel.technical(item) };
    }

    root.Vz2PlayPreview = { queueItem, resolve };
})(window);
