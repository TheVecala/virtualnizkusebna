(function (root) {
    'use strict';
    const contexts = {
        recordings: { action: 'play', grouped: true, availableOnly: false },
        playlists: { action: 'add_to_playlist', grouped: true, availableOnly: true },
        segments: { action: 'open_original', grouped: true, availableOnly: false },
        matrix: { action: 'play', grouped: false, availableOnly: false }
    };
    const number = id => Number.isInteger(id) && id > 0;
    function preferences(value, defaults, songs) {
        const ids = new Set(songs?.map(song => song.id));
        return {
            view: value?.view === 'rehearsal' ? 'rehearsal' : 'song',
            songs: [...new Set((Array.isArray(value?.songs) ? value.songs : [])
                .filter(id => number(id) && (!songs || ids.has(id))))],
            availableOnly: typeof value?.availableOnly === 'boolean' ? value.availableOnly : defaults.availableOnly
        };
    }
    function normalize(value) {
        return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }
    function searchIndex(data) {
        return new Map(Object.values(data.items).map(item => {
            const names = Object.values(item.sources).flatMap(source => {
                const f = data.files[source?.file_id];
                return f ? [f.display_name, f.original_name] : [];
            });
            return [item.id, normalize([item.song_title, item.song_title_snapshot, item.rehearsal_title,
                item.rehearsal_title_snapshot, item.label, item.technical.file_name, ...names].filter(Boolean).join(' '))];
        }));
    }
    function groups(data, index, state, restriction) {
        const selected = new Set(state.songs);
        const terms = normalize(state.query).split(/\s+/).filter(Boolean);
        function matches(id, fullOnly = false) {
            const item = data.items[id];
            if (!item) return false;
            const full = item.kind === 'rehearsal_recording';
            if (fullOnly && !full) return false;
            if (full && !fullOnly && (state.view === 'song' || selected.size)) return false;
            return (!restriction || restriction(item))
                && (!state.availableOnly || item.available)
                && (!selected.size || selected.has(item.song_id))
                && terms.every(term => index.get(id).includes(term));
        }
        const result = data.groups[state.view].map(group => ({
            ...group, item_ids: group.item_ids.filter(id => matches(id))
        })).filter(group => group.item_ids.length);
        // Only the selected rehearsal shows whole recordings above the song groups.
        // Reuse the API's rehearsal ordering without changing the source groups.
        if (state.prependFull && state.view === 'song' && !selected.size) {
            const ids = data.groups.rehearsal.flatMap(group => group.item_ids.filter(id => matches(id, true)));
            if (ids.length) result.unshift({ id: 'full', fullRecordings: true, item_ids: ids });
        }
        return result;
    }
    function time(ms) {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const tail = String(seconds % 60).padStart(2, '0');
        return minutes < 60 ? minutes + ':' + tail
            : Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + tail;
    }
    function technical(item) {
        const t = item.technical;
        const range = t.source === 'original' && t.start_ms != null
            ? time(t.start_ms) + ' – ' + (t.end_ms == null ? '?' : time(t.end_ms)) : null;
        return [range, t.file_name, item.kind === 'rehearsal_recording' && t.duration_ms != null
            ? time(t.duration_ms) : null].filter(Boolean).join(' · ');
    }
    function action(data, item, name) {
        const rule = item.actions[name];
        if (!rule?.allowed) return null;
        const source = item.sources[rule.source] || null;
        return { id: item.id, name, item, rule, source, file: data.files[source?.file_id] || null };
    }
    function main(data, item, context, name) {
        const result = action(data, item, name || contexts[context].action);
        // An editor can open a whole recording or a surviving clip.
        return result || (!name && context === 'segments' ? action(data, item, 'play') : null);
    }
    const newestRehearsal = (a,b) => b.sort_order - a.sort_order || b.id - a.id;
    function linkedOrder(a,b) {
        return newestRehearsal(a.owner,b.owner) || a.recording.sort_order - b.recording.sort_order ||
            a.recording.id - b.recording.id || a.link.start_ms - b.link.start_ms || a.link.id - b.link.id;
    }
    const api = { newestRehearsal, linkedOrder, contexts, preferences, searchIndex, groups, normalize, time, technical, action, main };
    if (typeof module !== 'undefined') module.exports = api;
    root.Vz2PlaysModel = api;
})(typeof window === 'undefined' ? globalThis : window);
