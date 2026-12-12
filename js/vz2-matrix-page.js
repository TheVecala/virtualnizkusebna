(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const context = 'matrix';
    const model = window.Vz2PlaysModel;
    const downloads = window.Vz2Downloads;
    const preview = window.Vz2PlayPreview;
    const listHost = $('history-plays');
    const transport = $('history-play');
    const position = $('history-seek');
    const refused = new Set();
    let projection, projectionRequest, list, selectedCell, stopWatching = [];

    function loadProjection() {
        if (projection) return projection;
        const request = new AbortController();
        projectionRequest = request;
        projection = fetch('php/ajax/vz2_plays.php?context=matrix', { signal:request.signal }).then(async response => {
            if (!response.ok) throw Error('Seznam zahrání nelze načíst.');
            const data = await response.json();
            if (data.version !== 1 || data.context !== context) throw Error('Neplatný seznam zahrání.');
            return data;
        }).catch(error => {
            if (projectionRequest === request) {
                projection = null;
                projectionRequest = null;
            }
            throw error;
        });
        return projection;
    }

    function invalidatePlays() {
        projectionRequest?.abort();
        projectionRequest = projection = null;
    }

    function mixerHref(recording, time = 0) {
        return 'index.php?' + new URLSearchParams({ v:'2', collection_id:recording.collection_id,
            recording_id:recording.id, view:'mixer', time_ms:time });
    }

    function activePlay(item) {
        return item.song_id === selectedCell?.song.id && item.rehearsal_id === selectedCell?.rehearsal.id
            && item.range.completeness !== 'open' && selectedCell.plays.has(item.play_id);
    }

    const player = new window.Vz2PlaylistQueue({
        host:$('history-audio'), source:downloads.source,
        async resolve(item, signal) {
            const key = item.id + ':' + item.file.url + ':' + item.file.sha256;
            try {
                const resolved = await preview.resolve(item, signal, context, {
                    accept:activePlay, allowOffline:!refused.has(key)
                });
                if (!signal.aborted) {
                    refused.delete(key);
                    if (resolved.file.url !== item.file.url
                        || resolved.file.sha256 !== item.file.sha256 || resolved.file.byte_size !== item.file.byte_size) {
                        invalidatePlays();
                        void list?.reload();
                    }
                }
                return resolved;
            } catch (error) {
                if (!signal.aborted && error.refused) {
                    refused.add(key);
                    if (error.status !== 401 && error.status !== 403) {
                        invalidatePlays();
                        void list?.reload();
                    }
                }
                throw error;
            }
        },
        endMessage:'Zahrání dohrálo.',
        onChange(state) {
            $('history-player').hidden = !state.item;
            if (!state.item) return;
            $('history-now').textContent = state.item.title;
            const active = state.wantsPlay || state.playing;
            transport.textContent = active ? 'Ⅱ' : '▶︎';
            transport.setAttribute('aria-label', active ? 'Pozastavit' : 'Přehrát');
            downloads.playSource(transport, state.source);
            position.disabled = state.phase !== 'ready';
            position.max = state.duration;
            position.value = state.position;
            $('history-time').textContent = model.time(state.position * 1000);
            $('history-duration').textContent = model.time(state.duration * 1000);
            const status = $('history-player-status');
            status.textContent = state.phase === 'loading' ? 'Načítám audio…' : state.message;
            status.hidden = !status.textContent;
        }
    });
    transport.onclick = () => player.toggle();
    position.oninput = () => player.seek(Number(position.value));

    const multiSource = play => [play?.source, play?.clip].find(r => r?.kind === 'multitrack');
    const isPureMulti = play => multiSource(play) && ![play.source, play.clip].some(r => r?.kind === 'single');

    function action(payload) {
        const { item, file, source, name } = payload;
        const play = selectedCell?.plays.get(item.play_id);
        if (!play) return;
        if (name === 'play') {
            player.replace([preview.queueItem(payload)]);
            void player.select(0, true);
        } else if (name === 'open_original') {
            const params = new URLSearchParams({ recording_id:source.recording_id, segment_id:'t' + play.start_timestamp_id,
                time_ms:source.start_ms });
            location.href = 'useky.php?' + params;
        } else if (name === 'download') {
            const link = document.createElement('a');
            link.href = file.url + '&download=1';
            link.download = file.original_name;
            link.click();
        } else if (name === 'keep_offline') {
            void keepOffline(file);
        }
    }

    async function keepOffline(file) {
        const status = $('history-download-status');
        status.textContent = 'Ukládám audio do zařízení…';
        const cell = selectedCell;
        try {
            await downloads.enqueue(file);
            if (cell === selectedCell) status.textContent = 'Audio je v zařízení.';
        } catch (error) {
            if (cell === selectedCell) status.textContent = error.message;
        }
    }

    function makeList() {
        return window.Vz2PlaysList.create(listHost, {
            context, autoLoad:false, restrict:activePlay, inspectUnavailable:true, loadList:loadProjection, onAction:action,
            controls:{ view:false, songs:false, search:false, available:false },
            menuActions:[
                { name:'open_original', label:'Otevřít v Úsecích' },
                { name:'download' }, { name:'keep_offline' },
                { name:'detail', label:'Otevřít v Mixéru', visible:({ item }) => {
                    const recording = multiSource(selectedCell?.plays.get(item.play_id));
                    return recording?.files.some(file => file.url);
                }, onAction:({ item }) => {
                    const play = selectedCell.plays.get(item.play_id);
                    const recording = multiSource(play);
                    location.href = mixerHref(recording, recording === play.source ? play.start_ms : 0);
                } },
                { name:'detail', label:'Upravit vazbu', visible:({ item }) => selectedCell?.plays.get(item.play_id)?.can_edit,
                    onAction:({ item }) => selectedCell.onEdit(selectedCell.plays.get(item.play_id)) }
            ]
        });
    }

    function multitrackDetail(recording, play) {
        const panel = document.createElement('details');
        const summary = document.createElement('summary');
        const content = document.createElement('div');
        panel.className = 'matrix-multitrack-detail';
        summary.textContent = 'Podrobnosti vícestopé nahrávky';
        panel.append(summary, content);
        let request, loaded = false;
        const cancel = () => { request?.abort(); request = null; };
        stopWatching.push(cancel);
        panel.addEventListener('toggle', async () => {
            if (!panel.open) { cancel(); return; }
            if (loaded || request) return;
            const pending = new AbortController();
            request = pending;
            content.textContent = 'Načítám podrobnosti…';
            try {
                const response = await fetch('php/ajax/vz2_timestamps.php?' + new URLSearchParams({ recording_id:recording.id }),
                    { signal:pending.signal });
                const data = await response.json();
                if (pending.signal.aborted) return;
                if (!response.ok || !data.ok) throw Error(data.error);
                content.replaceChildren();
                if (data.summary) {
                    const description = document.createElement('p');
                    description.textContent = data.summary;
                    content.append(description);
                }
                if (recording === play.source && play.start_ms !== null && play.end_ms !== null) {
                    for (const note of data.entries.filter(entry => entry.kind === 'note'
                        && entry.time_ms >= play.start_ms && entry.time_ms < play.end_ms)) {
                        const text = document.createElement('p');
                        text.textContent = model.time(note.time_ms) + ' · ' + note.body;
                        content.append(text);
                    }
                }
                if (!content.childElementCount) content.textContent = 'K nahrávce nejsou další poznámky ani popis.';
                loaded = true;
            } catch (error) {
                if (!pending.signal.aborted) content.textContent = 'Podrobnosti nelze načíst. Zavři a znovu otevři tento detail.';
            } finally {
                if (request === pending) request = null;
            }
        });
        return panel;
    }

    function renderMulti(plays, items, onEdit) {
        stopWatching.splice(0).forEach(stop => stop());
        $('history-multitracks-heading').hidden = !plays.length;
        items.hidden = !plays.length;
        for (const play of plays) {
            const recording = multiSource(play);
            const title = recording.title || recording.files[0]?.display_name;
            const row = document.createElement('li');
            row.className = 'matrix-multitrack';
            const name = document.createElement('span');
            name.className = 'matrix-track-title';
            name.textContent = [title, play.start_ms == null ? null : model.time(play.start_ms)
                + (play.end_ms == null ? '' : ' – ' + model.time(play.end_ms)), play.start_body?.trim()].filter(Boolean).join(' · ');
            stopWatching.push(downloads.markLocal(name, recording.files));
            row.append(name);
            if (recording.files.some(file => file.url)) {
                const link = document.createElement('a');
                link.href = mixerHref(recording, recording === play.source ? play.start_ms : 0);
                link.setAttribute('aria-label', 'Otevřít v Mixéru: ' + title);
                const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                icon.setAttribute('aria-hidden', 'true');
                const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
                use.setAttribute('href', '#matrix-icon-mixer');
                icon.append(use);
                link.append(icon, document.createTextNode(' Mixér'));
                row.append(link);
            }
            if (play.can_edit) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = 'Upravit vazbu';
                button.onclick = () => onEdit(play);
                row.append(button);
            }
            row.append(multitrackDetail(recording, play));
            items.append(row);
        }
    }

    function renderCell({ song, rehearsal, plays, items, onEdit }) {
        if (selectedCell && (selectedCell.song.id !== song.id || selectedCell.rehearsal.id !== rehearsal.id)) closeCell();
        selectedCell = { song, rehearsal, plays:new Map(plays.map(p => [p.id, p])), onEdit };
        const mono = plays.some(p => !isPureMulti(p));
        listHost.hidden = !mono;
        $('history-cell-empty').hidden = !!plays.length;
        if (mono) {
            const first = !list;
            list ??= makeList();
            list.setRestriction(activePlay);
            if (first || !projection) void list.reload();
        } else {
            list?.destroy();
            list = null;
        }
        renderMulti(plays.filter(isPureMulti), items, onEdit);
    }

    function closeCell() {
        selectedCell = null;
        player.replace([]);
        list?.destroy();
        list = null;
        document.querySelector('#history-list .history-attempts').replaceChildren();
        stopWatching.splice(0).forEach(stop => stop());
        $('history-download-status').textContent = '';
    }

    window.VZ2_HISTORY_HOST = {
        clock:model.time, active:() => true, renderCell, closeCell, invalidatePlays,
        openMixer(recording, start) { location.href = mixerHref(recording, start); }
    };

    window.addEventListener('pagehide', event => {
        if (event.persisted) player.pause();
        else {
            closeCell();
            invalidatePlays();
            player.destroy();
        }
    });
})();
