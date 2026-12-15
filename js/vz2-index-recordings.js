// The catalogue owns physical files and permissions. The list owns play identities.
(function (root) {
    'use strict';
    function create({ renderFiles, showOwner, message, receivePlay }) {
        const $ = id => document.getElementById(id);
        const host = $('index-plays'), header = $('index-recordings-now');
        const browse = $('recordings-browse'), manage = $('recordings-manage');
        const downloads = root.Vz2Downloads, model = root.Vz2PlaysModel;
        const error = text => message(text, true);
        const player = root.Vz2LocalPlayer.create({ header, onOpenLooper:receivePlay, onError:error });
        let owner, catalog, byId, files, managing = false, list, projection, pending, listKind;
        const belongs = item => !!owner && String(item[owner.kind + '_id']) === String(owner.id);
        const physical = id => byId.get(String(id));
        const active = id => {
            const state = player.snapshot();
            return String(state?.source.source.recording_id) === String(id) ? state : null;
        };
        function share(id, start = 0, itemId) {
            const state = active(id);
            const position = state && (!itemId || itemId === state.id) ? state.position_ms : start;
            root.Vz2CarMode.openShare(id, '', position);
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
            try { await fn(payload); } catch (e) { error(e.message); }
        };
        const fileId = item => (item.sources[item.actions.play.source] || item.sources.recording ||
            item.sources.clip || item.sources.original)?.recording_id;
        const menuActions = [
            { name:'add_to_playlist', label:'Přidat do playlistu', onAction:run(payload => root.Vz2IndexPlaylists.add(payload)) },
            { name:'detail', label:'Soubory a správa', visible:({item}) => !!physical(fileId(item)),
                onAction:run(({item}) => showOwner(fileId(item))) },
            { name:'detail', label:'Najít ve zkoušce',
                visible:({item}) => owner.kind === 'song' && !!physical(item.sources.original?.recording_id),
                onAction:run(({item}) => showOwner(item.sources.original.recording_id)) },
            { name:'detail', label:'Otevřít ve skladbě',
                visible:({item}) => owner.kind === 'rehearsal' && !!physical(item.sources.clip?.recording_id),
                onAction:run(({item}) => showOwner(item.sources.clip.recording_id)) },
            { name:'play', label:'Kopírovat odkaz na čas',
                onAction:({source,id}) => share(source.recording_id, source.start_ms || 0, id) },
            { name:'play', label:'Poslech v autě', visible:({source,rule}) => rule.source !== 'original' && !!physical(source.recording_id),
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
        function visibility() {
            player.setVisibility(!host.closest('[hidden]'));
        }
        const observer = new MutationObserver(visibility);
        for (const id of ['panel-recordings','song-workspace']) observer.observe($(id), {attributes:true, attributeFilter:['hidden']});
        function display(value) {
            managing = value;
            $('recordings-views').hidden = !owner;
            host.hidden = !owner || managing;
            browse.setAttribute('aria-pressed', String(!managing));
            manage.setAttribute('aria-pressed', String(managing));
            renderFiles(owner, files, managing);
            visibility();
        }
        browse.onclick = () => { if (managing) display(false); };
        manage.onclick = () => { if (!managing) display(true); };
        function showFile(id) {
            pending = null;
            if (!managing) display(true);
            const card = $('recording-' + id);
            card?.querySelector('.recording-toggle[aria-expanded="false"]')?.click();
            card?.scrollIntoView({block:'nearest'});
        }
        function reveal(id, time) {
            if (!projection) { pending = {id, time}; return; }
            pending = null;
            const item = projection.items['recording:' + id] || Object.values(projection.items)
                .find(row => belongs(row) && String(row.sources.clip?.recording_id) === String(id));
            if (!item || !belongs(item)) return showFile(id);
            if (managing) display(false);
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
                pending = null;
                managing = false;
            }
            if (catalog !== data) byId = new Map(data.recordings.map(r => [String(r.id),r]));
            owner = collection;
            catalog = data;
            files = recordings;
            if (owner && listKind !== owner.kind) {
                listKind = owner.kind;
                const options = { preferenceKey:'index:' + listKind, initialView:listKind,
                    controls:{ songs:listKind === 'rehearsal' }, restrict:belongs };
                if (list) list.configure(options);
                else {
                    list = root.Vz2PlaysList.create(host, {
                        ...options, context:'recordings', expandGroups:true, localPlayer:player, menuActions,
                        onData(data) {
                            projection = data;
                            const playing = player.snapshot();
                            if (playing && !belongs(data.items[playing.id])) player.close();
                            if (pending) reveal(pending.id, pending.time);
                        },
                        onLoadError() { if (pending) showFile(pending.id); }
                    });
                    display(managing);
                    return;
                }
            } else list?.setRestriction(belongs);
            if (changed) list?.reload();
            display(managing);
        }
        function destroy() {
            observer.disconnect();
            if (list) list.destroy(); else player.destroy();
        }
        root.addEventListener('pagehide', event => { if (!event.persisted) destroy(); });
        return { mount, showFile, reveal, destroy, toggleLocal, share, openEditor,
            reload:() => list?.reload(), invalidate(id) { if (active(id)) player.close(); } };
    }
    root.Vz2IndexRecordings = { create };
})(window);
