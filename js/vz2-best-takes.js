(function () {
    'use strict';
    const $ = id => document.getElementById('best-' + id);
    const endpoint = 'php/ajax/vz2_best_takes.php';
    const song = $('song'), status = $('status'), edit = $('edit'), cancel = $('cancel'), save = $('save');
    const ranking = $('ranking'), candidates = $('candidates'), search = $('search');
    let data = null, draft = null, saving = false, stale = false;
    let activeMix = null;
    const players = { ranking: [], candidates: [] };

    function node(tag, className, value) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (value !== undefined) element.textContent = value;
        return element;
    }

    function message(text, error = false) {
        status.textContent = text;
        status.classList.toggle('is-error', error);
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

    function action(text, label, name, onClick) {
        const button = node('button', '', text);
        button.type = 'button';
        button.title = button.ariaLabel = label;
        button.dataset.action = name;
        button.addEventListener('click', onClick);
        return button;
    }

    function updateDraft(id, operation) {
        const index = draft.indexOf(id);
        if (operation === 'add') draft.push(id);
        else if (operation === 'remove') draft.splice(index, 1);
        else {
            const next = index + (operation === 'up' ? -1 : 1);
            [draft[index], draft[next]] = [draft[next], draft[index]];
        }
        render();
        const row = document.querySelector(`[data-play-id="${id}"]`);
        const target = row?.querySelector(`[data-action="${operation}"]:not(:disabled)`)
            || row?.querySelector('.best-actions button:not(:disabled)') || save;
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
        const player = { root, get loading() { return loading; }, destroy() {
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
        setButton(false);
        button.addEventListener('click', () => {
            if (activeMix === player) {
                if (loading) player.destroy();
                else if (mixer.getState()?.playing) { mixer.pause(); sync(); }
                else void play();
                return;
            }
            activeMix?.destroy();
            activeMix = player;
            loading = true;
            setButton(false, true);
            note.textContent = 'Načítám stopy…';
            try { mixer.loadPreview(audio.mix, start, end); sync(); }
            catch { fail(); }
        });
        seek.addEventListener('input', () => {
            mixer.seek(start + Number(seek.value));
            elapsed.textContent = clock(Number(seek.value));
        });
        return player;
    }

    document.addEventListener('play', event => {
        if (event.target instanceof HTMLAudioElement && activeMix?.loading) activeMix.destroy();
    }, true);
    window.addEventListener('pagehide', () => activeMix?.destroy());

    function row(play, position, group) {
        const li = node('li', 'best-row');
        li.dataset.playId = play.id;
        if (position != null) li.append(node('span', 'best-position', (position + 1) + '.'));
        const text = node('div', 'best-details');
        text.append(node('strong', 'best-rehearsal', play.rehearsal_title),
            node('span', 'best-label', play.label || 'Bez popisku'),
            node('span', 'best-file', play.file_name || 'Soubor není dostupný'));
        const listen = node('div', 'best-listen');
        listen.setAttribute('role', 'group');
        listen.setAttribute('aria-label', 'Poslech zahrání');
        const audio = play.audio;
        if (audio?.file) {
            const player = window.Vz2Audio.mountFile(audio.file, {
                start: audio.start_ms / 1000, end: audio.end_ms == null ? undefined : audio.end_ms / 1000,
                knownDurationMs: audio.file.duration_ms, inlineControls: true, minimal: true,
            });
            listen.append(player.root);
            players[group].push(player);
        } else if (audio?.mix) {
            const player = mountMix(audio);
            listen.append(player.root);
            players[group].push(player);
        } else {
            listen.append(node('span', 'best-audio-unavailable', 'Audio není dostupné'));
        }
        li.append(text, listen);
        if (draft) {
            const controls = node('div', 'best-actions');
            const label = play.label || play.file_name || play.rehearsal_title;
            if (position == null) {
                controls.append(action('Přidat', 'Přidat do výběru: ' + label, 'add', () => updateDraft(play.id, 'add')));
            } else {
                const up = action('↑', 'Posunout výš: ' + label, 'up', () => updateDraft(play.id, 'up'));
                const down = action('↓', 'Posunout níž: ' + label, 'down', () => updateDraft(play.id, 'down'));
                up.disabled = position === 0;
                down.disabled = position === draft.length - 1;
                controls.append(up, down, action('×', 'Odebrat z výběru: ' + label, 'remove', () => updateDraft(play.id, 'remove')));
            }
            li.append(controls);
        }
        return li;
    }

    function clear(list, group) {
        players[group].forEach(player => player.destroy());
        players[group] = [];
        list.replaceChildren();
    }

    function renderCandidates() {
        clear(candidates, 'candidates');
        $('candidates-panel').hidden = !draft;
        if (!draft) return;
        const included = new Set(draft);
        const query = search.value.trim().toLocaleLowerCase('cs');
        const others = data.plays.filter(play => !included.has(play.id));
        const visible = others.filter(play => [play.rehearsal_title, play.label, play.file_name].join(' ').toLocaleLowerCase('cs').includes(query));
        $('no-candidates').hidden = visible.length > 0;
        $('no-candidates').textContent = others.length ? 'Hledání neodpovídá žádné zahrání.' : 'Všechna zahrání už jsou ve výběru.';
        candidates.append(...visible.map(play => row(play, null, 'candidates')));
    }

    function syncControls() {
        const editing = draft !== null;
        const changed = editing && (draft.length !== data.play_ids.length || draft.some((id, i) => id !== data.play_ids[i]));
        song.disabled = editing || !data?.songs.length;
        edit.hidden = editing || !data?.can_edit || !data?.plays.length;
        cancel.hidden = save.hidden = !editing;
        cancel.disabled = saving;
        save.disabled = saving || stale || !changed;
        ranking.inert = candidates.inert = saving;
        search.disabled = saving;
    }

    function render() {
        clear(ranking, 'ranking');
        const byId = new Map((data?.plays ?? []).map(play => [play.id, play]));
        const ranked = (draft ?? data?.play_ids ?? []).map(id => byId.get(id)).filter(Boolean);
        $('empty').hidden = !data || ranked.length > 0;
        ranking.append(...ranked.map((play, position) => row(play, position, 'ranking')));
        renderCandidates();
        syncControls();
    }

    async function load(songId = '') {
        draft = data = null;
        stale = false;
        render();
        message('Načítám zahrání…');
        try {
            data = await request(endpoint + (songId ? '?song_id=' + encodeURIComponent(songId) : ''));
            song.replaceChildren(...data.songs.map(item => new Option(item.title, item.id)));
            if (data.song_id) song.value = String(data.song_id);
            message(data.songs.length ? '' : 'V Historii zatím není žádné zahrání přiřazené ke skladbě.');
        } catch (error) {
            if (songId && error.status === 404) { await load(); return; }
            message(error.message, true);
        }
        render();
    }

    song.addEventListener('change', () => void load(song.value));
    search.addEventListener('input', renderCandidates);
    edit.addEventListener('click', () => {
        draft = [...data.play_ids];
        search.value = '';
        message('Přidejte zahrání a šipkami upravte jejich pořadí.');
        render();
        cancel.focus();
    });
    cancel.addEventListener('click', async () => {
        if (stale) await load(song.value);
        else { draft = null; message(''); render(); }
        edit.focus();
    });
    save.addEventListener('click', async () => {
        saving = true;
        syncControls();
        try {
            const result = await request(endpoint, {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.VZ2.csrf },
                body: JSON.stringify({ song_id: data.song_id, revision: data.revision, play_ids: draft }),
            });
            data = { ...data, ...result };
            draft = null;
            message('Pořadí uloženo.');
        } catch (error) {
            stale = error.status === 409;
            message(stale ? error.message + ' Použijte Zrušit úpravy pro načtení aktuálního pořadí.' : error.message, true);
        } finally {
            saving = false;
            render();
            (draft ? cancel : edit).focus();
        }
    });
    void load();
}());
