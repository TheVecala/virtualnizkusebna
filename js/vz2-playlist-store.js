/* Shared playlist API client: usable by any workspace or listening view. */
(function (root) {
    'use strict';
    const endpoint = 'php/ajax/vz2_playlists.php';
    async function request(query = {}, body, signal) {
        const response = await fetch(endpoint + '?' + new URLSearchParams(query), {
            method: body ? 'POST' : 'GET', cache: 'no-store', signal,
            headers: body ? { 'Content-Type': 'application/json', 'X-CSRF-Token': root.VZ2.csrf } : {},
            body: body ? JSON.stringify(body) : undefined
        });
        const result = await response.json().catch(() => null);
        signal?.throwIfAborted();
        root.Vz2PlaySource?.checkSession(response.ok ? result : null, response.status);
        if (!response.ok || !result?.ok) {
            const error = new Error(result?.error || 'Playlisty se nepodařilo načíst.');
            error.status = response.status;
            throw error;
        }
        return result;
    }
    const refused = new Set();
    root.Vz2PlaylistStore = {
        list: signal => request({}, null, signal),
        get: (id, signal) => request({ id }, null, signal),
        sources: signal => request({ view: 'sources' }, null, signal),
        resolve: async (item, signal) => {
            if (typeof item !== 'object') item = { recording_id: item };
            const type = item.item_kind === 'play' ? 'play' : 'recording';
            const id = type === 'play' ? item.play_id : item.recording_id;
            if (!id) return null;
            const key = JSON.stringify([type,id,item.file?.id,item.file?.sha256,item.file?.byte_size]);
            try {
                const fresh = (await request({ view:'source', id, type }, null, signal)).recording;
                if (fresh?.available && fresh.file?.id === item.file?.id && fresh.file?.sha256 === item.file?.sha256 &&
                    fresh.start_ms === item.start_ms && fresh.end_ms === item.end_ms) refused.delete(key);
                else refused.add(key);
                return fresh;
            } catch (error) {
                signal?.throwIfAborted();
                if ([401,403,404].includes(error.status)) refused.add(key);
                if (error instanceof TypeError && item.available && item.file?.url && !refused.has(key) &&
                    await root.Vz2Downloads.local(item.file).catch(() => null)) {
                    signal?.throwIfAborted();
                    root.Vz2PlaySource?.checkSession();
                    if (!refused.has(key)) return {...item, localOnly:true};
                }
                if (error instanceof TypeError && !signal?.aborted) {
                    if (refused.has(key)) throw TypeError('Přístup k této nahrávce je nutné znovu ověřit.');
                    throw root.Vz2Downloads.connectionError();
                }
                throw error;
            }
        },
        save: (playlist, signal) => request({}, { ...playlist, action: playlist.id ? 'save' : 'create' }, signal),
        remove: (id, revision) => request({}, { action: 'delete', id, revision })
    };
})(window);
