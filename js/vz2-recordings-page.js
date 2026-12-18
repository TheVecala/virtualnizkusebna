(function () {
    'use strict';
    const $ = id => document.getElementById('recordings-' + id);
    const dialog = $('playlist');
    const form = dialog.querySelector('form');
    const choice = $('playlist-choice');
    const save = $('playlist-save');
    const store = window.Vz2PlaylistStore;
    const downloads = window.Vz2Downloads;
    let pendingPlaylist = null, pickerRequest, saving = false;

    function status(element, message = '', level = 'error') {
        window.Vz2Notices.show(element, message, level);
    }

    const openLooper = window.Vz2LocalPlayer.editorBridge(text => status($('status'), text, 'info'));
    const player = window.Vz2LocalPlayer.create({
        header:$('header'), onOpenLooper:openLooper, onError:text => status($('status'), text)
    });

    async function pickPlaylist(payload) {
        pickerRequest?.abort();
        const request = new AbortController();
        pickerRequest = request;
        pendingPlaylist = payload;
        choice.replaceChildren();
        choice.disabled = save.disabled = true;
        status($('playlist-status'), 'Načítám playlisty…', 'info');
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
            status($('status'), 'Přidáno do playlistu „' + playlist.title + '“.', 'success');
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
        localPlayer:player, inspectUnavailable:true,
        menuActions:[
            { name:'add_to_playlist' },
            { name:'open_original', label:'Otevřít v Úsecích' }, { name:'download' }, { name:'keep_offline' }
        ],
        async onAction(payload) {
            const { name, source, file } = payload;
            status($('status'));
            if (name === 'open_original') {
                const params = new URLSearchParams({ recording_id:source.recording_id, segment_id:'recording', time_ms:source.start_ms });
                location.href = 'useky.php?' + params;
            } else if (name === 'download') {
                const link = document.createElement('a');
                link.href = file.url + '&download=1';
                link.download = file.original_name;
                link.click();
            } else if (name === 'keep_offline') {
                status($('status'), 'Ukládám audio do zařízení…', 'info');
                try {
                    await downloads.enqueue(file);
                    status($('status'), 'Audio je v zařízení.', 'success');
                } catch (error) { status($('status'), error.message); }
            } else if (name === 'add_to_playlist') {
                void pickPlaylist(payload);
            }
        }
    });
    const share = window.Vz2Share;
    share?.register(['recording','play','time'],{
        resolve(link, signal) {
            return share.resolvePlay(link,'recordings',signal,(fields,at) => ({
                ...fields,target:'time',view:'audio',time_ms:at
            }),list.sharePayload(link.play_id ? 'play:'+link.play_id : 'recording:'+link.recording_id,link.source));
        },
        async apply(link,payload,job) {
            await list.reload();
            if (!job.live()) return false;
            const at = link.time_ms ?? payload.source.start_ms ?? 0;
            const bounds = window.Vz2PlaySource.bounds(window.Vz2PlaySource.snapshot(payload));
            if (at < bounds.start || bounds.end !== null && at > bounds.end) throw share.unavailable();
            player.openAt(payload,at);
            const row = list.reveal(payload.id,true);
            if (!row) throw share.unavailable();
            row.querySelector('button')?.focus();
            if (payload.alternative) status($('status'),'Otevřen alternativní zdroj se stejnou časovou osou.', 'success');
            return true;
        }
    });
    document.addEventListener('vz2:session-revoked', () => {
        window.Vz2Playback.revoke();
        downloads.revoke();
        pickerRequest?.abort();
        dialog.close();
        list.destroy();
        status($('status'), 'Přihlášení vypršelo nebo se změnil účet. Obnovte stránku.');
    });
    addEventListener('pagehide', event => { if (!event.persisted) list.destroy(); });
})();
