(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const mode = $('car-mode'), picker = $('car-picker'), links = $('car-links');
    const list = $('car-chapter-list'), slider = $('car-seek');
    const store = window.Vz2TimestampStore, model = window.Vz2TimestampModel;
    const {mount, icon, isRating, preference} = window.Vz2Ratings;
    const timeline = mount($('car-ratings'), {mode:'compact', seek:ms => player.seek((ms-offset()) / 1000)});
    const expanded = preference('chapters', true);
    const unwatch = [], unwatchItems = [];
    let player, playlist, sharePlaylist, memory, current, previous, rows, active, undoTimer, followTimer, unwatchTitle, linkTarget;
    let directLink = false, loadedId, chapterKey, lastSavedSecond;
    const offset = () => player.item?.start_ms || 0;
    const cursor = () => offset() + Math.round(player.state().position * 1000);
    const format = seconds => {
        const h = Math.floor(seconds/3600);
        return (h ? String(h).padStart(2,'0') + ':' : '') + model.format((seconds%3600)*1000);
    };
    for (const target of mode.querySelectorAll('[data-icon]')) target.innerHTML = icon(target.dataset.icon);
    function element(tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
    }
    function status(text) { $('car-status').textContent = text; }
    function expand(open) {
        list.hidden = !open;
        $('car-expand').setAttribute('aria-expanded', open);
        $('car-expand').innerHTML = (playlist ? 'Nahrávky' : 'Kapitoly') + icon(open ? 'chevron-down' : 'chevron-right');
        if (open) follow();
    }
    $('car-expand').onclick = () => { expanded.write(list.hidden); expand(list.hidden); };
    function follow() {
        const row = list.querySelector('.is-current');
        if (row && !followTimer && !list.hidden) list.scrollTop = row.offsetTop - (list.clientHeight-row.offsetHeight)/2;
    }
    for (const event of ['wheel','touchmove','pointerdown','keydown']) list.addEventListener(event, () => {
        clearTimeout(followTimer);
        followTimer = setTimeout(() => { followTimer = null; follow(); },5000);
    }, {passive:true});

    const join = (...parts) => [...new Set(parts.filter(Boolean))].join(' · ');
    function playlistText(item) {
        const name = item.file_name || item.file?.display_name || item.file?.original_name || item.title;
        return {name, caption:item.title === name ? '' : item.title};
    }
    const downloads = window.Vz2CarDownloads.mount(playlistText);
    function chapterText({row,attempt}, clips) {
        const clip = clips.get(row.timestamp_id);
        const file = clip?.files[0];
        const label = row.source.body?.trim().replace(/^[↑↓]$/, '');
        const song = join(row.song_title, attempt && 'Pokus ' + attempt);
        const name = file ? window.Vz2App.fileName(file) : song || row.label;
        const caption = join(file && song, label !== name && label, clip?.title !== name && clip?.title);
        return {name,caption};
    }
    function showTitle(text) {
        const name = text?.name || 'Vyberte zkoušku';
        $('car-name').textContent = name;
        $('car-title').title = name;
        $('car-caption').textContent = $('car-caption').title = text?.caption || '';
    }
    function chapters(state, data, duration) {
        const entries = playlist ? state.items : data && !state.item?.segment ? model.chapters(data,duration) : [];
        if (entries.length && !playlist) {
            const catalog = window.Vz2App.getCarContext();
            const recordings = new Map(catalog.recordings.map(r => [r.id,r]));
            const clips = new Map((catalog.recording_links || [])
                .filter(link => link.source_recording_id === state.item.recording_id && link.clip_recording_id)
                .map(link => [link.start_timestamp_id, recordings.get(link.clip_recording_id)]));
            for (const entry of entries) entry.text = chapterText(entry, clips);
        }
        const key = JSON.stringify([duration,entries.map(entry => playlist ?
            [entry.id,playlistText(entry),entry.available,entry.file?.id,entry.file?.sha256] : [entry.row.id,entry.row.start_ms,entry.until,entry.text,entry.row.song_id])]);
        if (chapterKey === key) return;
        chapterKey = key;
        rows = entries;
        unwatchItems.splice(0).forEach(stop => stop());
        list.replaceChildren();
        const map = $('car-map');
        map.replaceChildren();
        active = null;
        rows.forEach((entry,index) => {
            const button = element('button','');
            button.className = 'car-chapter';
            const {name,caption} = playlist ? playlistText(entry) : entry.text;
            const copy = element('span','');
            copy.className = 'car-item-copy';
            copy.append(element('strong',name));
            if (caption) copy.append(element('small',caption));
            button.title = join(name,caption);
            if (playlist) {
                button.append(element('small',index+1),copy);
                if (entry.available) unwatchItems.push(window.Vz2Downloads.markLocal(copy.firstChild,[entry.file]));
                button.onclick = () => player.select(index, player.wantsPlay || player.state().playing);
                button.disabled = !entry.available;
            } else {
                const {row,until} = entry;
                const band = element('span','');
                band.style.left = row.start_ms / duration * 100 + '%';
                band.style.width = (until-row.start_ms) / duration * 100 + '%';
                band.style.backgroundColor = window.Vz2SongColors.song(row.song_id);
                map.append(band);
                button.dataset.chapterId = row.id;
                button.append(element('small',format(row.start_ms/1000)),copy);
                button.onclick = () => player.seek(row.start_ms/1000);
            }
            list.append(button);
        });
        $('car-chapters').hidden = !rows.length;
        expand(expanded.read());
    }
    function remember(force = true) {
        if (player?.phase !== 'ready') return;
        const {item,position} = player.state();
        const second = Math.floor(position);
        if (!force && lastSavedSecond === second && player.state().playing) return;
        lastSavedSecond = second;
        memory.write({id:item.id, file:item.file.id, hash:item.file.sha256, start:offset(), end:item.end_ms, position});
    }
    function render() {
        if (!mode.open || !player) return;
        const state = player.state(), {item, position, duration, playing} = state;
        const ready = state.phase === 'ready';
        const id = item?.recording_id;
        const data = store.peek(id);
        const length = Math.round(duration*1000);
        if (current !== item) {
            hideUndo();
            lastSavedSecond = null;
            current = item;
            unwatchTitle?.();
            const title = $('car-title');
            title.replaceChildren($('car-name'));
            active = null;
            $('car-recording-name').textContent = playlist?.title || item?.folder || '';
            if (item?.file) unwatchTitle = window.Vz2Downloads.markLocal(title,[item.file]);
            status('');
            if (id && id !== loadedId) {
                loadedId = id;
                store.load(id).catch(e => {
                    if (id !== current?.recording_id) return;
                    if (!(e instanceof TypeError)) status(e.message);
                    else if (!store.peek(id) && !playlist) status('Bez připojení nelze načíst kapitoly a hodnocení.');
                });
            }
        }
        if (!previous || previous.item !== item || previous.items !== state.items || previous.data !== data || previous.length !== length) {
            timeline.update(data?.entries.filter(isRating) || [], offset(), offset()+length);
            chapters(state,data,length);
            downloads.update(state.items);
            previous = {item, items:state.items, data, length};
        }
        const ms = cursor();
        timeline.move(ms);
        const selected = playlist ? [state.index] : rows.flatMap(({row,until},i) => row.start_ms <= ms && ms < until ? [i] : []);
        const index = selected.join(',');
        if (index !== active) {
            active = index;
            showTitle(playlist && item ? playlistText(item) : rows[selected.at(-1)]?.text || item);
            rows.forEach((_,i) => {
                list.children[i].classList.toggle('is-current',selected.includes(i));
                list.children[i].setAttribute('aria-current',String(selected.includes(i)));
                $('car-map').children[i]?.classList.toggle('is-current',selected.includes(i));
            });
            follow();
        }
        for (const key of ['back','forward','seek','share']) $('car-'+key).disabled = !ready;
        $('car-up').disabled = $('car-down').disabled = !ready || !data?.can_create;
        const play = $('car-play');
        play.disabled = !ready && !['ended','error'].includes(state.phase);
        if (play.classList.contains('is-playing') !== playing) {
            play.classList.toggle('is-playing', playing);
            play.innerHTML = icon(playing ? 'player-pause' : 'player-play');
            play.setAttribute('aria-label', playing ? 'Pozastavit' : 'Přehrát');
        }
        window.Vz2Downloads.playSource(play,state.source);
        $('car-position').textContent = format(position);
        $('car-duration').textContent = format(duration);
        slider.max = duration;
        slider.value = position;
        slider.setAttribute('aria-valuetext',format(position));
        mode.style.setProperty('--progress', (duration ? position / duration * 100 : 0) + '%');
        if (state.message) status(state.message);
        if (ready) remember(false);
        else if (state.phase === 'ended') memory.write(null);
    }
    store.subscribe(value => { if (current?.recording_id === value.recording_id) render(); });
    function open(queue, key, saved, share) {
        if (player) { const direct = directLink; close(); directLink = direct; }
        player = queue;
        playlist = saved;
        sharePlaylist = share;
        memory = preference('position:' + key, null);
        status('');
        $('car-recording').hidden = !!saved;
        mode.showModal();
        return memory.read();
    }
    function openPlaylist(queue, saved, share) {
        const resume = open(queue,'playlist:'+saved.id,saved,share);
        const state = queue.state();
        if (resume && !state.playing && !state.wantsPlay && !state.position && state.index === 0 && !window.Vz2Share?.hasVersion()) {
            const index = state.items.findIndex(i => i.id === resume.id && i.available && i.file?.id === resume.file && i.file.sha256 === resume.hash &&
                (i.start_ms || 0) === resume.start && i.end_ms === resume.end);
            if (index === 0 && state.phase === 'ready') queue.seek(resume.position);
            else if (index >= 0) queue.select(index,false,1,0,null,null,{signal:new AbortController().signal,at:resume.position});
        }
        render();
    }
    function openPlay(recording, payload, ...args) {
        const {source,item,rule} = payload;
        return openRecording(recording, {...source, song_title:item.song_title, label:item.label,
            play_id:item.play_id, sourceKey:rule.source}, ...args);
    }
    async function openRecording(recording, source = {}, at, signal = new AbortController().signal, shared = false) {
        hidePicker();
        if (!recording?.files[0]?.url || recording.lifecycle !== 'active' || recording.kind !== 'single') return false;
        const {id,files,title,collection_id} = recording;
        const folder = window.Vz2App.getCarContext()?.collections.find(c => c.id === collection_id);
        const start = source.start_ms || 0, end = source.end_ms ?? null;
        const name = window.Vz2App.fileName(files[0]) || title;
        const caption = join(source.song_title,source.label || title);
        const item = {id, recording_id:id, file:files[0], available:true, name, caption:caption === name ? '' : caption,
            play_id:source.play_id, sourceKey:source.sourceKey,
            folder:folder?.title, segment:!!start || end != null, start_ms:start, end_ms:end};
        const queue = new window.Vz2PlaylistQueue({host:$('car-audio'), resolve:entry => entry,
            source:(...args) => window.Vz2Downloads.source(...args), onChange:render, endMessage:'Nahrávka dohrála.'});
        const resume = open(queue,[id,item.file.id,item.file.sha256,start,end].join(':'));
        directLink ||= shared;
        queue.replace([item]);
        await queue.select(0,false,1,0,null,null,{signal,at:at == null ? resume?.position || 0 : at/1000});
        return player === queue && queue.phase === 'ready';
    }
    function close(manual = false) {
        remember();
        if (!playlist) player?.destroy();
        hidePicker();
        links?.close();
        downloads.clear();
        clearTimeout(followTimer);
        followTimer = null;
        hideUndo();
        unwatchTitle?.();
        player = current = previous = playlist = loadedId = chapterKey = null;
        mode.close();
        unwatchItems.splice(0).forEach(stop => stop());
        list.replaceChildren();
        if (directLink && manual) window.Vz2App.clearListenRoute();
        directLink = false;
    }
    function sync(route, target) {
        if (route.listen === '1') {
            if (!mode.open && !picker.open) {
                if (target) void openRecording(target, {}, route.time_ms);
                else showPicker();
                directLink = true;
            }
        } else if (directLink) close();
    }
    function hideUndo() {
        clearTimeout(undoTimer);
        $('car-undo').hidden = true;
        $('car-undo').onclick = null;
    }
    async function rate(button,symbol) {
        const queue = player, id = current.recording_id;
        try {
            const result = await store.addQuickNote(id,symbol,cursor());
            if (queue !== player || !mode.open || id !== current?.recording_id) return;
            const row = result.entries.find(r => r.id === result.created_timestamp_id);
            status('');
            button.animate([{backgroundColor:getComputedStyle(button).color,color:'black'},{}],450);
            hideUndo();
            if (!row?.can_delete) return;
            const undo = $('car-undo');
            undo.hidden = false;
            undo.onclick = async () => {
                hideUndo();
                try { await store.removeRating(id,row); }
                catch (e) { if (queue === player) status(e.message); }
            };
            undoTimer = setTimeout(hideUndo,4500);
        } catch (e) { if (queue === player) { hideUndo(); status(e.message); } }
    }
    $('car-up').onclick = e => rate(e.currentTarget,'👍');
    $('car-down').onclick = e => rate(e.currentTarget,'👎');
    $('car-close').onclick = () => close(true);
    mode.oncancel = event => { event.preventDefault(); close(true); };
    $('car-play').onclick = () => { status(''); player.toggle(); };
    $('car-back').onclick = () => player.seek(player.state().position-10);
    $('car-forward').onclick = () => player.seek(player.state().position+10);
    slider.oninput = () => player.seek(Number(slider.value));
    window.addEventListener('pagehide',() => remember());
    document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
    document.addEventListener('vz2:session-revoked', () => close());
    document.addEventListener('vz2:audio-denied', ({detail:file}) => {
        if (!playlist && current?.file?.id === file.id) player.invalidate();
    });
    function hidePicker() {
        if (!picker) return;
        picker.close();
        unwatch.splice(0).forEach(stop => stop());
        $('car-options').replaceChildren();
    }
    function showPicker(limit = 5) {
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
                button.onclick = () => openRecording(row);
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
    if (picker) {
        const bar = element('div');
        bar.className = 'simple-bar';
        const entry = $('car-mode-menu-open');
        const switches = [entry];
        function returnSwitch() {
            const control = entry.cloneNode(true);
            control.removeAttribute('id');
            control.onclick = () => {
                close(true);
                entry.focus({preventScroll:true});
            };
            switches.push(control);
            return control;
        }
        $('car-picker-title').after(returnSwitch());
        bar.append(element('strong', 'ZKUŠEBNA DK!'), returnSwitch());
        mode.prepend(bar);
        // Direct links, Escape and the picker-to-player transition use the same state.
        const syncMode = () => {
            const active = String(mode.open || picker.open);
            for (const control of switches) control.setAttribute('aria-checked', active);
        };
        const observer = new MutationObserver(syncMode);
        for (const dialog of [mode, picker]) observer.observe(dialog, {attributeFilter:['open']});
        syncMode();
        entry.onclick = $('car-recording').onclick = () => showPicker();
        $('car-picker-close').onclick = () => mode.open ? hidePicker() : close(true);
        picker.oncancel = event => { event.preventDefault(); $('car-picker-close').click(); };
    }
    $('car-share').onclick = () => {
        if (playlist) return sharePlaylist();
        const share = window.Vz2Share;
        if (share?.available) {
            const medium = share.physical(current.recording_id,current.file,current.sourceKey,current.play_id);
            const label = {clip:'Výstřižek',original:'Úsek'}[current.sourceKey];
            const base = {...medium,page:'index.php',view:'looper',listen:'1'};
            const at = cursor();
            const choices = share.timeOptions(base,at,offset(),label);
            const chapter = !current.play_id && rows.findLast(({row,until}) => row.start_ms <= at && at < until);
            if (chapter) choices.push({label:'Aktuální kapitola',
                target:{...base,target:'timestamp',timestamp_id:chapter.row.timestamp_id}});
            return share.present(choices);
        }
        $('car-copy-status').textContent = '';
        $('car-url').hidden = true;
        links.showModal();
    };
    function shareUrl(id, view, ms, listen) {
        const url = new URL('index.php', location.href);
        url.search = new URLSearchParams({v:'2', recording_id:id, time_ms:String(ms),
            ...(view || listen ? {view:listen ? 'audio' : view} : {}), ...(listen ? {listen:'1'} : {})});
        return url.href;
    }
    async function share(atCursor) {
        const state = player.state();
        if (state?.phase !== 'ready') return;
        const url = shareUrl(current.recording_id, 'audio', atCursor ? cursor() : 0, true);
        if (navigator.share) {
            try { await navigator.share({url}); return; }
            catch (error) { if (error.name === 'AbortError') return; }
        }
        $('car-url').value = url;
        $('car-url').hidden = false;
        try { await navigator.clipboard.writeText(url); $('car-copy-status').textContent = 'Odkaz zkopírován.'; }
        catch { $('car-url').select(); $('car-copy-status').textContent = 'Zkopírujte označený odkaz.'; }
    }
    function openShare(id, view, ms) {
        linkTarget = {id, view, ms};
        $('time-link-car').checked = false;
        $('time-link-car').closest('label').hidden = view === 'mixer';
        $('time-link-status').textContent = '';
        linkDialog.showModal();
    }
    const linkDialog = document.getElementById('time-link-dialog');
    if (linkDialog) {
        $('car-whole').onclick = () => share(false);
        $('car-at').onclick = () => share(true);
        $('time-link-close').onclick = () => linkDialog.close();
        $('time-link-copy').onclick = async () => {
            const {id, view, ms} = linkTarget;
            try {
                await navigator.clipboard.writeText(shareUrl(id, view, ms, $('time-link-car').checked));
                $('time-link-status').textContent = 'Odkaz zkopírován.';
            } catch (error) { $('time-link-status').textContent = 'Kopírování se nezdařilo: ' + error.message; }
        };
    }
    window.Vz2CarMode = {openPlay,openRecording,openPlaylist,openShare,close,sync,
        refresh(queue) { if (player === queue) render(); },
        getState:() => player && {...player.state(),id:String(current?.recording_id)}
    };
}());
