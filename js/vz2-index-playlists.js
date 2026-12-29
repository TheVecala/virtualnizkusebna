(function (root) {
    'use strict';
    const $ = id => document.getElementById('pl-' + id);
    const store = root.Vz2PlaylistStore, dialog = $('add'), options = $('add-options'), status = $('add-message');
    let workspace, request, saving = false;
    document.addEventListener('vz2:workspace-changed', ({detail}) => {
        const active = detail.workspace === 'playlists';
        if (active && !workspace) {
            workspace = root.Vz2PlaylistWorkspace.mount(document.getElementById('playlists-workspace'), {
                embedded:true, openLooper:job => root.Vz2App.receivePlay(job),
                closeSidebar:() => root.Vz2Layout.closeCatalog()
            });
        }
        workspace?.setActive(active);
    });
    root.Vz2Share?.register(['playlist','playlist_item'],{
        resolve:root.Vz2PlaylistWorkspace.resolveShared,
        async apply(link,plan,job) {
            if (workspace?.editing()) throw Error('Nejdřív dokončete úpravu playlistu.');
            if (!await root.Vz2App.activateShared({workspace:'playlists'},job.live)) return false;
            return workspace?.applyShared(link,plan,job);
        }
    });
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dialog.addEventListener('close', () => { if (!dialog.open) request?.abort(); });
    $('add-close').onclick = () => { if (!saving) dialog.close(); };
    document.addEventListener('vz2:session-revoked', () => { request?.abort(); dialog.close(); });
    function choice(title, action) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = title;
        b.onclick = action;
        options.append(b);
    }
    async function add({item, rule, source}) {
        if (saving || dialog.open || !rule.allowed) return;
        if (workspace?.editing()) throw Error('Nejdřív dokonči úpravu playlistu.');
        request?.abort();
        const controller = request = new AbortController();
        const {signal} = controller;
        status.textContent = 'Načítám playlisty…';
        options.replaceChildren();
        dialog.showModal();
        try {
            const result = await store.list(signal);
            if (!result.can_edit) throw Error('Playlisty nemáte právo upravovat.');
            status.textContent = item.label || item.song_title || 'Vyber playlist.';
            for (const row of result.playlists) choice(row.title, () => save(row.id));
            choice('+ Nový playlist', () => {
                const title = prompt('Název nového playlistu');
                if (title?.trim()) void save(null, title.trim());
            });
        } catch (e) { if (!signal.aborted) status.textContent = e.message; }

        async function save(id, title) {
            if (saving || signal.aborted) return;
            saving = true;
            $('add-close').disabled = true;
            for (const b of options.children) b.disabled = true;
            try {
                const playlist = id ? (await store.get(id, signal)).playlist : { title, description:'', items:[] };
                if (playlist.items.length >= 500) throw Error('Playlist může mít nejvýše 500 položek.');
                const items = playlist.items.map(entry => ({id:entry.id}));
                items.push(item.kind === 'play' ? {play_id:item.play_id} : {recording_id:source.recording_id});
                const result = await store.save({ id:playlist.id, revision:playlist.revision, title:playlist.title,
                    description:playlist.description, items }, signal);
                workspace?.saved(result);
                dialog.close();
                root.Vz2Notices.show(document.getElementById('message'), 'Přidáno do playlistu „' + result.playlist.title + '“.',
                    'success', document.getElementById('panel-recordings'));
            } catch (e) {
                if (!signal.aborted) status.textContent = e.message;
            } finally {
                saving = false;
                $('add-close').disabled = false;
                for (const b of options.children) b.disabled = false;
            }
        }
    }
    root.Vz2IndexPlaylists = { add,
        async open(id, signal) {
            if (workspace?.editing()) throw Error('Nejdřív dokončete úpravu playlistu.');
            const plan = await store.get(id, signal);
            return workspace?.applyShared({}, plan, { signal, live: () => !signal.aborted });
        },
        checkRecording:(before, after) => workspace?.checkRecording(before, after) };
})(window);
