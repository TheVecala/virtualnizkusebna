(function () {
    'use strict';
    const $ = id => document.getElementById('best-' + id);
    const endpoint = 'php/ajax/vz2_best_takes.php';
    const sharedTitle = 'Dohodnuté pořadí';
    const catalogTitle = 'Původní pořadí';
    const status = $('status'), cancel = $('cancel'), save = $('save');
    const boards = $('boards'), candidates = $('candidates'), selected = $('selected'), search = $('search');
    const editor = $('edit-dialog'), editStatus = $('edit-status'), editorScroll = $('edit-scroll');
    const overviewRows = $('songs');
    const mobileViews = $('mobile-views');
    const mobile = window.matchMedia('(max-width: 680px)');
    const orderEdit = $('order-edit'), orderCancel = $('order-cancel'), orderSave = $('order-save'), orderList = $('order-list');
    const songId = new URLSearchParams(location.search).get('song_id');
    let data = null, draft = null, songOrder = null, saving = false, stale = false;
    let mobileSelection = 'shared';
    let activeMix = null, expanded = null, playerId = 0;

    function node(tag, className, value) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (value !== undefined) element.textContent = value;
        return element;
    }

    function message(text, error = false, target = status) {
        target.textContent = text;
        target.classList.toggle('is-error', error);
    }

    async function request(url, options) {
        const response = await fetch(url, { cache: 'no-store', ...options });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ok) {
            const error = new Error(result?.error || 'Seznam se nepodařilo načíst nebo uložit.');
            error.status = response.status;
            throw error;
        }
        return result;
    }

    function write(payload) {
        return request(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.VZ2.csrf },
            body: JSON.stringify(payload),
        });
    }

    function action(text, label, name, onClick) {
        const button = node('button', '', text);
        button.type = 'button';
        button.title = button.ariaLabel = label;
        button.dataset.action = name;
        button.addEventListener('click', onClick);
        return button;
    }

    function updateDraft(id, operation) {
        const ids = draft.ids, index = ids.indexOf(id);
        if (operation === 'add') ids.push(id);
        else if (operation === 'remove') ids.splice(index, 1);
        else {
            const next = index + (operation === 'up' ? -1 : 1);
            [ids[index], ids[next]] = [ids[next], ids[index]];
        }
        renderDraft();
        const list = operation === 'remove' ? candidates : selected;
        const row = list.querySelector(`[data-play-id="${id}"]`);
        const target = row?.querySelector(`[data-action="${operation}"]:not(:disabled)`)
            || row?.querySelector('.best-actions button:not(:disabled)') || (save.disabled ? search : save);
        target.focus();
    }

    function mountMix(audio) {
        const mixer = window.MultitrackApp, start = audio.start_ms / 1000;
        const end = audio.end_ms == null ? null : audio.end_ms / 1000;
        const { clock } = window.Vz2Audio;
        const root = node('div', 'vz2-inline-player is-minimal-player');
        const controls = node('div', 'vz2-audio-transport');
        const button = node('button', 'vz2-audio-play-pause');
        button.type = 'button';
        const elapsed = node('output', '', clock(0));
        const seek = node('input');
        seek.type = 'range';
        seek.min = '0'; seek.max = '1'; seek.step = '0.1'; seek.value = '0'; seek.disabled = true;
        seek.ariaLabel = 'Posun přehrávání';
        const total = node('output', '', clock(end === null ? 0 : end - start));
        const note = node('small', 'recording-audio-source');
        note.setAttribute('role', 'status');
        controls.append(button, elapsed, seek, total);
        root.append(controls, note);
        let frame = 0, loading = false;

        function setButton(playing, busy = false) {
            button.replaceChildren(window.Vz2Audio.icon(playing || busy ? 'pause' : 'play'));
            button.title = button.ariaLabel = busy ? 'Přerušit načítání' : playing ? 'Pozastavit' : 'Přehrát';
        }
        function fail() {
            player.destroy();
            const link = node('a', '', 'Otevřít v mixéru');
            link.href = audio.mixer_url;
            note.append('Mix nelze přehrát. ', link);
        }
        async function play() {
            loading = true;
            try { await mixer.play(); }
            catch { if (activeMix === player) fail(); return; }
            if (activeMix !== player) return;
            loading = false;
            if (!mixer.getState()?.playing) { fail(); return; }
            note.textContent = '';
            sync();
        }
        function sync() {
            cancelAnimationFrame(frame);
            const state = mixer.getState();
            if (!state || ['error', 'archived'].includes(state.phase)) { fail(); return; }
            if (state.phase !== 'ready') { frame = requestAnimationFrame(sync); return; }
            if (loading) { void play(); return; }
            const position = Math.max(0, state.position - start);
            const duration = state.duration - start;
            seek.disabled = false;
            seek.max = String(duration);
            if (document.activeElement !== seek) seek.value = String(position);
            elapsed.textContent = clock(position);
            total.textContent = clock(duration);
            if (button.ariaLabel !== (state.playing ? 'Pozastavit' : 'Přehrát')) setButton(state.playing);
            if (state.playing) frame = requestAnimationFrame(sync);
        }
        const player = { root, play: loadAndPlay, destroy() {
            if (activeMix !== player) return;
            activeMix = null;
            cancelAnimationFrame(frame);
            loading = false;
            mixer.destroy();
            seek.value = '0'; seek.disabled = true;
            elapsed.textContent = clock(0);
            note.textContent = '';
            setButton(false);
        } };
        function loadAndPlay() {
            activeMix?.destroy();
            activeMix = player;
            loading = true;
            setButton(false, true);
            note.textContent = 'Načítám stopy…';
            try { mixer.loadPreview(audio.mix, start, end); sync(); }
            catch { fail(); }
        }
        setButton(false);
        button.addEventListener('click', () => {
            if (activeMix !== player) loadAndPlay();
            else if (loading) closePreview();
            else if (mixer.getState()?.playing) { mixer.pause(); sync(); }
            else void play();
        });
        seek.addEventListener('input', () => {
            mixer.seek(start + Number(seek.value));
            elapsed.textContent = clock(Number(seek.value));
        });
        return player;
    }

    function closePreview() {
        if (!expanded) return;
        expanded.close();
        expanded = null;
    }
    window.addEventListener('pagehide', closePreview);

    function playback(audio) {
        const button = node('button', 'best-play-toggle');
        button.type = 'button';
        const panel = node('div', 'best-player-slot');
        panel.id = 'best-player-' + ++playerId;
        button.setAttribute('aria-controls', panel.id);
        function setOpen(open) {
            button.setAttribute('aria-expanded', String(open));
            button.title = button.ariaLabel = open ? 'Zastavit' : 'Přehrát';
            button.replaceChildren(window.Vz2Audio.icon(open ? 'stop' : 'play'));
            panel.hidden = !open;
        }
        setOpen(false);
        button.addEventListener('click', () => {
            const wasOpen = expanded?.button === button;
            closePreview();
            if (wasOpen) return;
            const player = audio.file ? window.Vz2Audio.mountFile(audio.file, {
                start: audio.start_ms / 1000, end: audio.end_ms == null ? undefined : audio.end_ms / 1000,
                knownDurationMs: audio.file.duration_ms, inlineControls: true, minimal: true,
            }) : mountMix(audio);
            expanded = { button, close() { player.destroy(); panel.replaceChildren(); setOpen(false); } };
            panel.append(player.root);
            setOpen(true);
            void player.play();
        });
        return { button, panel };
    }

    function attemptLabel(play) {
        return play.attempt_number == null ? '' : 'Pokus ' + play.attempt_number;
    }

    function takeDetails(play, showLabel = true) {
        const text = node('div', 'best-details');
        const caption = node('div', 'best-caption-line');
        caption.append(node('strong', 'best-rehearsal', play.rehearsal_title));
        const attempt = attemptLabel(play);
        if (attempt) caption.append(' ', node('span', 'best-attempt', attempt));
        if (showLabel && play.label) caption.append(' ', node('span', 'best-label', play.label));
        text.append(caption, ' ', node('span', 'best-file', play.file_name || 'Soubor není dostupný'));
        return text;
    }

    function row(play, position, group, editing = false) {
        const li = node(group === 'overview' ? 'div' : 'li', 'best-row');
        li.dataset.playId = play.id;
        if (position != null) li.append(node('span', 'best-position', (position + 1) + '.'));
        const preview = play.audio ? playback(play.audio) : null;
        li.append(preview?.button ?? node('span', 'best-audio-unavailable', 'Bez audia'), takeDetails(play));
        if (editing) {
            const controls = node('div', 'best-actions');
            const label = [play.label || play.file_name || play.rehearsal_title, attemptLabel(play)].filter(Boolean).join(' · ');
            if (position == null) {
                controls.append(action('Přidat', 'Přidat do výběru: ' + label, 'add', () => updateDraft(play.id, 'add')));
            } else {
                const up = action('↑', 'Posunout výš: ' + label, 'up', () => updateDraft(play.id, 'up'));
                const down = action('↓', 'Posunout níž: ' + label, 'down', () => updateDraft(play.id, 'down'));
                up.disabled = position === 0;
                down.disabled = position === draft.ids.length - 1;
                controls.append(up, down, action('×', 'Odebrat z výběru: ' + label, 'remove', () => updateDraft(play.id, 'remove')));
            }
            li.append(controls);
        }
        if (preview) li.append(preview.panel);
        return li;
    }

    function clear(list) {
        if (expanded && list.contains(expanded.button)) closePreview();
        list.replaceChildren();
    }

    function renderCandidates() {
        clear(candidates);
        const included = new Set(draft.ids);
        const query = search.value.trim().toLocaleLowerCase('cs');
        const others = data.plays.filter(play => !included.has(play.id));
        const visible = others.filter(play => [play.rehearsal_title, attemptLabel(play), play.label, play.file_name]
            .join(' ').toLocaleLowerCase('cs').includes(query));
        $('no-candidates').hidden = visible.length > 0;
        $('no-candidates').textContent = others.length ? 'Hledání neodpovídá žádné zahrání.' : 'Všechna zahrání už jsou ve výběru.';
        candidates.append(...visible.map(play => row(play, null, 'candidates', true)));
    }

    function syncRankingControls() {
        const original = draft.list.play_ids;
        const changed = draft.ids.length !== original.length || draft.ids.some((id, i) => id !== original[i]);
        cancel.disabled = saving;
        save.disabled = saving || stale || !changed;
        editorScroll.inert = saving;
    }

    function renderDraft() {
        clear(selected);
        const byId = new Map(data.plays.map(play => [play.id, play]));
        const ranked = draft.ids.map(id => byId.get(id)).filter(Boolean);
        $('no-selected').hidden = ranked.length > 0;
        selected.append(...ranked.map((play, position) => row(play, position, 'selected', true)));
        renderCandidates();
        syncRankingControls();
    }

    const boardFor = list => $('board-' + (list.owner_id ?? 0));

    function listTitle(list) {
        if (list.owner_id === null) return sharedTitle;
        return 'Výběr nejlepší nahrávky podle: ' + list.owner_name;
    }

    function beginEdit(list) {
        closePreview();
        draft = { list, ids: [...list.play_ids] };
        search.value = '';
        $('edit-title').textContent = listTitle(list);
        message('', false, editStatus);
        message('');
        renderDraft();
        editor.showModal();
        editorScroll.scrollTop = 0;
        cancel.focus();
    }

    function endEdit() {
        const list = draft.list;
        clear(selected);
        clear(candidates);
        draft = null;
        editor.close();
        boardFor(list)?.querySelector('[data-action="edit"]')?.focus();
    }

    function render() {
        clear(boards);
        const byId = new Map(data.plays.map(play => [play.id, play]));
        const lists = data.lists.filter(list => list.owner_id !== null);
        const sharedList = data.lists.find(list => list.owner_id === null);
        if (sharedList) lists.push(sharedList);
        for (const list of lists) {
            const title = listTitle(list), key = list.owner_id ?? 0;
            const panel = node('section', 'best-panel best-board');
            panel.id = 'best-board-' + key;
            const heading = node('h3', '', title);
            heading.id = 'best-board-title-' + key;
            panel.setAttribute('aria-labelledby', heading.id);
            const header = node('header', 'best-panel-header');
            header.append(heading);
            if (data.can_edit && data.plays.length && (list.owner_id === null || list.owner_id === data.viewer_id)) {
                const button = action('Upravit pořadí', 'Upravit pořadí · ' + title, 'edit', () => beginEdit(list));
                button.setAttribute('aria-haspopup', 'dialog');
                header.append(button);
            }
            panel.append(header);
            const ranked = list.play_ids.map(id => byId.get(id)).filter(Boolean);
            if (ranked.length) {
                const ordered = node('ol', 'best-list');
                ordered.append(...ranked.map((play, position) => row(play, position, 'boards')));
                panel.append(ordered);
            } else {
                panel.append(node('p', 'best-empty', 'Výběr zatím neobsahuje žádné zahrání.'));
            }
            boards.append(panel);
        }
    }

    function renderOverview() {
        clear(overviewRows);
        const byId = new Map(data.plays.map(play => [play.id, play]));
        const winners = new Map(data.winners.map(item => [item.song_id + ':' + (item.owner_id ?? 0), byId.get(item.play_id)]));
        const shared = { id: 0, name: sharedTitle };
        const selection = mobile.matches ? mobileSelection : 'all';
        const selectedOwner = data.owners.find(owner => String(owner.id) === selection);
        const primary = selectedOwner ?? shared;
        const columns = selection === 'all' ? [...data.owners, shared] : [primary];
        const compact = mobile.matches && columns.length === 1;
        const songIds = selection === 'catalog' ? data.catalog_song_ids : selectedOwner?.song_ids;
        const songsById = new Map(data.songs.map(song => [song.id, song]));
        const ordered = songIds ? songIds.map(id => songsById.get(id)) : data.songs;
        $('overview').style.setProperty('--winner-columns', columns.length);
        $('song-table').classList.toggle('has-single-winner', compact);
        const headings = compact ? ['Skladba'] : ['Skladba', ...columns.map(column => column.name)];
        $('winner-head').replaceChildren(...headings.map(label => {
            const heading = node('th', '', label);
            heading.scope = 'col';
            return heading;
        }));
        for (const [index, song] of ordered.entries()) {
            const tr = node('tr');
            const heading = node(compact ? 'td' : 'th', 'best-song-cell');
            if (!compact) heading.scope = 'row';
            const winner = winners.get(song.id + ':' + primary.id);
            const preview = winner?.audio ? playback(winner.audio) : null;
            const headingRow = node('div', 'best-song-heading');
            headingRow.append(node('span', 'best-song-number', (index + 1) + '.'));
            const title = node('div', 'best-song-caption');
            const link = node('a', 'best-song-link', song.title);
            link.href = '?song_id=' + song.id;
            title.append(link);
            if (winner?.label) title.append(' ', node('span', 'best-label', winner.label));
            if (compact) {
                if (winner) {
                    const details = takeDetails(winner, false);
                    details.dataset.playId = winner.id;
                    title.append(' ', details);
                    if (!winner.audio) title.append(' ', node('span', 'best-audio-unavailable', 'Bez audia'));
                } else {
                    title.append(' ', node('span', 'best-empty', 'Bez výběru'));
                }
            }
            if (preview) headingRow.append(preview.button);
            headingRow.append(title);
            heading.append(headingRow);
            if (preview && (compact || !mobile.matches)) heading.append(preview.panel);
            tr.append(heading);
            if (!compact) {
                tr.append(...columns.map(column => column === primary
                    ? winnerCell(winner, column.name, { primary: true, panel: mobile.matches ? preview?.panel : null })
                    : winnerCell(winners.get(song.id + ':' + column.id), column.name)));
            }
            overviewRows.append(tr);
        }
        $('song-table').hidden = ordered.length === 0;
        $('no-songs').hidden = ordered.length > 0;
    }

    function winnerCell(play, title, { primary = false, panel = null } = {}) {
        const cell = node('td');
        cell.append(node('span', 'best-winner-label', title));
        if (!play) cell.append(node('p', 'best-empty', 'Bez výběru'));
        else if (!primary) cell.append(row(play, null, 'overview'));
        else {
            const winner = node('div', 'best-row best-primary-winner');
            winner.dataset.playId = play.id;
            winner.append(takeDetails(play, false));
            if (panel) winner.append(panel);
            if (!play.audio) winner.append(node('span', 'best-audio-unavailable', 'Bez audia'));
            cell.append(winner);
        }
        return cell;
    }

    function moveSong(index, step) {
        const next = index + step;
        [songOrder[index], songOrder[next]] = [songOrder[next], songOrder[index]];
        renderSongOrder();
        const row = orderList.children[next];
        const sameDirection = row.querySelector(`[data-action="${step < 0 ? 'up' : 'down'}"]:not(:disabled)`);
        (sameDirection || row.querySelector('button:not(:disabled)'))?.focus();
    }

    function canEditSongOrder() {
        return data.can_order && data.songs.length >= 2;
    }

    function initMobileViews() {
        const playlists = [{ id: 'catalog', name: catalogTitle }, ...data.owners,
            { id: 'shared', name: sharedTitle }, { id: 'all', name: 'Všichni' }];
        for (const { id, name } of playlists) {
            const group = node('div', 'best-mobile-view');
            const value = String(id);
            const pick = action(name, name, 'show-playlist', () => {
                if (mobileSelection === value) return;
                mobileViews.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
                mobileSelection = value;
                pick.setAttribute('aria-pressed', 'true');
                renderOverview();
            });
            pick.setAttribute('aria-pressed', String(mobileSelection === value));
            group.append(pick);
            if (id === data.viewer_id && canEditSongOrder()) {
                group.append(action('Změnit', 'Změnit pořadí skladeb · ' + name, 'edit-song-order', beginSongOrder));
            }
            mobileViews.append(group);
        }
    }

    function revealMobileSelection() {
        if (mobile.matches) mobileViews.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function focusSongOrderEdit() {
        (mobile.matches ? mobileViews.querySelector('[data-action="edit-song-order"]') : orderEdit)?.focus();
    }

    function renderSongOrder() {
        const editing = songOrder !== null;
        $('order-panel').hidden = $('order-controls').hidden = !editing;
        $('winners-panel').hidden = editing;
        mobileViews.hidden = editing;
        orderEdit.hidden = editing || !canEditSongOrder();
        orderCancel.disabled = saving;
        orderList.inert = saving;
        orderList.replaceChildren();
        if (!editing) return;
        orderSave.disabled = saving || stale || songOrder.every((song, index) => song.id === data.songs[index].id);
        songOrder.forEach((song, index) => {
            const li = node('li', 'best-order-row');
            li.dataset.songId = song.id;
            const controls = node('div', 'best-actions');
            const up = action('↑', 'Posunout výš: ' + song.title, 'up', () => moveSong(index, -1));
            const down = action('↓', 'Posunout níž: ' + song.title, 'down', () => moveSong(index, 1));
            up.disabled = index === 0;
            down.disabled = index === songOrder.length - 1;
            controls.append(up, down);
            li.append(node('span', 'best-position', (index + 1) + '.'), node('strong', '', song.title), controls);
            orderList.append(li);
        });
    }

    async function load() {
        const path = songId === null ? '?view=overview' : '?song_id=' + encodeURIComponent(songId);
        try {
            data = await request(endpoint + path);
            if (songId === null) {
                const viewer = data.owners.find(owner => owner.id === data.viewer_id);
                if (viewer) $('order-title').textContent = 'Pořadí skladeb podle: ' + viewer.name;
                initMobileViews();
                $('overview').hidden = false;
                renderOverview();
                renderSongOrder();
                revealMobileSelection();
            } else {
                $('song-title').textContent = data.songs.find(song => song.id === data.song_id).title;
                $('detail').hidden = false;
                render();
            }
            message('');
        } catch (error) {
            message(error.message, true);
            if (songId !== null) {
                $('detail').hidden = false;
            }
        }
    }

    mobile.addEventListener('change', () => {
        if (data && songId === null && songOrder === null) {
            renderOverview();
            revealMobileSelection();
        }
    });
    overviewRows.addEventListener('click', event => {
        const target = event.target;
        if (event.defaultPrevented || !(target instanceof Element) || target.closest('a, button, .best-player-slot')) return;
        target.closest('tr')?.querySelector('.best-song-link')?.click();
    });
    function beginSongOrder() {
        songOrder = [...data.songs];
        clear(overviewRows);
        message('');
        renderSongOrder();
        orderCancel.focus();
    }

    orderEdit.addEventListener('click', beginSongOrder);
    orderCancel.addEventListener('click', () => {
        if (stale) { location.reload(); return; }
        songOrder = null;
        message('');
        renderOverview();
        renderSongOrder();
        focusSongOrderEdit();
    });
    orderSave.addEventListener('click', async () => {
        saving = true;
        renderSongOrder();
        try {
            const result = await write({ action: 'song_order', revision: data.song_order_revision, song_ids: songOrder.map(song => song.id) });
            data.song_order_revision = result.song_order_revision;
            data.songs = songOrder;
            data.owners.find(owner => owner.id === data.viewer_id).song_ids = songOrder.map(song => song.id);
            songOrder = null;
            message('Pořadí skladeb uloženo.');
            renderOverview();
        } catch (error) {
            stale = error.status === 409;
            message(stale ? error.message + ' Použijte Zrušit úpravy pro načtení aktuálního pořadí.' : error.message, true);
        } finally {
            saving = false;
            renderSongOrder();
            if (songOrder) orderCancel.focus();
            else focusSongOrderEdit();
        }
    });
    search.addEventListener('input', renderCandidates);
    function cancelEdit() {
        if (saving) return;
        if (stale) { location.reload(); return; }
        endEdit();
    }
    cancel.addEventListener('click', cancelEdit);
    editor.addEventListener('cancel', event => {
        event.preventDefault();
        cancelEdit();
    });
    save.addEventListener('click', async () => {
        const list = draft.list;
        saving = true;
        syncRankingControls();
        try {
            const result = await write({ song_id: data.song_id, owner_id: list.owner_id, revision: list.revision, play_ids: draft.ids });
            Object.assign(list, { revision: result.revision, play_ids: result.play_ids });
            render();
            endEdit();
            message('Pořadí uloženo.');
        } catch (error) {
            stale = error.status === 409;
            message(stale ? error.message + ' Použijte Zrušit úpravy pro načtení aktuálního pořadí.' : error.message, true, editStatus);
        } finally {
            saving = false;
            if (draft) {
                syncRankingControls();
                cancel.focus();
            }
        }
    });
    void load();
}());
