(function (root) {
    'use strict';
    function mount(host, { embedded = false, openLooper, closeSidebar = () => {} }) {
        // The picker can move between the workspace, the sidebar and a modal.
        const controls = new Map(Array.from(host.querySelectorAll('[id^="pl-"]'), el => [el.id.slice(3), el]));
        const $ = id => controls.get(id), store = window.Vz2PlaylistStore;
        const share = root.Vz2Share;
        const sharePage = embedded ? {page:'index.php',workspace:'playlists'} : {page:'playlisty.php'};
        let active = !embedded, revoked = false, transfer;
        const queueWatches = [], draftWatches = [];
        const releaseWatches = watches => watches.splice(0).forEach(stop => stop());
        const clock = seconds => { const n = Math.max(0, Math.floor(seconds || 0)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
        const countLabel = n => `${n} ${n === 1 ? 'nahrávka' : n >= 2 && n <= 4 ? 'nahrávky' : 'nahrávek'}`;
        const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
        const button = (text, fn, label) => { const b = node('button', text); b.type = 'button'; b.onclick = fn; if (label) b.setAttribute('aria-label', label); return b; };
        let selected = null, canEdit = false, draft = null, sourceList = null, saving = false, dirty = false;
        let previewOrigin;
        let loadSerial = 0, editorSerial = 0, pickerSerial = 0, queueVersion = '', queueRows = [];
        const player = new window.Vz2PlaylistQueue({ host: $('audio-host'), resolve: store.resolve, revalidate:true,
            source: (...args) => window.Vz2Downloads.source(...args), onChange: renderPlayer });
        const playPreview = window.Vz2PlayPreview;
        const preview = new window.Vz2PlaylistQueue({
            host: $('preview-audio'), revalidate:true,
            resolve: (item, signal) => playPreview.resolve(item, signal, 'playlists'),
            source: window.Vz2Downloads.source,
            onChange: renderPreview,
            endMessage: 'Náhled dohrál.'
        });
        function renderPreview(state) {
            $('preview').hidden = !state.item;
            if (!state.item) return;
            const active = state.playing || state.wantsPlay;
            $('preview-title').textContent = state.item.title;
            $('preview-play').textContent = active ? 'Ⅱ' : '▶︎';
            $('preview-play').setAttribute('aria-label', active ? 'Pozastavit náhled' : 'Přehrát náhled');
            window.Vz2Downloads.playSource($('preview-play'), state.source);
            $('preview-seek').disabled = saving || state.phase !== 'ready';
            $('preview-seek').max = state.duration;
            $('preview-seek').value = state.position;
            $('preview-time').textContent = clock(state.position);
            $('preview-duration').textContent = clock(state.duration);
            const status = state.phase === 'loading' ? 'Načítám náhled…' : state.message;
            root.Vz2Notices.show($('preview-status'), status, state.phase === 'error' ? 'error' : 'info');
        }
        function stopPreview(restoreFocus = false) {
            preview.destroy();
            $('preview').hidden = true;
            if (restoreFocus && previewOrigin?.isConnected) previewOrigin.focus();
            previewOrigin = null;
        }
        function usePlaylistAudio(action) {
            stopPreview();
            return action();
        }
        function message(value, level) {
            root.Vz2Notices.show($('status'), level ? value : '', level, $('player'));
        }
        const itemKey = item => item.item_kind === 'play'
            ? (item.play_id == null ? null : 'play:' + item.play_id)
            : (item.recording_id == null ? null : 'recording:' + item.recording_id);
        function syncAddedItems() {
            sourceList?.setAddedItems(draft.items.map(itemKey).filter(Boolean));
        }
        function sourceAction(payload) {
            if (!draft || saving || !$('editor').open) return;
            if (payload.name === 'play') {
                previewOrigin = document.activeElement;
                preview.replace([playPreview.queueItem(payload)]);
                void preview.select(0, true);
                $('preview-play').focus({ preventScroll:true });
                $('preview').scrollIntoView({ block:'nearest' });
                return;
            }
            const { item, source, file, rule } = payload;
            if (payload.name !== 'add_to_playlist' || !rule.allowed || !file?.url
                || draft.items.some(existing => itemKey(existing) === item.id)) return;
            if (draft.items.length >= 500) {
                $('editor-status').textContent = 'Playlist může mít nejvýše 500 položek.';
                return;
            }
            const before = $('sources').getBoundingClientRect().top;
            const title = item.kind === 'play'
                ? [...new Set([item.song_title, item.label].filter(Boolean))].join(' · ') || 'Nepřiřazená nahrávka'
                : item.label || file.display_name;
            draft.items.push({
                item_kind: item.kind === 'play' ? 'play' : 'recording',
                play_id: item.play_id, recording_id: source.recording_id,
                title,
                song_title: item.song_title, source: item.rehearsal_title || item.song_title,
                file_name: file.display_name, file, available: true,
                playback_kind: { clip:'clip', original:'segment', recording:'file' }[rule.source]
            });
            syncDraft();
            renderDraft();
            syncAddedItems();
            // On narrow layouts the draft is above the list and may grow.
            $('editor').scrollTop += $('sources').getBoundingClientRect().top - before;
            $('add-status').textContent = 'Přidáno: ' + title;
        }
        function sourceLabel(item) {
            let type = { segment: 'Úsek', clip: 'Výstřižek', file: 'Samostatný soubor' }[item.playback_kind] || 'Samostatný soubor';
            if (item.playback_kind === 'segment' && item.end_ms != null) type += ' ' + clock(item.start_ms / 1000) + '–' + clock(item.end_ms / 1000);
            const status = !item.available ? item.status === 'deleted' ? 'Smazáno' : 'Nedostupné' : '';
            return [item.file_name, type, item.source, status].filter(Boolean).join(' · ');
        }
        function rowCopy(item, watches) {
            const copy = node('div', undefined, 'pl-row-copy');
            const title = node('strong', undefined, 'pl-file-line');
            title.append(node('span', item.file_name || item.title, 'pl-file-name'));
            if (item.song_title) title.append(node('span', item.song_title, 'pl-kind-badge'));
            if (item.available) watches.push(window.Vz2Downloads.markLocal(title, [item.file]));
            copy.classList.toggle('is-unavailable', !item.available);
            copy.append(title, node('small', [item.title, {segment:'Úsek',clip:'Výstřižek',file:'Samostatný soubor'}[item.playback_kind], item.source, !item.available ? item.status === 'deleted' ? 'Smazáno' : 'Nedostupné' : ''].filter(Boolean).join(' · '))); return copy;
        }
        function renderSelected() {
            $('title').textContent = selected?.title || 'Co si dnes pustíme?';
            $('description').textContent = selected?.description || (selected ? 'Společný playlist kapely.' : 'Vyber společný playlist nebo sestav nový z nahrávek ve zkušebně.');
            $('description').hidden = !selected?.description;
            $('new').hidden = false;
            root.Vz2Controls.permit($('new'), canEdit);
            for (const choice of $('playlists').querySelectorAll('[data-playlist-id]'))
                choice.setAttribute('aria-current', String(choice.dataset.playlistId === String(selected?.id)));

        }
        function colorTransport(state) {
            const first = state.items.findIndex(item => item.available);
            const row = queueRows[state.index < 0 ? first : state.index];
            const fromRow = row?.dataset.audioSource;
            window.Vz2Downloads.playSource($('play'), state.source || fromRow);
        }
        const listen = $('listen');
        if (root.Vz2CarMode) {
            listen.innerHTML = root.Vz2Ratings.icon('car');
            listen.onclick = () => usePlaylistAudio(openListen);
        }
        function openListen() {
            root.Vz2CarMode.openPlaylist(player, selected, () => sharePlaylist(selected,player.item,true));
        }
        function renderPlayer(state) {
            listen.hidden = !state.items.length || !root.Vz2CarMode;
            root.Vz2CarMode?.refresh(player);
            const count = state.items.length;
            $('position').textContent = state.removed ? 'ODEBRÁNO · DOHRÁVÁ' : state.index >= 0 ? `${state.index + 1} Z ${count}` : 'PŘEHRÁVAČ';
            $('now-title').textContent = state.item?.title || 'Žádná vybraná nahrávka';
            $('now-title').classList.toggle('is-unavailable', !!state.item && !state.item.available);
            $('now-source').textContent = state.item ? sourceLabel(state.item) : 'Vyber playlist nahoře';
            root.Vz2Notices.show($('player-status'), state.message, state.phase === 'error' ? 'error' : 'info', $('player'), state.index);
            $('play').disabled = !count && !state.removed;
            const active = state.playing || state.wantsPlay;
            $('play').textContent = active ? 'Ⅱ' : '▶︎';
            $('play').setAttribute('aria-label', active ? 'Pozastavit' : 'Přehrát');
            $('prev').disabled = (state.removed ? state.nextIndex : state.index) <= 0;
            $('next').disabled = state.nextIndex >= count;
            $('seek').disabled = !['ready','ended'].includes(state.phase) || !state.duration;
            $('back').disabled = $('forward').disabled = $('seek').disabled;
            $('seek').max = state.duration;
            if (document.activeElement !== $('seek')) $('seek').value = state.position;
            $('time').textContent = clock(state.position); $('duration').textContent = clock(state.duration);
            const key = JSON.stringify(state.items.map(i => [i.id, i.file?.id, i.title, i.source, i.available, i.duration_ms, i.file?.sha256, i.status, i.file_name, i.playback_kind, i.song_title]));
            if (key !== queueVersion) {
                releaseWatches(queueWatches);
                queueVersion = key; queueRows = []; $('queue').replaceChildren();
                state.items.forEach((item, index) => {
                    const li = node('li'), b = button('', () => void usePlaylistAudio(() => player.select(index, true))); b.className = 'pl-queue-row'; b.dataset.itemId = item.id;
                    b.append(node('span', String(index + 1)), rowCopy(item, queueWatches), node('span', item.duration_ms === null ? '—' : clock(item.duration_ms / 1000)));
                    b.disabled = !item.available; li.append(b);
                    if (item.available) {
                        const open = button('', () => openEditor(item), 'Otevřít v editoru');
                        open.className = 'pl-open-editor action-looper';
                        open.title = 'Otevřít v editoru';
                        li.append(open);
                    }
                    if (share?.available) li.append(share.button(() => sharePlaylist(selected,item)));
                    $('queue').append(li); queueRows.push(b);
                    queueWatches.push(window.Vz2Downloads.watchFiles([item.file], b, source => {
                        b.dataset.audioSource = source;
                        colorTransport(player.state());
                    }));
                });
            }
            colorTransport(state);
            queueRows.forEach((b, i) => b.setAttribute('aria-current', String(i === state.index)));
            $('queue-empty').hidden = !!count;
            $('queue-empty').textContent = selected ? 'Playlist zatím nemá žádné nahrávky.' : 'Nejprve vyber playlist.';
        }
        function setRoute(id, replace = false) {
            if (embedded) return;
            const url = new URL(location.href); url.search = id ? new URLSearchParams({ playlist_id: id }).toString() : '';
            history[replace ? 'replaceState' : 'pushState']({}, '', url);
        }
        async function openPlaylist(id, route = true) {
            if (saving || draft || revoked) return;
            share?.cancel();
            ++editorSerial;
            const serial = ++loadSerial;
            message('Načítám playlist…', 'info');
            try {
                const result = await store.get(id);
                if (serial !== loadSerial || revoked) return;
                const same = selected?.id === result.playlist.id;
                selected = result.playlist; canEdit = result.can_edit;
                if (route) setRoute(selected.id);
                renderSelected();
                if (same) player.update(selected.items);
                else prepareSelection();
                message('');
                if ($('picker').open) $('picker').close();
                closeSidebar();
            } catch (error) { if (serial === loadSerial) message(error.message, 'error'); }
        }
        function renderList(result) {
            canEdit = result.can_edit; renderSelected(); $('playlists').replaceChildren();
            $('picker-status').textContent = result.playlists.length ? '' : 'Zatím tu nejsou žádné playlisty.';
            for (const p of result.playlists) {
                const row = node('div', undefined, 'pl-playlist-entry');
                const choose = button('', () => void openPlaylist(p.id)); choose.className = 'pl-playlist-choice';
                choose.dataset.playlistId = p.id;
                choose.setAttribute('aria-current', String(selected?.id === p.id));
                choose.append(node('strong', p.title), node('small', `${countLabel(p.item_count)} · ${p.author}`)); row.append(choose);
                const pencil = button('✎', canEdit ? () => void edit(false, p.id) : null, 'Upravit playlist: ' + p.title);
                row.append(root.Vz2Controls.permit(pencil, canEdit));
                if (share?.available) row.append(share.button(() => sharePlaylist(p)));
                else {
                    const legacyShare = button('', () => void sharePlaylist(p), 'Sdílet playlist: ' + p.title);
                    legacyShare.className = 'vz2-share-button';
                    legacyShare.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4m-6 8 6 4"/></svg>';
                    row.append(legacyShare);
                }
                $('playlists').append(row);
            }
        }
        async function refreshList() {
            const serial = ++pickerSerial;
            try { const result = await store.list(); if (serial === pickerSerial) renderList(result); }
            catch (error) { if (serial === pickerSerial) $('picker-status').textContent = error.message; }
        }
        async function showPicker() {
            if (usesPicker()) { $('picker').showModal(); $('menu-open').setAttribute('aria-expanded', 'true'); }
            else if (embedded && mobileMenu.matches && !sidePanel()) document.getElementById('sidebar-open').click();
            else sidebar.querySelector('button')?.focus();
            await refreshList();
        }
        function renderDraft(focusIndex, action) {
            releaseWatches(draftWatches);
            $('draft').replaceChildren(); $('draft-count').textContent = `(${draft.items.length})`;
            if (!draft.items.length) $('draft').append(node('li', 'Zatím prázdný playlist. Vyber nahrávky k přidání.', 'pl-muted'));
            draft.items.forEach((item, index) => {
                const row = node('li', undefined, 'pl-edit-row');
                const controls = node('div', undefined, 'pl-row-actions');
                const move = delta => { [draft.items[index],draft.items[index+delta]] = [draft.items[index+delta],draft.items[index]]; syncDraft(); renderDraft(index + delta, delta < 0 ? 0 : 1); };
                const up = button('↑', () => move(-1), 'Posunout výše: ' + item.title), down = button('↓', () => move(1), 'Posunout níže: ' + item.title);
                up.disabled = index === 0 || saving; down.disabled = index === draft.items.length - 1 || saving;
                const remove = button('×', () => { draft.items.splice(index,1); syncDraft(); renderDraft(Math.min(index,draft.items.length-1),2); syncAddedItems(); $('add-status').textContent = ''; }, 'Odebrat: ' + item.title); remove.disabled = saving;
                controls.append(up,down,remove); row.append(rowCopy(item, draftWatches),controls); $('draft').append(row);
            });
            if (focusIndex >= 0) {
                const buttons = $('draft').children[focusIndex]?.querySelectorAll('button');
                const target = buttons?.[action]?.disabled ? [...buttons].find(b => !b.disabled) : buttons?.[action]; target?.focus();
            }
        }
        async function edit(create = false, id = selected?.id) {
            if (!canEdit || saving || draft || revoked) return;
            ++loadSerial;
            const serial = ++editorSerial;
            let target;
            try { target = create ? null : (await store.get(id)).playlist; }
            catch (error) { $('picker-status').textContent = error.message; return; }
            if (serial !== editorSerial || !active) return;
            closeSidebar();
            if ($('picker').open) $('picker').close();
            draft = create ? { title:'', description:'', items:[] } : structuredClone(target);
            if (!draft) return;
            dirty = false;
            $('editor-title').textContent = create ? 'Nový playlist' : 'Změnit playlist';
            $('name').value = draft.title; $('desc').value = draft.description;
            baseline = draftState();
            resetComparison();
            $('delete').hidden = !draft.id;
            $('editor-status').textContent = '';
            $('add-status').textContent = '';
            renderDraft();
            $('editor').showModal();
            sourceList?.destroy();
            sourceList = window.Vz2PlaysList.create($('sources'), {
                context: 'playlists',
                menuActions: [{ name:'play', label:'Poslechnout' }],
                onAction: sourceAction
            });
            syncAddedItems();
            $('name').focus();
        }
        function releaseEditor() {
            ++editorSerial;
            releaseWatches(draftWatches);
            $('draft').replaceChildren();
            stopPreview();
            sourceList?.destroy();
            sourceList = null;
            draft = null;
            resetComparison();
            syncDraft();
        }
        let baseline, pending, uncertain = false;
        const draftState = () => JSON.stringify([$('name').value, $('desc').value, draft.items.map(i => i.id || itemKey(i))]);
        function warn(event) {
            if (dirty || saving || uncertain) { event.preventDefault(); event.returnValue = ''; }
        }
        function syncDraft() {
            dirty = !!draft && draftState() !== baseline;
            if (dirty || saving || uncertain) root.addEventListener('beforeunload', warn);
            else root.removeEventListener('beforeunload', warn);
        }
        async function closeEditor() {
            if (saving || !draft) return;
            if (dirty || uncertain) {
                const current = draft;
                const prompt = node('dialog',undefined,'draft-guard');
                prompt.innerHTML = '<form method="dialog"><p>V playlistu jsou neuložené změny.</p><div class="toolbar"><button value="save">Uložit a pokračovat</button><button value="discard">Zahodit změny</button><button value="stay" autofocus>Zůstat</button></div></form>';
                document.body.append(prompt);
                prompt.showModal();
                await new Promise(resolve => prompt.addEventListener('close',resolve,{once:true}));
                prompt.remove();
                if (draft !== current || saving) return;
                if (prompt.returnValue === 'save') return $('form').requestSubmit();
                if (prompt.returnValue !== 'discard') return;
            }
            releaseEditor(); $('editor').close();
        }
        function resetComparison() {
            pending = null;
            uncertain = false;
            $('conflict').hidden = $('rebase').hidden = true;
            $('current').textContent = '';
        }
        function saveError(error) {
            if (revoked || !draft) return;
            uncertain = error.status === 409 || !error.status || error.status >= 500 || error.status === 200;
            $('editor-status').textContent = error.message + (uncertain
                ? ' Změny zůstávají v editoru. Před dalším zápisem porovnejte stav na serveru.' : '');
            $('conflict').hidden = !uncertain;
        }
        $('compare').onclick = async () => {
            if (!draft || saving) return;
            const current = draft;
            pending = null;
            $('rebase').hidden = true;
            $('compare').disabled = true;
            try {
                const result = await (current.id ? store.get(current.id) : store.list());
                if (current !== draft || revoked) return;
                if (!result.can_edit) throw Error('Playlist už nelze upravit.');
                const latest = result.playlist;
                const text = latest ? [latest.title,latest.description,
                    ...latest.items.map((row,i) => (i+1) + '. ' + row.title)].join('\n') :
                    result.playlists.map(row => row.title).join('\n');
                $('current').textContent = 'Na serveru\n' + text;
                if (current.id && (!latest || latest.id !== current.id || current.items.some(row =>
                    row.id && !latest.items.some(item => item.id === row.id && itemKey(item) === itemKey(row))))) {
                    $('editor-status').textContent = 'Položky se změnily. Původní pořadí už nelze bezpečně uložit.';
                    return;
                }
                pending = latest || {};
                $('rebase').textContent = latest ? 'Použít aktuální revizi pro svůj návrh' : 'Ověřil/a jsem, že playlist nevznikl';
                $('rebase').hidden = false;
            } catch (error) {
                if (current === draft) $('editor-status').textContent = error.message;
            } finally { $('compare').disabled = false; }
        };
        $('rebase').onclick = () => {
            if (!draft || !pending || saving) return;
            if (draft.id) {
                draft.revision = pending.revision;
                baseline = JSON.stringify([pending.title,pending.description,pending.items.map(i => i.id)]);
            }
            resetComparison();
            syncDraft();
            $('editor-status').textContent = 'Zkontrolujte vlastní pořadí a údaje před uložením.';
        };
        function busy(value) {
            saving = value; syncDraft();
            for (const id of ['name','desc','save','delete']) $(id).disabled = value;
            if (value) ++loadSerial;
            else if ($('preview').hidden === false) renderPreview(preview.state());
            if (draft) renderDraft();
        }
        $('form').addEventListener('submit', async event => {
            event.preventDefault(); if (saving || !draft) return;
            if (uncertain) { $('compare').focus(); return; }
            busy(true); $('editor-status').textContent = 'Ukládám playlist…';
            try {
                const payload = { id:draft.id, revision:draft.revision, title:$('name').value, description:$('desc').value,
                    items:draft.items.map(item => item.id ? { id:item.id } : item.item_kind === 'play' ? { play_id:item.play_id } : { recording_id:item.recording_id }) };
                const result = await store.save(payload);
                if (revoked) return;
                const same = selected?.id === result.playlist.id;
                const showSaved = same || !draft.id || !selected;
                if (showSaved) selected = result.playlist;
                canEdit = result.can_edit;
                dirty = false;
                releaseEditor(); $('editor').close();
                renderSelected(); if (showSaved) setRoute(selected.id, same);
                if (same) player.update(selected.items);
                else if (showSaved) prepareSelection();
                void refreshList();
                message('Playlist je uložený a dostupný celé kapele.', 'success');
            } catch (error) {
                saveError(error);
            } finally { busy(false); }
        });
        $('delete').onclick = async () => {
            if (saving || uncertain || !draft?.id || !confirm('Odstranit tento společný playlist? Nahrávky zůstanou ve zkušebně.')) return;
            busy(true);
            try {
                const id = draft.id;
                await store.remove(id,draft.revision);
                if (revoked) return;
                dirty = false;
                releaseEditor(); $('editor').close();
                if (selected?.id === id) { selected = null; player.replace([]); setRoute(null); }
                renderSelected(); void refreshList();
                message('Playlist byl odstraněn.', 'success');
            } catch (error) { saveError(error); }
            finally { busy(false); }
        };
        $('editor').addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });
        host.querySelectorAll('[data-close^="pl-"]').forEach(b => b.onclick = () => b.dataset.close === 'pl-editor' ? closeEditor() : document.getElementById(b.dataset.close).close());
        $('name').oninput = $('desc').oninput = () => { syncDraft(); };
        $('new').onclick = () => void edit(true);
        $('preview-play').onclick = () => { if (!saving) preview.toggle(); };
        $('preview-close').onclick = () => stopPreview(true);
        $('preview-seek').oninput = () => preview.seek(Number($('preview-seek').value));
        $('play').onclick = () => usePlaylistAudio(() => player.toggle());
        $('prev').onclick = () => void usePlaylistAudio(() => player.previous());
        $('next').onclick = () => void usePlaylistAudio(() => player.next());
        $('back').onclick = () => player.seek(player.state().position-10); $('forward').onclick = () => player.seek(player.state().position+10);
        $('seek').oninput = () => player.seek(Number($('seek').value));
        function sourceKind(item) {
            return {segment:'original',clip:'clip',file:'recording'}[item.playback_kind];
        }
        async function sharePlaylist(playlist,item,inCar = false) {
            if (share?.available) {
                if (!playlist) return;
                const base = {...sharePage,playlist_id:playlist.id,listen:inCar ? '1' : undefined};
                const choices = [{label:'Celý playlist',target:{...base,target:'playlist'}}];
                const current = player.state();
                if (item) {
                    const target = {...base,target:'playlist_item',playlist_item_id:item.id};
                    choices.push({label:'Položka playlistu',target});
                    if (current.item?.id === item.id && !current.removed && current.phase === 'ready') {
                        choices.push({label:'Aktuální čas',target:{...target,
                            ...share.physical(item.recording_id,item.file,sourceKind(item),item.play_id),
                            item_time_ms:Math.round(current.position * 1000)}});
                    }
                }
                return share.present(choices);
            }
            const url = new URL('playlisty.php', location.href); url.searchParams.set('playlist_id',playlist.id);
            if (navigator.share) {
                try { await navigator.share({ title:playlist.title, url:url.href }); return; }
                catch (e) { if (e.name === 'AbortError') return; }
            }
            $('share-url').value = url.href; $('share-status').textContent = ''; $('share-dialog').showModal(); $('share-url').select();
        };
        $('copy').onclick = async () => {
            try { await navigator.clipboard.writeText($('share-url').value); $('share-status').textContent = 'Odkaz zkopírován.'; }
            catch { $('share-url').select(); $('share-status').textContent = 'Zkopíruj označený odkaz ručně.'; }
        };
        window.addEventListener('pagehide', event => {
            if (!event.persisted) {
                releaseEditor();
                player.destroy();
            }
        });
        if (!embedded) window.addEventListener('popstate', () => {
            if (share?.hasVersion() || saving || draft) return;
            const id = new URLSearchParams(location.search).get('playlist_id');
            if (id) void openPlaylist(id,false);
            else { ++loadSerial; selected = null; player.replace([]); renderSelected(); message('Vyber playlist.'); }
        });
        const mobileMenu = matchMedia(embedded ? '(max-width: 767px)' : '(max-width: 700px)');
        const desktop = matchMedia('(min-width: 1200px)');
        const sidebar = document.getElementById('pl-sidebar');
        const sidePanel = () => embedded && root.Vz2Layout?.usesSidePanel?.();
        const usesPicker = () => embedded ? !sidePanel() && !mobileMenu.matches && !desktop.matches : mobileMenu.matches;
        function placeMenu() {
            if (!usesPicker() && $('picker').open) $('picker').close();
            const slot = usesPicker() ? $('picker-slot') : sidebar;
            if ($('picker-content').parentElement !== slot) slot.append($('picker-content'));
            $('menu-open').setAttribute('aria-controls', usesPicker() ? 'pl-picker' :
                embedded && !sidePanel() && mobileMenu.matches ? 'catalog-dialog' : 'pl-sidebar');
        }
        $('menu-open').onclick = showPicker;
        $('picker').addEventListener('close', () => $('menu-open').setAttribute('aria-expanded', 'false'));
        mobileMenu.addEventListener('change', placeMenu);
        if (embedded) document.addEventListener('vz2:layout-changed', placeMenu);
        placeMenu();
        if (!embedded) new ResizeObserver(([entry]) =>
            document.documentElement.style.setProperty('--pl-topbar-height', entry.target.offsetHeight + 'px')
        ).observe(document.querySelector('.pl-topbar'));

        function prepareSelection() {
            stopPreview();
            player.replace(selected.items);
            if (selected.items.length) void player.select(0);
        }
        function saved(result) {
            if (revoked) return;
            if (selected?.id === result.playlist.id && result.playlist.revision > selected.revision) {
                ++loadSerial;
                selected = result.playlist;
                player.update(selected.items);
                renderSelected();
            }
            if (active) void refreshList();
        }
        function setActive(value) {
            if (revoked) return;
            active = value;
            if (!active) {
                ++loadSerial;
                ++editorSerial;
                transfer?.abort();
                player.pause();
                preview.pause();
                if ($('picker').open) $('picker').close();
                return;
            }
            if (!selected) message('Vyber playlist a pusť si nahrávky za sebou.');
            else void player.verify();
            void refreshList();
        }
        async function openEditor(item) {
            const current = player.item?.id === item.id && player.phase === 'ready';
            const audio = current ? player.audio : null;
            const version = queueVersion;
            transfer?.abort();
            const controller = transfer = new AbortController();
            const seq = root.Vz2Playback.sequence();
            const valid = () => active && !revoked && !controller.signal.aborted && version === queueVersion &&
                (!current || player.audio === audio && player.item?.id === item.id && player.phase === 'ready') && root.Vz2Playback.sequence() === seq;
            try {
                const id = itemKey(item);
                const source = { recording_id:item.recording_id, file_id:item.file.id, available:true, state:'available',
                    start_ms:item.start_ms, end_ms:item.end_ms, duration_ms:item.file.duration_ms };
                const key = {segment:'original',clip:'clip',file:'recording'}[item.playback_kind];
                // The receiver resolves this version again against both the plays API and its catalogue.
                const target = root.Vz2PlaySource.snapshot({id, name:'play', file:item.file, source,
                    item:{id, play_id:item.play_id, sources:{[key]:source}, range:{start_ms:item.start_ms,end_ms:item.end_ms}},
                    rule:{allowed:true,source:key}}, 'playlists');
                const ok = await openLooper({document, target, from:target, valid, signal:controller.signal,
                    position:() => audio ? Math.round(audio.currentTime * 1000) : item.start_ms ?? 0});
                if (ok && valid()) {
                    player.pause();
                    message('Nahrávka je otevřená v editoru.', 'success');
                }
            } catch (error) { if (valid()) message(error.message, 'error'); }
        };
        document.addEventListener('vz2:audio-denied', ({detail:file}) => {
            for (const queue of [player, preview]) {
                if (queue.item?.file && root.Vz2Downloads.key(file) === root.Vz2Downloads.key(queue.item.file))
                    queue.invalidate();
            }
        });
        document.addEventListener('vz2:session-revoked', () => {
            revoked = true;
            ++loadSerial; ++pickerSerial;
            transfer?.abort();
            releaseEditor();
            releaseWatches(queueWatches);
            player.destroy();
            for (const dialog of document.querySelectorAll('dialog[id^="pl-"][open]')) dialog.close();
            if (!embedded) {
                root.Vz2Playback.revoke();
                root.Vz2Downloads.revoke();
                const p = node('p', 'Přihlášení vypršelo. Obnovte stránku.');
                document.body.replaceChildren(p);
            }
        }, {once:true});
        root.addEventListener('online', () => { void player.verify(); void preview.verify(); });
        root.addEventListener('pageshow', event => { if (event.persisted) { void player.verify(); void preview.verify(); } });
        renderPlayer(player.state());
        if (!embedded) {
            setActive(true);
            const id = new URLSearchParams(location.search).get('playlist_id');
            if (id && !share?.hasVersion()) void openPlaylist(id,false);
        }
        function checkRecording(before, after) {
            for (const queue of [player, preview]) {
                const file = queue.item?.file;
                if (!file || !before.files.some(f => f.id === file.id)) continue;
                if (after?.lifecycle !== 'active' || !after.files.some(f => f.url && f.id === file.id &&
                    f.sha256 === file.sha256 && f.byte_size === file.byte_size)) queue.invalidate();
            }
        }
        async function applyShared(link, plan, job) {
            if (!active || revoked || !job.live()) return false;
            if (saving || draft) throw Error('Nejdřív dokončete úpravu playlistu.');
            ++loadSerial;
            ++editorSerial;
            stopPreview();
            selected = plan.playlist;
            canEdit = plan.can_edit;
            player.replace(selected.items);
            renderSelected();
            if (plan.index != null) {
                await player.select(plan.index,false,1,0,null,null,{signal:job.signal,at:(link.item_time_ms ?? 0)/1000});
                if (!job.live()) return false;
                const row = queueRows[plan.index];
                $('queue-panel').hidden = false;
                row?.focus();
                row?.scrollIntoView({block:'nearest'});
            } else if (selected.items.length) {
                await player.select(0);
            }
            if (link.listen && job.live() && selected.items.length) openListen();
            return job.live();
        }
        if (share?.available) $('menu-open').after(share.button(() => sharePlaylist(selected,player.state().item)));
        if (!embedded) share?.register(['playlist','playlist_item'],{resolve:root.Vz2PlaylistWorkspace.resolveShared,apply:applyShared});
        return { setActive, saved, checkRecording, applyShared, editing:() => !!draft || saving };
    }
    async function resolveShared(link, signal) {
        const share = root.Vz2Share, store = root.Vz2PlaylistStore;
        const result = await store.get(link.playlist_id,signal);
        if (link.target === 'playlist') return result;
        const index = result.playlist.items.findIndex(item => item.id === link.playlist_item_id);
        const item = result.playlist.items[index];
        const fallback = {page:link.page,target:'playlist',playlist_id:link.playlist_id,workspace:link.workspace,listen:link.listen};
        const missing = () => Object.assign(share.unavailable(),{fallback,warning:'Můžete otevřít celý playlist.'});
        if (!item?.available) throw missing();
        const fresh = await store.resolve(item,signal);
        if (!fresh?.available || fresh.file?.id !== item.file?.id || fresh.file?.sha256 !== item.file?.sha256 ||
            fresh.start_ms !== item.start_ms || fresh.end_ms !== item.end_ms) throw missing();
        if (link.item_time_ms !== undefined) {
            const source = {segment:'original',clip:'clip',file:'recording'}[fresh.playback_kind];
            if (!share.matches(link,fresh.recording_id,fresh.file,source,fresh.play_id) ||
                fresh.duration_ms != null && link.item_time_ms > fresh.duration_ms) {
                throw Object.assign(share.unavailable(),{fallback:{...fallback,target:'playlist_item',
                    playlist_item_id:item.id},warning:'Původní čas nelze přesně obnovit. Můžete otevřít stejnou položku od začátku.'});
            }
        }
        return {...result,index};
    }
    root.Vz2PlaylistWorkspace = {mount,resolveShared};
})(window);
