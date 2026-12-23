// One mounted cell owns one local transport. Only the last list response is shared between cells.
(function (root) {
    'use strict';
    const $ = id => document.getElementById(id);
    const model = root.Vz2PlaysModel, downloads = root.Vz2Downloads;
    function node(tag, text, cls) {
        const element = document.createElement(tag);
        if (text) element.textContent = text;
        if (cls) element.className = cls;
        return element;
    }
    const filename = r => r?.files.map(f => f.display_name || f.original_name || f.title).filter(Boolean).join(', ') || r?.title;
    const multi = p => [p.source,p.clip].filter(r => r?.kind === 'multitrack');
    const mono = p => [p.source,p.clip].some(r => r?.kind === 'single');
    const position = (p,r) => r === p.source ? p.start_ms ?? 0 : 0;
    function mount(host) {
        const dialog = $('history-list'), listHost = $('history-plays'), header = $('history-audio');
        const status = (text, level = 'error') => root.Vz2Notices.show($('history-download-status'), text, level);
        let cell, list, local, projection;
        const cleanups = [];

        function matches(item) {
            const play = cell?.byId.get(item?.play_id);
            return play && mono(play) && item.id === 'play:' + play.id &&
                item.song_id === cell.song.id && item.rehearsal_id === cell.rehearsal.id &&
                item.range.completeness !== 'open' && item.range.start_ms === play.start_ms && item.range.end_ms === play.end_ms &&
                (item.sources.original?.recording_id ?? null) === play.source_recording_id &&
                (item.sources.clip?.recording_id ?? null) === play.clip_recording_id;
        }
        function acceptDetail(previous, fresh) {
            const item = fresh.item, old = previous.items[item.id];
            const valid = matches(item);
            // Expanding a row may be the first time we learn that a playing file changed.
            for (const name of ['play','open_original']) {
                const before = model.action(previous, old, name);
                if (!before) continue;
                const after = model.action(fresh, item, name);
                const sources = root.Vz2PlaySource, source = sources.snapshot(before, 'matrix');
                if (!valid || !after || sources.key(source) !== sources.key(sources.snapshot(after, 'matrix'))) {
                    sources.invalidate(source);
                    invalidatePlays();
                    break;
                }
            }
            return valid;
        }
        function describeRow(copy, item) {
            const p = cell.byId.get(item.play_id);
            const linked = p.source_recording_id != null;
            const badge = node('span', !linked ? 'Samostatný soubor' : p.clip_recording_id ? 'Úsek + výstřižek' : 'Úsek bez výstřižku',
                'history-origin-badge');
            badge.dataset.origin = !linked ? 'standalone' : p.clip_recording_id ? 'linked-clip' : 'interval';
            const details = node('small', '', 'matrix-origin');
            details.append(badge);
            if (!linked) details.append(' · Bez časové vazby na zkoušku');
            if (linked) details.append(' ', filename(p.source) || p.source_title || 'Původní nahrávka není dostupná',
                ' · ', host.clock(p.start_ms), '–', host.clock(p.end_ms));
            if (p.clip_recording_id && !item.sources.clip?.available) details.append(' · ', filename(p.clip) || p.clip_title || 'Výstřižek není dostupný');
            copy.append(details);
        }
        async function keep({file}) {
            const owner = local;
            status('Ukládám audio do zařízení…', 'info');
            try {
                const blob = await downloads.enqueue(file);
                if (owner !== local) return;
                owner.useLocal(file,blob);
                status('Audio je v zařízení.', 'success');
            } catch (e) { if (owner === local) status(e.message); }
        }
        function openSegments({item,source}) {
            const play = cell.byId.get(item.play_id);
            const params = new URLSearchParams({recording_id:source.recording_id, segment_id:'t' + play.start_timestamp_id,
                time_ms:source.start_ms});
            location.href = 'useky.php?' + params;
        }
        function download({file}) {
            const link = node('a');
            link.href = file.url + '&download=1';
            link.download = file.original_name;
            link.click();
        }
        function createList() {
            const owner = local = root.Vz2LocalPlayer.create({
                context:'matrix', header, onError:status,
                async onOpenLooper(job) {
                    status('');
                    const ok = await host.openLooper(job);
                    if (owner === local && job.valid()) status(ok ? 'Nahrávka je otevřená v editoru.' : 'Předání bylo zrušeno.', 'success');
                    return ok;
                }
            });
            return root.Vz2PlaysList.create(listHost, {
                context:'matrix', localPlayer:owner, restrict:matches, acceptDetail,
                data:projection, sourceChoice:true, describeRow, onError:status,
                menuActions:[
                    { name:'open_original', label:'Otevřít v Úsecích', onAction:openSegments },
                    { name:'download', onAction:download }, { name:'keep_offline', onAction:keep,
                        label:p => p.rule.source === 'clip' ? 'Podržet výstřižek v zařízení' : 'Podržet v zařízení' },
                    ...(root.Vz2Share?.available ? [{name:'detail', key:'cellShare', label:'Sdílet zahrání',
                        onAction:({item})=>sharePlay(item.play_id)}] : []),
                    { name:'detail', key:'editLink', label:'Upravit vazbu', permitted:({item}) => cell.byId.get(item.play_id)?.can_edit,
                        onAction:({item}) => cell.onEdit(cell.byId.get(item.play_id)) }
                ],
                onData(data) {
                    projection = data;
                    const current = owner.snapshot();
                    if (current && !matches(data.items[current.id])) owner.close();
                    if (cell.plays.some(p => mono(p) && !matches(data.items['play:' + p.id]))) renderExtras(true);
                },
                onLoadError() { renderExtras(true); }
            });
        }
        function sharePlay(id) {
            const embedded = !document.body.classList.contains('matrix-page');
            root.Vz2Share.present([{label:'Zahrání v matici',target:{target:'cell',
                workspace:embedded?'history':undefined,song_id:cell.song.id,rehearsal_id:cell.rehearsal.id,play_id:id}}]);
        }
        async function revealPlay(id,live) {
            if (!cell) return;
            const owner = list;
            if (owner && !projection?.items['play:'+id]) await owner.ready();
            if (owner !== list || !cell?.byId.has(id)) return;
            if (!live()) return;
            const play = cell.byId.get(id);
            const row = mono(play) ? list?.reveal('play:'+id) : cell.items.querySelector('[data-play-id="'+id+'"]');
            if (!row) throw root.Vz2Share.unavailable();
            row.querySelector('button,a')?.focus();
            row.scrollIntoView({block:'nearest'});
        }
        function mixerLink(play, recording) {
            const time = position(play,recording);
            const link = node('a', ' Mixér', 'history-open-mixer');
            link.href = 'index.php?' + new URLSearchParams({v:'2',collection_id:recording.collection_id,
                recording_id:recording.id,view:'mixer',time_ms:time});
            if (root.Vz2Share?.available) root.Vz2Share.manifest(recording.files).then(manifest_sha256 => {
                link.href = root.Vz2Share.encode({page:'index.php',target:'mixer',view:'mixer',
                    recording_id:recording.id,manifest_sha256,time_ms:time},true);
            }).catch(() => {});
            link.setAttribute('aria-label','Otevřít v Mixéru: ' + (recording.title || filename(recording)));
            const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
            const use = document.createElementNS(svg.namespaceURI,'use');
            use.setAttribute('href','#matrix-icon-mixer');
            svg.setAttribute('aria-hidden','true');
            svg.append(use);
            link.prepend(svg);
            if (host.openMixer) link.onclick = async event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                const current = cell;
                try {
                    const ok = await host.openMixer(recording,time);
                    if (ok && cell === current) { closeCell(); dialog.close(); }
                } catch (e) { if (current === cell) status(e.message); }
            };
            return link;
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
            cleanups.push(cancel);
            panel.addEventListener('toggle', async () => {
                if (!panel.open) { cancel(); return; }
                if (loaded || request) return;
                const pending = new AbortController();
                request = pending;
                content.textContent = 'Načítám podrobnosti…';
                try {
                    const response = await fetch('php/ajax/vz2_timestamps.php?' + new URLSearchParams({ recording_id:recording.id }),
                        { signal:pending.signal });
                    if (pending.signal.aborted) return;
                    root.Vz2PlaySource.checkSession(null, response.status);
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

        // A linked clip and original may independently be multitracks, even with one channel.
        function renderExtras(loaded) {
            cleanups.splice(0).forEach(stop => stop());
            const {plays,items} = cell;
            items.replaceChildren();
            let sets = 0;
            for (const play of plays) {
                const tracks = multi(play);
                const missing = !mono(play) || loaded && !matches(projection?.items['play:' + play.id]);
                if (!tracks.length && !missing) continue;
                const row = node('li', '', 'matrix-multitrack');
                row.dataset.playId = play.id;
                for (const recording of tracks) {
                    sets++;
                    const source = recording === play.source;
                    const label = [recording.title,filename(recording),source ? 'Originál' : 'Výstřižek',
                        source && play.start_ms != null ? host.clock(play.start_ms) + '–' + host.clock(play.end_ms) : '',
                        play.start_body?.trim()].filter(Boolean);
                    const name = node('span',[...new Set(label)].join(' · '),'matrix-track-title');
                    cleanups.push(downloads.markLocal(name,recording.files));
                    row.append(name);
                    if (recording.files.some(f => f.url)) row.append(mixerLink(play,recording));
                    else row.append(node('small','Audio není dostupné.'));
                    row.append(multitrackDetail(recording,play));
                }
                if (missing && (mono(play) || !tracks.length)) {
                    row.append(node('span',[play.start_body,play.source_title,play.clip_title,'Nahrávka není dostupná. Obnovte Matici.']
                        .filter(Boolean).join(' · ')));
                }
                if (missing) {
                    const edit = node('button','Upravit vazbu');
                    edit.type = 'button';
                    if (play.can_edit) edit.onclick = () => cell.onEdit(play);
                    row.append(root.Vz2Controls.permit(edit, play.can_edit));
                }
                items.append(row);
            }
            $('history-multitracks-heading').hidden = !sets;
            items.hidden = !items.childElementCount;
        }
        function renderCell(next) {
            if (cell && (cell.song.id !== next.song.id || cell.rehearsal.id !== next.rehearsal.id)) closeCell();
            cell = {...next, byId:new Map(next.plays.map(p => [p.id,p]))};
            listHost.hidden = !next.plays.some(mono);
            $('history-cell-empty').hidden = !!next.plays.length;
            renderExtras(!!projection);
            if (listHost.hidden) {
                list?.destroy();
                local = list = null;
            } else if (!list) list = createList();
            else {
                const state = local.snapshot();
                if (state) {
                    const play = cell.byId.get(state.source.play_id);
                    if (!play || !mono(play) || play.start_ms !== state.source.range.start_ms ||
                        play.end_ms !== state.source.range.end_ms || play.source_recording_id !== (state.source.originalId ?? null) ||
                        play.clip_recording_id !== (state.source.clipId ?? null)) local.close();
                }
                list.setRestriction(matches);
                if (!projection) void list.reload();
            }
        }
        function closeCell() {
            list?.destroy();
            local = list = null;
            cleanups.splice(0).forEach(stop => stop());
            cell?.items.replaceChildren();
            cell = null;
            status('');
        }
        function invalidatePlays() { projection = null; }
        document.addEventListener('vz2:audio-denied', ({detail:file}) => {
            const previous = projection?.files[file.id];
            if (!previous || downloads.key(previous) !== downloads.key(file)) return;
            invalidatePlays();
            void list?.reload();
        });
        root.addEventListener('pagehide', event => {
            if (!event.persisted) { closeCell(); invalidatePlays(); }
        });
        document.addEventListener('vz2:session-revoked', () => { closeCell(); invalidatePlays(); });
        return {...host, renderCell, closeCell, invalidatePlays,revealPlay};
    }
    root.Vz2MatrixCell = {mount};
})(window);
