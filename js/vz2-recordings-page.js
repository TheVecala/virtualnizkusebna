(function () {
    'use strict';
    const $ = id => document.getElementById('recordings-' + id);
    const player = document.querySelector('.recordings-player');
    const transport = $('play');
    const position = $('position');
    const dialog = $('playlist');
    const form = dialog.querySelector('form');
    const choice = $('playlist-choice');
    const save = $('playlist-save');
    const store = window.Vz2PlaylistStore;
    const downloads = window.Vz2Downloads;
    const model = window.Vz2PlaysModel;
    let pendingPlaylist = null, pickerRequest, saving = false;

    function status(element, message = '') {
        element.textContent = message;
        element.hidden = !message;
    }

    async function resolve(item, signal) {
        const url = 'php/ajax/vz2_plays.php?' + new URLSearchParams({ context:'recordings', id:item.id });
        let response;
        try { response = await fetch(url, { signal }); }
        catch (error) {
            if (!signal.aborted && error instanceof TypeError && await downloads.local(item.file).catch(() => null)) return item;
            throw error;
        }
        if (!response.ok) {
            if (response.status === 401) throw new Error('Přihlášení vypršelo. Obnov stránku a přihlas se.');
            throw new Error('Aktuální dostupnost nahrávky nelze ověřit.');
        }
        const data = await response.json();
        const playback = data.version === 1 && data.context === 'recordings' && data.item?.id === item.id
            ? model.action(data, data.item, 'play') : null;
        if (!playback?.file?.url) throw new Error('Audio už není dostupné. Obnov seznam nahrávek.');
        return queueItem(playback);
    }

    function queueItem({ id, item, source, file }) {
        return { id, available:true, file, start_ms:source.start_ms, end_ms:source.end_ms,
            title:[item.song_title, item.label, item.rehearsal_title].filter(Boolean).join(' · ') || file.display_name,
            technical:model.technical(item) };
    }

    const queue = new window.Vz2PlaylistQueue({
        host:$('audio'), resolve, source:downloads.source,
        endMessage:'Nahrávka dohrála.',
        onChange(state) {
            if (!state.item) return;
            player.hidden = false;
            $('title').textContent = state.item.title;
            $('source').textContent = state.item.technical;
            const active = state.wantsPlay || state.playing;
            transport.textContent = active ? 'Ⅱ' : '▶︎';
            transport.setAttribute('aria-label', active ? 'Pozastavit' : 'Přehrát');
            downloads.playSource(transport, state.source);
            position.disabled = state.phase !== 'ready';
            position.max = state.duration;
            position.value = state.position;
            $('time').textContent = model.time(state.position * 1000);
            $('duration').textContent = model.time(state.duration * 1000);
            status($('player-status'), state.phase === 'loading' ? 'Načítám audio…' : state.message);
        }
    });
    transport.onclick = () => queue.toggle();
    position.oninput = () => queue.seek(Number(position.value));

    async function pickPlaylist(payload) {
        pickerRequest?.abort();
        const request = new AbortController();
        pickerRequest = request;
        pendingPlaylist = payload;
        choice.replaceChildren();
        choice.disabled = save.disabled = true;
        status($('playlist-status'), 'Načítám playlisty…');
        dialog.showModal();
        try {
            const result = await store.list(request.signal);
            if (request.signal.aborted) return;
            const available = result.can_edit ? result.playlists.filter(p => p.item_count < 500) : [];
            for (const p of available) choice.add(new Option(p.title, p.id));
            choice.disabled = save.disabled = !available.length;
            status($('playlist-status'), available.length ? '' : 'Není k dispozici playlist, do kterého lze nahrávku přidat.');
        } catch (error) {
            if (!request.signal.aborted) status($('playlist-status'), error.message);
        }
    }

    form.onsubmit = async event => {
        event.preventDefault();
        if (!pendingPlaylist || !choice.value || saving) return;
        const { item } = pendingPlaylist;
        saving = choice.disabled = save.disabled = true;
        try {
            const { playlist } = await store.get(choice.value);
            const newItem = item.play_id ? { play_id:item.play_id } : { recording_id:item.sources.recording.recording_id };
            await store.save({ id:playlist.id, revision:playlist.revision, title:playlist.title, description:playlist.description,
                items:[...playlist.items.map(({ id }) => ({ id })), newItem] });
            dialog.close();
            status($('status'), 'Přidáno do playlistu „' + playlist.title + '“.');
        } catch (error) {
            status($('playlist-status'), error.message);
        } finally {
            saving = choice.disabled = save.disabled = false;
        }
    };
    $('playlist-close').onclick = () => { if (!saving) dialog.close(); };
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dialog.addEventListener('close', () => { pickerRequest?.abort(); pendingPlaylist = null; });

    const list = window.Vz2PlaysList.create($('list'), {
        inspectUnavailable:true,
        menuActions:[
            { name:'play' }, { name:'add_to_playlist' },
            { name:'open_original', label:'Otevřít v Úsecích' }, { name:'download' }, { name:'keep_offline' }
        ],
        async onAction(payload) {
            const { name, source, file } = payload;
            status($('status'));
            if (name === 'play') {
                queue.replace([queueItem(payload)]);
                void queue.select(0, true);
            } else if (name === 'open_original') {
                const params = new URLSearchParams({ recording_id:source.recording_id, segment_id:'recording', time_ms:source.start_ms });
                location.href = 'useky.php?' + params;
            } else if (name === 'download') {
                const link = document.createElement('a');
                link.href = file.url + '&download=1';
                link.download = file.original_name;
                link.click();
            } else if (name === 'keep_offline') {
                status($('status'), 'Ukládám audio do zařízení…');
                try {
                    await downloads.enqueue(file);
                    status($('status'), 'Audio je v zařízení.');
                } catch (error) { status($('status'), error.message); }
            } else if (name === 'add_to_playlist') {
                void pickPlaylist(payload);
            }
        }
    });
    addEventListener('pagehide', event => {
        queue.pause();
        if (!event.persisted) { queue.destroy(); list.destroy(); }
    });
})();
