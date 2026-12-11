(function (root) {
    'use strict';
    function fixture(context = 'recordings', large = false) {
        const songs = [
            { id: 8, title: 'Sestup', sort_order: 0, lifecycle: 'active' },
            { id: 3, title: 'Kolotoč', sort_order: 1, lifecycle: 'active' },
            { id: 4, title: 'Labyrint', sort_order: 2, lifecycle: 'active' }
        ];
        const rehearsals = [
            { id: 128, title: 'S128', sort_order: 1, lifecycle: 'active' },
            { id: 127, title: 'S127', sort_order: 0, lifecycle: 'active' }
        ];
        const files = {};
        const items = {};
        function file(id, name, duration_ms, state = 'available') {
            const sha256 = id.toString(16).padStart(64, '0');
            files[id] = { id, title: name, display_name: name, original_name: name, format: 'mp3', mime_type: 'audio/mpeg',
                byte_size: 4, sha256, duration_ms, sort_order: 0, state, deleted_at: state === 'deleted' ? '2026-01-01 10:00:00' : null,
                url: state === 'available' ? '/fixture-audio/' + id + '?hash=' + sha256 : null };
            return files[id];
        }
        const first = file(50, 'S128.mp3', 5076000);
        const second = file(51, 'S127.mp3', 4236000);
        const clip = file(60, 'S128_sestup.mp3', 322000);
        const missing = file(49, 'S127_ztraceny.mp3', 320000, 'deleted');
        const solo = file(61, 'demo_' + 'dlouhý_název_'.repeat(10) + '.mp3', 265000);
        function source(file, recording_id, start_ms = 0, end_ms = null) {
            return { recording_id, file_id: file.id, state: file.state, start_ms, end_ms, duration_ms: file.duration_ms, available: Boolean(file.url) };
        }
        function add(id, kind, song_id, rehearsal_id, label, label_origin, sources) {
            sources = { original: null, clip: null, recording: null, ...sources };
            const original = sources.original?.available ? 'original' : null;
            const clip = sources.clip?.available ? 'clip' : null;
            const recording = sources.recording?.available ? 'recording' : null;
            const play = clip || original || recording;
            const playlist = clip || (original && sources.original.end_ms != null ? original : null) || recording;
            const preferred = context === 'segments' ? original || clip || recording : context === 'playlists' ? playlist : play;
            const technical = preferred || play || (sources.original ? 'original' : sources.clip ? 'clip' : 'recording');
            const t = sources[technical];
            const action = source => ({ possible: source != null, permitted: true, allowed: source != null, source });
            const start_ms = sources.original?.start_ms ?? null;
            const end_ms = sources.original?.end_ms ?? null;
            const song_title = songs.find(x => x.id === song_id)?.title ?? null;
            const rehearsal_title = rehearsals.find(x => x.id === rehearsal_id)?.title ?? null;
            const key = (kind === 'play' ? 'play:' : 'recording:') + id;
            items[key] = { id: key, kind, play_id: kind === 'play' ? id : null,
                song_id, song_title, song_title_snapshot: kind === 'play' ? song_title : null,
                rehearsal_id, rehearsal_title, rehearsal_title_snapshot: kind === 'play' ? rehearsal_title : null,
                label, label_origin, range: { start_ms, end_ms, completeness: start_ms == null ? 'none' : end_ms == null ? 'open' : 'complete' },
                sources, technical: { source: technical, file_name: files[t.file_id].display_name, start_ms: t.start_ms, end_ms: t.end_ms, duration_ms: t.duration_ms },
                sort: { recording_order: start_ms != null || kind !== 'play' ? 0 : null, recording_id: start_ms != null || kind !== 'play' ? t.recording_id : null, id },
                has_detail: true, preferred_source: preferred, available: Boolean(play), unavailable_reasons: play ? [] : ['deleted'],
                actions: { play: action(preferred || play), open_original: action(original), add_to_playlist: action(playlist),
                    download: { ...action(preferred || play), scope: play ? (preferred || play) === 'clip' ? 'clip_file' : 'recording_file' : null },
                    keep_offline: action(preferred || play), detail: { ...action(null), possible: true, allowed: true } } };
        }
        add(15, 'rehearsal_recording', null, 128, null, null, { recording: source(first, 15) });
        add(16, 'rehearsal_recording', null, 127, null, null, { recording: source(second, 16) });
        add(42, 'play', 8, 128, 'Nový závěr', 'manual', { original: source(first, 15, 312000, 634000), clip: source(clip, 25) });
        add(43, 'play', 3, 128, 'Pokus 1', 'attempt', { original: source(first, 15, 765000) });
        add(44, 'play', null, 128, 'Úsek 4', 'section', { original: source(first, 15, 1335000) });
        add(45, 'play', 8, 127, 'Pokus 2', 'attempt', { original: source(second, 16, 765000, 1040000) });
        add(46, 'play', 3, 127, null, null, { clip: source(missing, 22) });
        add(26, 'recording', 8, null, 'Demáč', 'recording_title', { recording: source(solo, 26) });
        if (large) for (let n = 0; n < 2500; n++) {
            add(100 + n, 'play', [8, 3, 4][n % 3], 128, 'Pokus ' + (n + 10), 'attempt',
                { original: source(first, 15, 1400000 + n * 1000, 1401000 + n * 1000) });
        }
        const songItems = Object.values(items).filter(item => item.kind !== 'rehearsal_recording');
        const group = (name, entry, item_ids) => ({ id: name + ':' + (entry.id ?? 'none'), collection_id: entry.id, title: entry.title, item_ids });
        return { ok: true, version: 1, context, songs, rehearsals, items, files, groups: {
            song: [...songs, { id: null, title: 'Bez přiřazené skladby' }].map(entry => group('song', entry,
                songItems.filter(i => i.song_id === entry.id).sort((a,b) => (b.rehearsal_id || 0) - (a.rehearsal_id || 0)).map(i => i.id))).filter(g => g.item_ids.length),
            rehearsal: [...rehearsals, { id: null, title: 'Bez přiřazené zkoušky' }].map(entry => group('rehearsal', entry,
                Object.values(items).filter(i => i.rehearsal_id === entry.id).map(i => i.id))).filter(g => g.item_ids.length)
        }};
    }
    function detail(data, id) {
        const item = data.items[id];
        const recordings = Object.fromEntries(Object.entries(item.sources).map(([key, source]) => [key, source && {
            id: source.recording_id, title: data.files[source.file_id].display_name,
            summary: key === 'original' ? 'Dechová pauza před závěrem.' : null
        }]));
        const notes = item.range.completeness === 'complete' ? [{ id: 5, time_ms: item.range.start_ms + 1000,
            body: 'Přechod', note_text: 'Návrat k původnímu tempu.' }] : [];
        return { ok: true, version: 1, context: data.context, item, files: data.files, detail: { recordings, notes } };
    }
    root.Vz2PlaysFixture = { fixture, detail };
})(window);
