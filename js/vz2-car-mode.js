(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const mode = $('car-mode'), picker = $('car-picker'), links = $('car-links');
    const player = window.Vz2Player, list = $('car-chapter-list'), slider = $('car-seek');
    const format = seconds => window.Vz2TimestampModel.format(Math.round(seconds * 1000));
    let rendered, currentIds, followTimer, choosing = false, linkTarget;
    const unwatch = [];
    let unwatchTitle, shownFile;
    function element(tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }
    function follow() {
        const row = Array.from(list.querySelectorAll('.is-current')).at(-1);
        if (row && !followTimer) row.scrollIntoView({block:'nearest'});
    }
    function browse() {
        clearTimeout(followTimer);
        followTimer = setTimeout(() => { followTimer = null; follow(); }, 5000);
    }
    for (const name of ['wheel','touchmove','pointerdown','keydown']) list.addEventListener(name, browse, {passive:true});

    function drawChapters(chapters, duration) {
        rendered = chapters;
        currentIds = null;
        list.hidden = !chapters.length;
        list.replaceChildren();
        const map = $('car-map');
        map.replaceChildren();
        for (const {row, until, attempt} of chapters) {
            const color = window.Vz2SongColors.song(row.song_id);
            const band = element('span', '');
            band.style.left = row.start_ms / duration * 100 + '%';
            band.style.width = (until - row.start_ms) / duration * 100 + '%';
            band.style.backgroundColor = color;
            map.append(band);
            const button = element('button', '');
            button.className = 'car-chapter';
            button.dataset.chapterId = row.id;
            button.style.setProperty('--song', color);
            const name = row.song_title || row.label;
            const label = element('strong', name);
            if (attempt) {
                const number = element('span', ' · Pokus ' + attempt);
                label.replaceChildren(element('span',name), number);
                label.className = 'car-attempt';
            }
            button.append(label, element('small', format(row.start_ms / 1000)));
            button.onclick = () => player.seek(row.start_ms / 1000);
            list.append(button);
        }
    }
    const empty = [];
    function render(state = player.getState()) {
        if (!mode.open) return;
        const ready = state?.phase === 'ready' && Number.isFinite(state.duration);
        const recording = window.Vz2App.getCarContext()?.recordings.find(r => String(r.id) === state?.id);
        const folder = window.Vz2App.getCarContext()?.collections.find(c => c.id === recording?.collection_id);
        const file = recording?.files[0];
        const title = folder?.title || recording?.title || file?.original_name || 'Vyberte zkoušku';
        if (shownFile !== file || !rendered) {
            shownFile = file;
            unwatchTitle?.();
            const heading = $('car-recording-name');
            heading.textContent = file ? [folder?.title, file.title || file.original_name || recording.title].filter(Boolean).join(' · ') : 'Poslech';
            heading.title = heading.textContent;
            if (file) unwatchTitle = window.Vz2Downloads.markLocal(heading, [file]);
        }
        for (const control of ['car-play','car-back','car-forward','car-share','car-seek']) $(control).disabled = !ready;
        const play = $('car-play');
        play.classList.toggle('is-playing', !!state?.playing);
        play.setAttribute('aria-label', state?.playing ? 'Pozastavit' : 'Přehrát');
        window.Vz2Downloads.playSource(play, state?.source);
        const chapters = ready ? player.chapters() : empty;
        if (rendered !== chapters) drawChapters(chapters, state?.duration * 1000);
        const active = ready ? player.activeChapters() : empty;
        const ids = active.map(item => item.row.id).join(',');
        if (ids !== currentIds) {
            currentIds = ids;
            chapters.forEach((item, index) => {
                const selected = active.includes(item);
                const button = list.children[index];
                button.classList.toggle('is-current', selected);
                button.setAttribute('aria-current', String(selected));
                $('car-map').children[index].classList.toggle('is-current', selected);
            });
            follow();
        }
        const take = active.at(-1)?.row;
        const attempt = active.at(-1)?.attempt;
        const heading = (attempt ? 'Pokus ' + attempt + ' · ' : '') + (take?.song_title || take?.label || title);
        if ($('car-title').textContent !== heading) $('car-title').textContent = heading;
        const position = ready ? state.position : 0;
        const time = format(position);
        if ($('car-position').textContent !== time) $('car-position').textContent = time;
        const duration = ready ? format(state.duration) : '—';
        if ($('car-duration').textContent !== duration) $('car-duration').textContent = duration;
        slider.max = ready ? state.duration : 0;
        slider.value = position;
        slider.setAttribute('aria-valuetext', time);
        mode.style.setProperty('--progress', (ready && state.duration ? position / state.duration * 100 : 0) + '%');
        if (state?.phase === 'error' && !choosing) window.Vz2Notices.show($('car-status'), state.error || 'Audio nelze přehrát. Vyberte nahrávku znovu.', 'error');
    }
    function hidePicker() {
        picker.close();
        unwatch.splice(0).forEach(stop => stop());
        $('car-options').replaceChildren();
    }
    async function choose(recording) {
        if (choosing) return;
        hidePicker();
        choosing = true;
        window.Vz2Notices.show($('car-status'), 'Načítám nahrávku…');
        try {
            const changed = await window.Vz2App.openCarRecording(recording);
            if (!mode.open) return;
            if (!changed) {
                window.Vz2Notices.show($('car-status'), 'Změna nahrávky nebyla dokončena.', 'error');
                return;
            }
            window.Vz2App.setCarRoute(true);
            window.Vz2Notices.show($('car-status'), '');
            player.listenContinuously();
        } catch (error) { window.Vz2Notices.show($('car-status'), error.message, 'error'); }
        finally { choosing = false; }
    }
    function showPicker(limit = 5) {
        if (choosing) return;
        const data = window.Vz2App.getCarContext();
        if (!data) return;
        const recent = data.collections.filter(c => c.kind === 'rehearsal' && c.lifecycle === 'active')
            .sort(window.Vz2PlaysModel.newestRehearsal);
        const clips = new Set((data.recording_links || []).map(link => link.clip_recording_id));
        const options = $('car-options');
        unwatch.splice(0).forEach(stop => stop());
        options.replaceChildren();
        for (const folder of recent.slice(0, limit)) {
            options.append(element('h3', folder.title));
            const rows = data.recordings.filter(r => r.collection_id === folder.id && r.lifecycle === 'active' &&
                r.kind === 'single' && !clips.has(r.id) && r.files[0]?.url);
            if (!rows.length) options.append(element('p', 'Bez dostupné původní nahrávky.'));
            for (const row of rows) {
                const file = row.files[0];
                const button = element('button', file.title || file.original_name || row.title);
                button.onclick = () => choose(row);
                options.append(button);
                unwatch.push(window.Vz2Downloads.markLocal(button, [file]));
            }
        }
        if (!recent.length) options.append(element('p', 'Žádné dostupné zkoušky.'));
        if (recent.length > limit) {
            const more = element('button', 'Starší zkoušky');
            more.onclick = () => showPicker(limit + 5);
            options.append(more);
        }
        if (!picker.open) picker.showModal();
        else options.querySelectorAll('h3')[limit - 5]?.scrollIntoView();
    }
    function open(manual = false, select = true) {
        if (!mode.open) {
            mode.showModal();
            window.Vz2Notices.show($('car-status'), '');
            player.listenContinuously();
        }
        if (manual) window.Vz2App.setCarRoute(true);
        render();
        if (select && (!player.getState() || player.getState().phase === 'archived')) showPicker();
    }
    function close(manual = false) {
        if (!mode.open) return;
        if (choosing) player.cancelPending();
        hidePicker();
        links.close();
        clearTimeout(followTimer);
        followTimer = null;
        unwatchTitle?.();
        shownFile = rendered = null;
        mode.close();
        list.replaceChildren();
        $('car-map').replaceChildren();
        $('car-title').textContent = $('car-recording-name').textContent = '';
        $('car-recording-name').removeAttribute('title');
        $('car-url').value = '';
        if (manual) window.Vz2App.setCarRoute(false);
    }
    function sync() {
        if (window.Vz2Share?.hasVersion()) return;
        if (new URLSearchParams(location.search).get('listen') === '1') open();
        else close();
    }
    $('car-mode-menu-open').onclick = () => open(true);
    $('car-close').onclick = $('car-continue').onclick = () => close(true);
    mode.oncancel = event => { event.preventDefault(); close(true); };
    $('car-recording').onclick = () => showPicker();
    $('car-picker-close').onclick = hidePicker;
    picker.oncancel = event => { event.preventDefault(); hidePicker(); };
    $('car-play').onclick = async () => {
        window.Vz2Notices.show($('car-status'), '');
        try { await player.toggle(); }
        catch { window.Vz2Notices.show($('car-status'), 'Přehrávání se nezdařilo. Zkuste to znovu.', 'error'); }
    };
    $('car-back').onclick = () => player.seek(player.getState().position - 10);
    $('car-forward').onclick = () => player.seek(player.getState().position + 10);
    slider.oninput = () => player.seek(Number(slider.value));
    document.addEventListener('vz2:car-context', sync);
    document.addEventListener('vz2:timestamps-updated', () => render());

    function shareUrl(id, view, ms, listen) {
        const url = new URL('index.php', location.href);
        url.search = new URLSearchParams({v:'2', recording_id:id, time_ms:String(ms),
            ...(view || listen ? {view:listen ? 'audio' : view} : {}), ...(listen ? {listen:'1'} : {})});
        return url.href;
    }
    $('car-share').onclick = () => {
        if (window.Vz2Share?.available) return window.Vz2Share.present(player.shareOptions(true));
        $('car-copy-status').textContent = '';
        $('car-url').hidden = true;
        links.showModal();
    };
    async function share(atCursor) {
        const state = player.getState();
        if (state?.phase !== 'ready') return;
        const url = shareUrl(state.id, 'audio', atCursor ? Math.round(state.position * 1000) : 0, true);
        if (navigator.share) {
            try { await navigator.share({url}); return; }
            catch (error) { if (error.name === 'AbortError') return; }
        }
        $('car-url').value = url;
        $('car-url').hidden = false;
        try { await navigator.clipboard.writeText(url); $('car-copy-status').textContent = 'Odkaz zkopírován.'; }
        catch { $('car-url').select(); $('car-copy-status').textContent = 'Zkopírujte označený odkaz.'; }
    }
    $('car-whole').onclick = () => share(false);
    $('car-at').onclick = () => share(true);
    const linkDialog = $('time-link-dialog');
    function openShare(id, view, ms) {
        linkTarget = {id, view, ms};
        $('time-link-car').checked = false;
        $('time-link-car').closest('label').hidden = view === 'mixer';
        $('time-link-status').textContent = '';
        linkDialog.showModal();
    }
    $('time-link-close').onclick = () => linkDialog.close();
    $('time-link-copy').onclick = async () => {
        const {id, view, ms} = linkTarget;
        try {
            await navigator.clipboard.writeText(shareUrl(id, view, ms, $('time-link-car').checked));
            $('time-link-status').textContent = 'Odkaz zkopírován.';
        } catch (error) { $('time-link-status').textContent = 'Kopírování se nezdařilo: ' + error.message; }
    };
    window.Vz2CarMode = {
        open, close, sync, render, openShare, getState:player.getState,
        openRecording(recording) { open(false, false); return choose(recording); }
    };
}());
