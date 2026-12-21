// The catalogue owns physical files and permissions. The list owns play identities.
(function (root) {
    'use strict';
    function create({ renderFiles, showOwner, receivePlay }) {
        const $ = id => document.getElementById(id);
        const host = $('index-plays'), header = $('index-recordings-now');
        const filters = $('recordings-filters');
        filters.onclick = () => {
            const expanded = host.classList.toggle('filters-open');
            filters.setAttribute('aria-expanded', String(expanded));
        };
        const downloads = root.Vz2Downloads, model = root.Vz2PlaysModel;
        const feedback = document.createElement('div');
        const error = text => root.Vz2Notices.show(feedback, text, 'error',
            $('panel-recordings').getClientRects().length ? $('panel-recordings') : header);
        const player = root.Vz2LocalPlayer.create({ header, onOpenLooper:receivePlay, onError:error });
        let owner, catalog, byId, list, projection, pending, listKind;
        let files = [], catalogClips, projectedClips = new Set();
        const isClip = id => catalogClips.has(id) || projectedClips.has(id);
        const belongs = item => !!owner && String(item[owner.kind + '_id']) === String(owner.id);
        const physical = id => byId.get(String(id));
        const active = id => {
            const state = player.snapshot();
            return String(state?.source.source.recording_id) === String(id) ? state : null;
        };
        function share(id, start = 0, itemId, payload) {
            const state = active(id);
            const same = state && (!itemId || itemId === state.id &&
                (!payload || payload.rule.source === state.source.sourceKey));
            const position = same ? state.position_ms : start;
            const share = root.Vz2Share;
            if (share?.available) {
                const source = same ? state.source : null;
                const file = source?.file || payload?.file || physical(id)?.files[0];
                const fields = share.physical(id,file,source?.sourceKey || payload?.rule.source,source?.play_id ?? payload?.item.play_id);
                const target = {...fields,view:payload || source ? 'audio' : 'looper',collection_id:owner?.id};
                if (file?.sha256) return share.present([
                    {label:fields.play_id ? 'Zahrání' : 'Nahrávka',target:{...target,target:fields.play_id ? 'play' : 'recording'}},
                    {label:'Aktuální čas',target:{...target,target:'time',time_ms:position}}
                ]);
            }
            root.Vz2CarMode.openShare(id, '', position);
        }
        async function openShared(payload, time, live) {
            if (!list) throw root.Vz2Share.unavailable();
            if (!projection?.items[payload.id] || !belongs(projection.items[payload.id])) await list.reload();
            if (!live()) return;
            if (!belongs(projection?.items[payload.id] || {})) throw root.Vz2Share.unavailable();
            player.openAt(payload, time ?? payload.source.start_ms ?? 0);
            const row = list.reveal(payload.id,true);
            row?.querySelector('button')?.focus();
        }
        function openEditor(id) {
            const state = active(id);
            if (state) return player.transfer(model.action(projection, projection.items[state.id], 'play'));
            return root.Vz2App.openRecording(id);
        }
        async function toggleLocal(file) {
            if (await downloads.local(file)) {
                if (confirm('Odebrat místní kopii z tohoto prohlížeče?')) await downloads.removeKey(downloads.key(file));
                return;
            }
            const blob = await downloads.enqueue(file);
            player.useLocal(file, blob);
        }
        const run = fn => async payload => {
            root.Vz2Notices.show(feedback, '');
            try { await fn(payload); } catch (e) { error(e.message); }
        };
        const fileId = item => (item.sources[item.actions.play.source] || item.sources.recording ||
            item.sources.clip || item.sources.original)?.recording_id;
        const addToPlaylist = run(payload => root.Vz2IndexPlaylists.add(payload));
        const menuActions = [
            { name:'add_to_playlist', label:'Přidat do playlistu', onAction:addToPlaylist },
            { name:'detail', label:'Soubory a správa', visible:({item}) => !!physical(fileId(item)),
                onAction:run(({item}) => showOwner(fileId(item))) },
            { name:'detail', label:'Správa výstřižku',
                visible:({item}) => !!physical(item.sources.clip?.recording_id) && item.sources.clip.recording_id !== fileId(item),
                onAction:run(({item}) => showOwner(item.sources.clip.recording_id)) },
            { name:'detail', label:'Najít ve zkoušce',
                visible:({item}) => owner.kind === 'song' && !!physical(item.sources.original?.recording_id),
                onAction:run(({item}) => showOwner(item.sources.original.recording_id)) },
            { name:'detail', label:'Otevřít ve skladbě',
                visible:({item}) => owner.kind === 'rehearsal' && !!physical(item.sources.clip?.recording_id),
                onAction:run(({item}) => showOwner(item.sources.clip.recording_id)) },
            { name:'play', label:'Kopírovat odkaz na čas',
                onAction:payload => share(payload.source.recording_id, payload.source.start_ms || 0, payload.id, payload) },
            { name:'play', label:'Poslech', visible:({source,rule}) => rule.source !== 'original' && !!physical(source.recording_id),
                onAction:run(({source}) => root.Vz2CarMode.openRecording(physical(source.recording_id))) },
            { name:'keep_offline', label:(_, source) => source === 'offline' ? 'Odebrat ze zařízení' : 'Podržet v zařízení',
                onAction:run(({file}) => toggleLocal(file)) },
            { name:'download', onAction:({file}) => {
                const link = document.createElement('a');
                link.href = file.url + '&download=1';
                link.download = file.original_name;
                link.click();
            } }
        ];
        const masters = $('song-files');
        masters.addEventListener('toggle', () => {
            if (!masters.open && masters.querySelector('.ordering')) root.Vz2ListOrder.cancel();
            // reveal() may already have populated the group for a filtered deep link.
            if (!masters.open || !masters.querySelector('.master-play > li')) list?.render();
        });
        function updateFiles(container, data, visible, filtering) {
            for (const card of container.querySelectorAll('[data-recording-id]')) {
                const id = 'recording:' + card.dataset.recordingId;
                card.hidden = !card.classList.contains('ordering') && filtering && !visible.has(id);
                const add = $('recording-actions-' + card.dataset.recordingId)?.querySelector('.recording-playlist');
                if (!add) continue;
                const item = data.items[id];
                const action = item && belongs(item) && model.action(data, item, 'add_to_playlist');
                add.hidden = !action && !item?.actions.add_to_playlist?.possible;
                root.Vz2Controls.permit(add, !!action);
                add.onclick = action ? () => addToPlaylist(action) : null;
            }
        }
        function updateOriginals(data, ids, filtering) {
            updateFiles($('rehearsal-files'), data, new Set(ids), filtering);
        }
        function fileSlots(data, groups, filtering, revealed) {
            if (owner?.kind !== 'song') return;
            const visible = new Set(groups.flatMap(group => group.item_ids));
            updateFiles(masters, data, visible, filtering);
            const slots = new Map();
            const cards = [...masters.querySelectorAll('[data-recording-id]')].filter(card => !card.hidden);
            if (revealed && cards.some(card => 'recording:' + card.dataset.recordingId === revealed)) masters.open = true;
            for (const card of cards) {
                const id = 'recording:' + card.dataset.recordingId;
                slots.set(id, masters.open ? card.querySelector('.master-play') : null);
            }
            masters.hidden = !slots.size;
            masters.querySelector('summary span').textContent = slots.size;
            return slots;
        }
        function visibility() {
            const visible = !host.closest('[hidden]');
            if (!visible) root.Vz2ListOrder.cancel();
            player.setVisibility(visible);
        }
        const observer = new MutationObserver(visibility);
        for (const id of ['panel-recordings','song-workspace']) observer.observe($(id), {attributes:true, attributeFilter:['hidden']});
        function showFile(id, manage = false) {
            pending = null;
            const card = $('recording-' + id);
            if (!manage && card) card.hidden = false;
            if (!manage && card?.closest('#song-files')) {
                masters.hidden = false;
                masters.open = true;
            }
            if (manage) return $('recording-actions-' + id)?.openManagement();
            card?.scrollIntoView({block:'nearest'});
        }
        function reveal(id, time) {
            if (!projection) { pending = {id, time}; return; }
            pending = null;
            const item = projection.items['recording:' + id] || Object.values(projection.items)
                .find(row => belongs(row) && String(row.sources.clip?.recording_id) === String(id));
            if (!item || !belongs(item)) return showFile(id);
            if (item.kind === 'rehearsal_recording') return showFile(id);
            const row = list.reveal(item.id);
            const action = model.action(projection, item, 'play');
            if (String(action?.source.recording_id) === String(id)) {
                try { player.openAt(action, Number(time)); } catch (e) { error(e.message); }
            }
            row?.scrollIntoView({block:'nearest'});
        }
        function mount(collection, data, recordings) {
            const changed = catalog && catalog !== data;
            if (owner?.id !== collection?.id || owner?.kind !== collection?.kind) {
                player.close();
                root.Vz2Notices.show(feedback, '');
                pending = null;
                $('song-files').open = false;
            }
            if (catalog !== data) {
                byId = new Map(data.recordings.map(r => [String(r.id),r]));
                catalogClips = new Set((data.recording_links || []).map(link => String(link.clip_recording_id)));
            }
            owner = collection;
            catalog = data;
            $('recordings-views').hidden = host.hidden = !owner;
            files = recordings;
            renderFiles(owner, files, isClip);
            visibility();
            if (owner && listKind !== owner.kind) {
                listKind = owner.kind;
                const options = { preferenceKey:'index:' + listKind, initialView:listKind,
                    fixedView:listKind === 'song' ? 'rehearsal' : 'song',
                    controls:{ songs:false }, restrict:belongs };
                if (list) list.configure(options);
                else {
                    list = root.Vz2PlaysList.create(host, {
                        ...options, context:'recordings', compactActions:true, onFullRecordings:updateOriginals, fileSlots, expandGroups:true, localPlayer:player, menuActions, shareContext:() => ({collection_id:owner?.id}),
                        onData(data) {
                            projection = data;
                            // The catalogue only counts completed intervals and clip-only plays.
                            // The plays API also knows clips attached to open intervals.
                            const clips = new Set();
                            for (const item of Object.values(data.items)) {
                                if (item.sources.clip) clips.add(String(item.sources.clip.recording_id));
                            }
                            const changed = files.some(r => {
                                const id = String(r.id);
                                return !catalogClips.has(id) && clips.has(id) !== projectedClips.has(id);
                            });
                            projectedClips = clips;
                            if (changed && owner?.kind === 'song') {
                                renderFiles(owner, files, isClip);
                                list.render();
                            }
                            const playing = player.snapshot();
                            if (playing && !belongs(data.items[playing.id])) player.close();
                            if (pending) reveal(pending.id, pending.time);
                        },
                        onLoadError() { if (pending) showFile(pending.id); }
                    });
                    return;
                }
            } else list?.setRestriction(belongs);
            if (changed) list?.reload();
        }
        function destroy() {
            root.Vz2ListOrder.cancel();
            observer.disconnect();
            if (list) list.destroy(); else player.destroy();
        }
        root.addEventListener('pagehide', event => {
            if (event.persisted) root.Vz2ListOrder.cancel();
            else destroy();
        });
        return { mount, showFile, reveal, openShared, sharePayload:(...args)=>list?.sharePayload(...args), destroy, toggleLocal, share, openEditor,
            render:() => list?.render(), reload:() => list?.reload(), invalidate(id) { if (active(id)) player.close(); } };
    }
    root.Vz2IndexRecordings = { create };
})(window);
