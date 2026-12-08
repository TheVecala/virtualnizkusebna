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
        if (!response.ok || !result?.ok) {
            const error = new Error(result?.error || 'Playlisty se nepodařilo načíst.');
            error.status = response.status;
            throw error;
        }
        return result;
    }
    root.Vz2PlaylistStore = {
        list: signal => request({}, null, signal),
        get: (id, signal) => request({ id }, null, signal),
        sources: signal => request({ view: 'sources' }, null, signal),
        resolve: async (item, signal) => {
            if (typeof item !== 'object') item = { recording_id: item };
            const type = item.item_kind === 'play' ? 'play' : 'recording';
            const id = type === 'play' ? item.play_id : item.recording_id;
            return id ? (await request({ view: 'source', id, type }, null, signal)).recording : null;
        },
        save: (playlist, signal) => request({}, { ...playlist, action: playlist.id ? 'save' : 'create' }, signal),
        remove: (id, revision) => request({}, { action: 'delete', id, revision })
    };
})(window);
