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

    function status(element, message = '') {
        element.textContent = message;
        element.hidden = !message;
    }

    // Keep this document alive until the same-origin editor confirms adoption.
    // No position, file URL or permission is transported in a public link.
    let editor, opening = 0;
    async function openLooper(job) {
        const attempt = ++opening;
        try { if (editor?.closed || editor && !editor.Vz2App) editor = null; }
        catch { editor = null; } // The tab may have navigated to a different origin.
        if (!editor) editor = window.open('index.php?v=2', '_blank');
        if (!editor) throw Error('Povolte otevření karty s Looperem a zkuste to znovu.');
        const tab = editor;
        tab.focus();
        status($('status'), 'Otevírám v Looperu…');
        const deadline = Date.now() + 30000;
        while (!tab.closed && !tab.Vz2App?.canReceivePlay() && Date.now() < deadline && job.valid()) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!job.valid()) { if (opening === attempt) status($('status')); return false; }
        if (tab.closed || !tab.Vz2App?.canReceivePlay()) throw Error('Karta s Looperem není připravena.');
        const receiver = tab.Vz2App;
        try {
            const ok = await receiver.receivePlay({ ...job,
                valid:() => job.valid() && !tab.closed && tab.Vz2App === receiver });
            if (opening === attempt) status($('status'), ok || !job.valid() ? '' : 'Předání do Looperu nebylo dokončeno.');
            return ok;
        } catch (error) {
            if (opening === attempt) status($('status'));
            throw error;
        }
    }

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
