(function (root) {
    'use strict';
    const M = root.Vz2PlaysModel;
    const sourceLabels = { web: 'Ze sítě', offline: 'V zařízení', unavailable: 'Audio nedostupné' };
    const reasons = {
        deleted: 'Audio bylo odstraněno.', missing: 'Soubor v úložišti chybí.',
        out_of_range: 'Začátek leží mimo dostupné audio.', unsafe_path: 'Soubor nelze bezpečně zpřístupnit.',
        restricted: 'Soubor není zpřístupněn.', pending: 'Audio čeká na dokončení.', deleting: 'Audio se odstraňuje.',
        no_file: 'Zvukový soubor není evidován.'
    };
    const actionLabels = { play: 'Přehrát', open_original: 'Otevřít originál', add_to_playlist: 'Přidat do playlistu',
        keep_offline: 'Podržet v zařízení', download: 'Stáhnout soubor' };
    function node(tag, className, value) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (value != null) element.textContent = value;
        return element;
    }
    function button(label, fn, className, symbol) {
        const element = node('button', className, label);
        element.type = 'button';
        if (symbol) {
            element.textContent = symbol;
            element.title = label;
            element.setAttribute('aria-label', label);
        }
        element.addEventListener('click', fn);
        return element;
    }
    function attr(element, key, value) {
        element.setAttribute(key, String(value));
    }
    function badge(text, id, type) {
        const element = node('span', 'vz2-plays-badge', text);
        element.dataset.badge = type;
        if (type === 'song') element.style.setProperty('--play-song-color', root.Vz2SongColors.song(id));
        element.title = text;
        return element;
    }
    async function request(endpoint, context, id, signal) {
        const url = new URL(endpoint, document.baseURI);
        url.searchParams.set('context', context);
        if (id) url.searchParams.set('id', id);
        const response = await fetch(url, { signal, credentials: 'same-origin' });
        signal.throwIfAborted();
        root.Vz2PlaySource?.checkSession(null, response.status);
        if (!id && response.status === 403 && root.Vz2PlaySource) document.dispatchEvent(new Event('vz2:session-revoked'));
        if (!response.ok) throw Object.assign(Error('HTTP ' + response.status), {status:response.status});
        const payload = await response.json();
        signal.throwIfAborted();
        root.Vz2PlaySource?.checkSession(payload);
        if (!payload.ok || payload.version !== 1 || payload.context !== context) throw new Error('Neplatná odpověď');
        return payload;
    }
    let instanceId = 0;
    function create(host, options = {}) {
        const prefix = 'vz2-plays-' + ++instanceId + '-';
        const shell = node('section', 'vz2-plays');
        shell.setAttribute('aria-label', 'Nahrávky');
        const toolbar = node('div', 'vz2-plays-toolbar');
        const notice = node('div', 'vz2-plays-notice');
        notice.setAttribute('role', 'status');
        const list = node('div', 'vz2-plays-groups');
        shell.append(toolbar, notice, list);
        host.append(shell);

        let config, context, pref, data, index, listRequest, menu, destroyed = false;
        let query = '', revealed;
        let addedItems = new Set();
        const expanded = { song: new Set(), rehearsal: new Set() };
        const openDetails = new Set();
        const details = new Map();
        const groups = new Map();
        const watches = new Map();
        // Keep the displayed grouping separate from the user's saved choice.
        const currentView = () => config.fixedView ?? pref.view;
        const getKey = () => 'vz2:plays:v1:' + encodeURIComponent(config.environment ?? root.VZ2?.cachePrefix ?? 'default') + ':' + config.preferenceKey;
        function readPreferences() {
            try { return JSON.parse(root.localStorage.getItem(getKey())); } catch (_) { return null; }
        }
        function save() {
            try { root.localStorage.setItem(getKey(), JSON.stringify(pref)); } catch (_) { /* Private or restricted storage. */ }
        }
        function status(message, retry) {
            if (retry) return root.Vz2Notices.retry(notice, message, shell, retry);
            if (notice.hasAttribute('data-loading')) return root.Vz2Notices.show(notice, message, 'info', shell);
            if (notice.classList.contains('vz2-notice')) {
                root.Vz2Notices.show(notice, '');
                notice.classList.remove('vz2-notice');
                notice.setAttribute('role', 'status');
                list.before(notice);
            }
            notice.textContent = message;
            notice.hidden = !message;
        }
        function closeMenu(focus = false) {
            if (!menu) return;
            menu.panel.hidden = true;
            attr(menu.trigger, 'aria-expanded', false);
            if (focus) menu.trigger.focus();
            menu = null;
        }
        let compact;
        function closeCompact() {
            if (compact) attr(compact, 'aria-expanded', false);
            compact = null;
        }
        function clickOutside(event) {
            if (compact && event.target !== compact && !event.target.closest('.action-more:not(.compact-toggle)')) closeCompact();
            if (menu && !menu.panel.contains(event.target) && !menu.trigger.contains(event.target)) closeMenu();
        }
        function escape(event) {
            if (event.key === 'Escape' && compact && !menu) {
                event.preventDefault(); compact.focus(); closeCompact();
            }
            if (event.key === 'Escape' && menu) {
                event.preventDefault();
                closeMenu(true);
            }
        }
        document.addEventListener('click', clickOutside);
        shell.addEventListener('keydown', escape);

        function buildToolbar() {
            toolbar.replaceChildren();
            const view = node('div', 'vz2-plays-views');
            view.setAttribute('role', 'group');
            view.setAttribute('aria-label', 'Seskupení nahrávek');
            for (const [key, label] of [['song', 'Podle skladeb'], ['rehearsal', 'Podle zkoušek']]) {
                const b = button(label, () => {
                    if (pref.view === key) return;
                    pref.view = key;
                    save();
                    syncToolbar();
                    render();
                });
                b.dataset.view = key;
                view.append(b);
            }
            const picker = node('details', 'vz2-plays-picker');
            const choices = node('div', 'vz2-plays-choices');
            const summary = node('summary', '', 'Filtr skladeb');
            const icon = node('i', 'ti ti-filter');
            attr(icon, 'aria-hidden', true);
            summary.prepend(icon, ' ');
            picker.append(summary, choices);
            const filter = node('div', 'vz2-plays-filter');
            const chips = node('div', 'vz2-plays-chips');
            filter.append(chips, picker);
            const available = node('label', 'vz2-plays-available', 'Pouze dostupné nahrávky');
            const check = node('input');
            check.type = 'checkbox';
            available.prepend(check);
            check.addEventListener('change', () => { pref.availableOnly = check.checked; save(); render(); });
            const search = node('input', 'vz2-plays-search');
            search.type = 'search';
            search.placeholder = 'Hledat nahrávky';
            attr(search, 'aria-label', 'Hledat nahrávky');
            search.value = query;
            search.addEventListener('input', () => { query = search.value; render(); });
            if (!config.fixedView) toolbar.append(view);
            const finder = node('details', 'search-disclosure');
            const magnifier = node('summary');
            attr(magnifier, 'aria-label', search.placeholder);
            magnifier.title = search.placeholder;
            magnifier.append(node('span', 'search-icon'));
            finder.append(magnifier, search);
            toolbar.append(filter, available, finder);
            const controls = config.controls || {};
            view.hidden = controls.view === false || !config.grouped;
            if (controls.songs === false) filter.remove();
            available.hidden = controls.available === false;
            finder.hidden = search.hidden = controls.search === false;

            function changeSongs(ids) {
                pref.songs = ids;
                save();
                syncToolbar();
                render();
            }
            for (const song of data?.songs || []) {
                const label = node('label');
                const input = node('input');
                input.type = 'checkbox';
                input.value = song.id;
                input.addEventListener('change', () => changeSongs(input.checked ? [...pref.songs, song.id]
                    : pref.songs.filter(id => id !== song.id)));
                label.append(input, node('span', '', song.title));
                choices.append(label);
            }
            const clear = button('Vymazat filtr', () => { changeSongs([]); picker.querySelector('summary').focus(); });
            choices.append(clear);
            syncToolbar = () => {
                for (const b of view.children) attr(b, 'aria-pressed', b.dataset.view === pref.view);
                check.checked = pref.availableOnly;
                for (const input of choices.querySelectorAll('input')) input.checked = pref.songs.includes(Number(input.value));
                clear.hidden = !pref.songs.length;
                picker.hidden = !data?.songs.length;
                chips.replaceChildren();
                for (const song of data?.songs || []) {
                    if (!pref.songs.includes(song.id)) continue;
                    const chip = button('Odebrat skladbu ' + song.title, () => {
                        changeSongs(pref.songs.filter(id => id !== song.id));
                        (chips.firstElementChild || picker.querySelector('summary')).focus();
                    }, 'vz2-plays-chip');
                    chip.textContent = song.title + ' ×';
                    chip.style.setProperty('--play-song-color', root.Vz2SongColors.song(song.id));
                    attr(chip, 'aria-label', 'Odebrat skladbu ' + song.title);
                    chips.append(chip);
                }
            };
            syncToolbar();
        }
        let syncToolbar = () => {};

        const bindings = new WeakMap();
        function dotText(dot, source) {
            bindings.get(dot)?.available(source);
            dot.parentNode.dataset.deviceSource = source;
            dot.setAttribute('aria-label', sourceLabels[source]);
            dot.title = sourceLabels[source];
            const control = dot.closest('button');
            if (control) attr(control, 'aria-description', sourceLabels[source]);
        }
        function watchFile(file, dot) {
            if (!file?.url) {
                dotText(dot, 'unavailable');
                return () => {};
            }
            const key = file.id + ':' + file.sha256;
            let watch = watches.get(key);
            if (!watch) {
                const anchor = node('span', 'vz2-plays-watch');
                anchor.hidden = true;
                shell.append(anchor);
                watch = { dots: new Set(), source: 'web', anchor };
                watches.set(key, watch);
                watch.resubscribe = () => {
                    watch.stop = (config.downloads ?? root.Vz2Downloads)?.watchFiles([file], anchor, source => {
                        watch.source = source;
                        for (const other of watch.dots) dotText(other, source);
                    });
                };
                watch.resubscribe();
            }
            watch.dots.add(dot);
            dotText(dot, watch.source);
            return () => {
                watch.dots.delete(dot);
                if (!watch.dots.size) {
                    watch.stop?.();
                    watch.anchor.remove();
                    watches.delete(key);
                }
            };
        }

        function showDetail(id, panel) {
            panel.replaceChildren();
            const entry = details.get(id);
            if (!entry || entry.pending) {
                panel.append(node('div', '', 'Načítám detail…'));
                return;
            }
            if (entry.error) {
                panel.append(node('span', '', 'Detail se nepodařilo načíst. '),
                    button('Zkusit znovu', () => loadDetail(id)));
                return;
            }
            const { item, detail } = entry.data;
            if (item.range.start_ms != null) panel.append(node('div', '', M.time(item.range.start_ms) + ' – '
                + (item.range.end_ms == null ? '?' : M.time(item.range.end_ms))));
            for (const [key, title] of [['original', 'Původní nahrávka'], ['clip', 'Výstřižek'], ['recording', 'Nahrávka']]) {
                const recording = detail.recordings[key];
                const reason = reasons[item.sources[key]?.state];
                if (!recording && !reason) continue;
                const line = node('div', 'vz2-plays-description');
                line.append(node('strong', '', title + (recording?.title ? ' · ' + recording.title : '')));
                if (recording?.summary) line.append(node('div', '', recording.summary));
                if (reason) line.append(node('div', '', reason));
                panel.append(line);
            }
            if (config.sourceChoice && item.range.start_ms != null)
                panel.append(node('strong', '', 'Poznámky (' + detail.notes.length + ')'));
            if (detail.notes.length) {
                const notes = node('ul');
                for (const note of detail.notes) {
                    const li = node('li', '', [M.time(note.time_ms), note.body].filter(Boolean).join(' · '));
                    if (note.note_text) li.append(node('div', '', note.note_text));
                    notes.append(li);
                }
                panel.append(notes);
            }
            if (!panel.childNodes.length) panel.append(node('div', '', 'Další informace nejsou k dispozici.'));
        }
        function updateDetail(id) {
            for (const group of groups.values()) {
                const row = group.rows.get(id);
                if (row && openDetails.has(id)) showDetail(id, row.panel);
            }
        }
        async function loadDetail(id) {
            if (details.get(id)?.pending) return;
            const controller = new AbortController();
            const entry = { pending: true, controller };
            details.set(id, entry);
            updateDetail(id);
            try {
                const load = config.loadDetail || ((key, args) => request(config.endpoint, args.context, key, args.signal));
                const payload = await load(id, { context, signal: controller.signal });
                if (details.get(id) !== entry || destroyed) return;
                if (payload?.version !== 1 || payload.context !== context || payload.item?.id !== id || !payload.detail) {
                    throw new Error('Neplatný detail');
                }
                if (config.acceptDetail && !config.acceptDetail(data, payload)) throw new Error('Změněná položka');
                details.set(id, { data: payload });
            } catch (error) {
                if (details.get(id) !== entry || destroyed) return;
                if (config.localPlayer && [403,404].includes(error.status)) {
                    const play = M.action(data, data.items[id], 'play');
                    if (play) root.Vz2PlaySource.invalidate(root.Vz2PlaySource.snapshot(play, context));
                }
                details.set(id, { error: true });
            }
            updateDetail(id);
        }

        function makeRow(item, managed = false) {
            const full = item.kind === 'rehearsal_recording';
            const row = node('li', 'vz2-plays-row');
            row.dataset.item = item.id;
            row.classList.toggle('is-full', full);
            row.classList.toggle('is-unavailable', !item.available);
            const line = node('div', 'vz2-plays-line');
            const panel = node('div', 'vz2-plays-detail');
            panel.id = prefix + 'detail-' + item.id;
            panel.hidden = !openDetails.has(item.id);
            row.append(line, panel);

            const primary = M.main(data, item, context, config.primaryAction);
            const local = config.localPlayer;
            const inspect = (local || config.inspectUnavailable && !item.available) && item.has_detail && item.actions.detail?.allowed;
            let toggle;
            const main = (config.onAction && primary) || inspect ? button('', event => {
                if (!local && event.target.closest('.vz2-plays-badge')) return;
                if (local) toggle?.click();
                else if (inspect) toggle.click();
                else if (primary.name !== 'add_to_playlist' || !addedItems.has(item.id)) config.onAction(primary);
            }, 'vz2-plays-main') : node('div', 'vz2-plays-main');
            const dotHost = node('span', 'vz2-plays-dot-host');
            const dot = node('span', 'device-audio-dot');
            dot.setAttribute('role', 'img');
            dotHost.append(dot);
            const copy = node('span', 'vz2-plays-copy');
            const top = node('span', 'vz2-plays-top');
            const tech = M.technical(item);
            if (full) {
                const mark = node('span', '', '♫');
                mark.setAttribute('aria-hidden', 'true');
                top.append(mark, node('span', 'vz2-plays-label', tech || 'Celá nahrávka zkoušky'));
            } else {
                top.append(currentView() === 'song'
                    ? badge(item.rehearsal_title || 'Bez zkoušky', null, item.rehearsal_id ? 'rehearsal' : 'neutral')
                    : badge(item.song_title || 'Nepřiřazeno', item.song_id, item.song_id ? 'song' : 'neutral'));
                const label = node('span', 'vz2-plays-label', item.label || '…');
                if (!item.label) label.title = 'Bez popisku';
                top.append(label);
            }
            copy.append(top);
            const technical = node('small', 'vz2-plays-technical', tech);
            if (!full) copy.append(technical);
            config.describeRow?.(copy, item);
            main.append(dotHost, copy);
            const title = [item.song_title, item.rehearsal_title, item.label, item.technical.file_name].filter(Boolean).join(' · ');
            if (main.tagName === 'BUTTON') {
                attr(main, 'aria-label', (inspect ? 'Detail nahrávky' : (actionLabels[primary.name] || primary.name)) + ' · ' + title);
            }
            let updateAdded;
            if (primary?.name === 'add_to_playlist' && config.onAction) {
                const plus = node('span', 'vz2-plays-plus');
                plus.setAttribute('aria-hidden', 'true');
                main.append(plus);
                updateAdded = () => {
                    const added = addedItems.has(item.id);
                    attr(main, 'aria-disabled', added);
                    attr(main, 'aria-label', (added ? 'Přidáno do playlistu' : actionLabels.add_to_playlist) + ' · ' + title);
                    plus.textContent = added ? '✓' : '+';
                };
                updateAdded();
            }
            line.append(main);
            const preferred = M.action(data, item, 'play');
            const selectedSource = local?.snapshot();
            const selectedOriginal = selectedSource?.id === item.id && selectedSource.source.name === 'open_original';
            const original = (config.sourceChoice || selectedOriginal) && preferred?.rule.source === 'clip' && M.action(data, item, 'open_original');
            let preview = preferred, binding, unwatch;
            const sourceActions = [];
            if (local && preview) {
                const play = button('Přehrát · ' + title, () => {}, 'vz2-plays-icon vz2-local-play', '▶');
                line.prepend(play);
                const bind = payload => {
                    binding?.remove();
                    unwatch?.();
                    preview = payload;
                    binding = local.bindRow(payload, row, play, title);
                    bindings.set(dot, binding);
                    unwatch = watchFile(payload.file, dot);
                    if (original) {
                        technical.textContent = payload === original
                            ? 'Originál · ' + M.technical({technical:{...payload.source, source:'original', file_name:payload.file.display_name}})
                            : 'Výstřižek · ' + tech;
                    }
                };
                const current = original && local.snapshot();
                bind(current && current.id === item.id && current.source.name === 'open_original' ? original : preferred);
                if (original) {
                    const switchSource = payload => {
                        bind(payload.name === 'open_original' ? original : preferred);
                        local.play(preview).catch(error => config.onError?.(error.message));
                    };
                    sourceActions.push({name:'open_original', label:'Přehrát úsek originálu', onAction:switchSource},
                        {name:'play', label:'Přehrát výstřižek', onAction:switchSource});
                }
                if (config.sourceChoice && (original || preferred.rule.source === 'original')) {
                    sourceActions.push({name:'open_original', label:'Přejít na začátek úseku', onAction:() => {
                        const payload = original || preferred;
                        const state = local.snapshot();
                        if (state?.id === item.id && state.source.sourceKey === 'original' && state.phase === 'playing') {
                            local.seek(0);
                        } else {
                            if (preview !== payload) bind(payload);
                            local.openAt(payload, payload.source.start_ms);
                        }
                    }});
                }
                const open = button('Otevřít v editoru', () => local.transfer(preview), 'vz2-plays-icon vz2-local-open', '↗');
                if (!managed) line.append(open);
                const share = root.Vz2Share;
                if (!managed && share?.available && context === 'recordings') line.append(share.button(() => {
                    const snapshot = local.snapshot();
                    const fields = share.physical(preview.source.recording_id,preview.file,preview.rule.source,preview.item.play_id);
                    const target = {...fields,view:'audio',...config.shareContext?.()};
                    const at = snapshot?.id === item.id && snapshot.source.sourceKey === preview.rule.source
                        ? snapshot.position_ms : preview.source.start_ms ?? 0;
                    share.present([
                        {label:item.play_id ? 'Zahrání' : 'Nahrávka',target:{...target,target:item.play_id ? 'play' : 'recording'}},
                        {label:'Aktuální čas',target:{...target,target:'time',time_ms:at}}
                    ]);
                }));
            } else unwatch = watchFile(primary?.file?.url ? primary.file : preview?.file, dot);
            if (local) line.onclick = event => { if (event.target === line) toggle?.click(); };

            if ((!full || inspect) && item.has_detail && item.actions.detail?.allowed) {
                toggle = button('Podrobnosti nahrávky', () => {
                    const open = !openDetails.has(item.id);
                    if (open) openDetails.add(item.id); else openDetails.delete(item.id);
                    panel.hidden = !open;
                    attr(toggle, 'aria-expanded', open);
                    if (inspect) attr(main, 'aria-expanded', open);
                    if (!config.compactActions) toggle.textContent = open ? '⌃' : '⌄';
                    if (open) {
                        showDetail(item.id, panel);
                        if (!details.has(item.id)) loadDetail(item.id);
                    }
                }, 'vz2-plays-icon', '⌄');
                attr(toggle, 'aria-controls', panel.id);
                attr(toggle, 'aria-expanded', !panel.hidden);
                line.append(toggle);
                if (inspect) {
                    attr(main, 'aria-controls', panel.id);
                    attr(main, 'aria-expanded', !panel.hidden);
                }
                toggle.textContent = panel.hidden ? '⌄' : '⌃';
                if (!panel.hidden) showDetail(item.id, panel);
            }
            const menuActions = managed ? [] : [...sourceActions, ...(config.menuActions || [])];
            if (local && preferred?.rule.source === 'clip') menuActions.unshift({
                name:'open_original', label:'Otevřít originál v editoru', onAction:p => local.transfer(p)
            });
            const actions = menuActions.map(spec => {
                const payload = M.action(data, item, spec.name);
                if ((!payload && item.actions[spec.name]?.possible && !item.actions[spec.name].permitted) ||
                    (payload && spec.permitted?.(payload) === false)) return {spec, locked:true};
                if (!payload || (!spec.onAction && !config.onAction) || spec.visible?.(payload) === false) return null;
                return { spec, payload };
            }).filter(Boolean);
            if (actions.length) {
                const pop = node('div', 'vz2-plays-menu');
                pop.id = prefix + 'actions-' + item.id;
                pop.hidden = true;
                const trigger = button('Akce nahrávky', () => {
                    const reopen = menu?.trigger !== trigger;
                    closeMenu();
                    if (reopen) {
                        if (!pop.firstElementChild || actions.some(({spec}) => typeof spec.label === 'function')) {
                            pop.replaceChildren();
                            for (const { spec, payload, locked } of actions) {
                                if (locked) {
                                    pop.append(root.Vz2Controls.locked(typeof spec.label === 'string' ? spec.label : actionLabels[spec.name] || spec.name));
                                    continue;
                                }
                                const title = typeof spec.label === 'function' ? spec.label(payload, dotHost.dataset.deviceSource) : spec.label;
                                const download = payload.rule.scope === 'clip_file' ? 'Stáhnout výstřižek' : 'Stáhnout celý soubor';
                                const label = title || (spec.name === 'download' ? download : actionLabels[spec.name] || spec.name);
                                pop.append(button([spec.icon, label].filter(Boolean).join(' '), () => {
                                    closeMenu(true);
                                    (spec.onAction || config.onAction)(payload);
                                }));
                            }
                        }
                        pop.hidden = false;
                        attr(trigger, 'aria-expanded', true);
                        menu = { trigger, panel: pop };
                        pop.firstElementChild.focus();
                    }
                }, 'vz2-plays-icon', '⋮');
                attr(trigger, 'aria-expanded', false);
                attr(trigger, 'aria-controls', pop.id);
                line.append(trigger, pop);
            }
            if (config.compactActions && !managed) {
                const controls = [...line.querySelectorAll(':scope > button.vz2-plays-icon:not(.vz2-local-play), :scope > .vz2-share-button')];
                if (controls.length) {
                    const strip = node('div', 'row-tools');
                    for (const control of controls) {
                        if (!control.matches('.vz2-share-button')) {
                            control.textContent = '';
                            control.classList.add('row-action', control === toggle ? 'action-detail' :
                                control.matches('.vz2-local-open') ? 'action-arrow' : 'action-more');
                        }
                        strip.append(control);
                    }
                    const more = button('Možnosti nahrávky', () => {
                        const opening = compact !== more;
                        closeMenu(); closeCompact();
                        if (opening) { compact = more; attr(more, 'aria-expanded', true); }
                    }, 'row-action compact-toggle action-more', '⋮');
                    more.textContent = '';
                    attr(more, 'aria-expanded', false);
                    line.append(more, strip);
                }
            }
            return { row, panel, unwatch:() => unwatch(), get binding() { return binding; }, updateAdded };
        }

        function orderChildren(parent, children) {
            if (!parent.firstElementChild && children.length) {
                const fragment = document.createDocumentFragment();
                for (const child of children) fragment.append(child);
                parent.append(fragment);
                return;
            }
            let next = parent.firstElementChild;
            for (const child of children) {
                if (child === next) next = next.nextElementSibling;
                else parent.insertBefore(child, next);
            }
        }
        function removeRow(group, id) {
            const row = group.rows.get(id);
            if (row.row.contains(menu?.trigger)) closeMenu();
            row.binding?.remove();
            row.unwatch();
            row.row.remove();
            group.rows.delete(id);
        }
        function removeGroup(id) {
            const group = groups.get(id);
            for (const key of group.rows.keys()) removeRow(group, key);
            group.section?.remove();
            groups.delete(id);
        }
        function makeGroup(group, flat) {
            const section = node('section', 'vz2-plays-group');
            const ul = node('ul', 'vz2-plays-rows');
            ul.id = prefix + group.id;
            let toggle;
            if (!flat) {
                const heading = node('h3');
                toggle = button(group.title, () => {
                    if (M.normalize(query)) return;
                    const set = expanded[currentView()];
                    if (set.has(group.id)) set.delete(group.id); else set.add(group.id);
                    render();
                }, 'vz2-plays-group-toggle');
                attr(toggle, 'aria-label', group.title);
                attr(toggle, 'aria-controls', ul.id);
                heading.append(toggle);
                section.append(heading);
            }
            section.append(ul);
            return { section, toggle, ul, rows: new Map() };
        }
        function render(linkId) {
            revealed = linkId;
            if (!data) return;
            const flat = !config.grouped;
            const searching = Boolean(M.normalize(query));
            let model = M.groups(data, index, { ...pref, query, view: currentView(),
                prependFull: !!config.onFullRecordings }, config.restrict);
            let hasOriginals = false;
            // The index owns the file cards. Apply the same filters without creating a second player.
            if (config.onFullRecordings && config.fixedView === 'song') {
                const full = model[0]?.fullRecordings ? model.shift().item_ids : [];
                hasOriginals = full.length > 0;
                config.onFullRecordings(data, full, searching || pref.availableOnly || pref.songs.length > 0);
            }
            if (flat && model.length) model = [{ id: 'flat', item_ids: model.flatMap(group => group.item_ids) }];
            // A physical deep link must remain reachable even with saved filters.
            if (revealed && data.items[revealed] && (!config.restrict || config.restrict(data.items[revealed]))
                && !model.some(group => group.item_ids.includes(revealed)))
                model.unshift({id:'target', title:'Nahrávka z odkazu', item_ids:[revealed]});
            // External file rows keep the same player bindings, detail cache and filters.
            const slots = config.fileSlots?.(data, model, searching || pref.availableOnly, revealed);
            if (slots) {
                for (const group of model) group.item_ids = group.item_ids.filter(id => !slots.has(id));
                model = model.filter(group => group.item_ids.length);
                hasOriginals ||= slots.size > 0;
            }
            const wanted = new Set(model.map(group => group.id));
            if (slots) {
                wanted.add('external');
                if (!groups.has('external')) groups.set('external', {rows:new Map()});
                const external = groups.get('external');
                for (const id of external.rows.keys()) if (!slots.get(id)) removeRow(external,id);
                for (const [id, host] of slots) {
                    if (!host || !data.items[id]) continue;
                    if (!external.rows.has(id)) external.rows.set(id, makeRow(data.items[id], true));
                    const {row} = external.rows.get(id);
                    if (row.parentNode !== host) host.append(row);
                }
            }
            for (const id of groups.keys()) if (!wanted.has(id)) removeGroup(id);
            const sections = [];
            for (const group of model) {
                let current = groups.get(group.id);
                if (!current) {
                    current = makeGroup(group, flat);
                    groups.set(group.id, current);
                    list.append(current.section);
                }
                const toggled = expanded[currentView()].has(group.id);
                const open = !current.toggle || searching || group.item_ids.includes(revealed) || (config.expandGroups ? !toggled : toggled);
                if (current.toggle) {
                    attr(current.toggle, 'aria-expanded', open);
                    attr(current.toggle, 'aria-disabled', searching);
                }
                current.ul.hidden = !open;
                const visible = open ? group.item_ids : [];
                const ids = new Set(visible);
                for (const id of current.rows.keys()) if (!ids.has(id)) removeRow(current, id);
                const rows = [];
                for (const id of visible) {
                    if (!current.rows.has(id)) current.rows.set(id, makeRow(data.items[id]));
                    rows.push(current.rows.get(id).row);
                }
                orderChildren(current.ul, rows);
                sections.push(current.section);
            }
            orderChildren(list, sections);
            list.dataset.empty = model.length || hasOriginals ? '' : Object.keys(data.items).length ? 'filtered' : 'empty';
            if (!notice.hasAttribute('data-loading') && !notice.hasAttribute('data-error')) {
                status(!list.dataset.empty ? '' : list.dataset.empty === 'empty' ? 'Zatím tu nejsou žádné nahrávky.'
                    : 'Žádné nahrávky neodpovídají výběru.');
            }
        }
        function clearDetails() {
            for (const entry of details.values()) entry.controller?.abort();
            details.clear();
            openDetails.clear();
        }
        function clearGroups() {
            closeMenu();
            closeCompact();
            for (const id of groups.keys()) removeGroup(id);
        }
        function setData(payload) {
            if (destroyed) return;
            if (payload?.version !== 1 || payload.context !== context || !payload.items || !payload.files
                || !Array.isArray(payload.groups?.song) || !Array.isArray(payload.groups?.rehearsal)
                || !Array.isArray(payload.songs)) throw new TypeError('Neplatný seznam nahrávek');
            listRequest?.abort();
            listRequest = null;
            delete notice.dataset.loading;
            delete notice.dataset.error;
            clearDetails();
            clearGroups();
            config.localPlayer?.reconcile(payload);
            data = payload;
            index = M.searchIndex(data);
            const selectedCount = pref.songs.length;
            pref = M.preferences(pref, config, data.songs);
            if (pref.songs.length !== selectedCount) save();
            for (const mode of ['song', 'rehearsal']) {
                const ids = new Set(data.groups[mode].map(group => group.id));
                for (const id of expanded[mode]) if (!ids.has(id)) expanded[mode].delete(id);
            }
            buildToolbar();
            render(revealed);
            config.onData?.(payload);
        }
        let loading;
        function reload() {
            const task = loading = loadProjection();
            task.finally(() => { if (loading === task) loading = null; });
            return task;
        }
        async function loadProjection() {
            if (destroyed) return;
            listRequest?.abort();
            const controller = new AbortController();
            listRequest = controller;
            delete notice.dataset.error;
            notice.dataset.loading = '';
            status(data ? 'Aktualizuji nahrávky…' : 'Načítám nahrávky…');
            try {
                const load = config.loadList || ((args) => request(config.endpoint, args.context, null, args.signal));
                const payload = await load({ context, signal: controller.signal });
                if (listRequest === controller && !destroyed) setData(payload);
            } catch (error) {
                if (listRequest !== controller || destroyed) return;
                config.onLoadError?.(error);
                listRequest = null;
                delete notice.dataset.loading;
                notice.dataset.error = '';
                status(data ? 'Aktualizace se nezdařila. Zobrazuji poslední načtený seznam.'
                    : 'Nahrávky se nepodařilo načíst. Server může být dočasně nedostupný.', reload);
            }
        }
        function configure(changes) {
            if (destroyed) return;
            const previous = config;
            const next = { ...options, ...changes };
            delete next.data;
            const nextContext = next.context || 'recordings';
            if (!Object.prototype.hasOwnProperty.call(M.contexts, nextContext)) throw new TypeError('Neplatný kontext nahrávky');
            const changedContext = nextContext !== context;
            const changedLoader = previous && (next.loadList !== previous.loadList
                || (next.endpoint ?? 'php/ajax/vz2_plays.php') !== previous.endpoint);
            const oldKey = previous && getKey();
            // Keep explicit host overrides separate from values derived from a context.
            const defaults = M.contexts[nextContext];
            if (previous && (changedContext || previous.localPlayer !== next.localPlayer)) previous.localPlayer?.close();
            config = { ...next, context: nextContext, preferenceKey: next.preferenceKey ?? nextContext,
                endpoint: next.endpoint ?? 'php/ajax/vz2_plays.php',
                grouped: next.grouped ?? defaults.grouped, availableOnly: next.availableOnly ?? defaults.availableOnly,
                controls: next.controls ?? (nextContext === 'matrix' ? { songs: false, available: false, search: false } : {}) };
            options = next;
            context = nextContext;
            if (changedContext || changedLoader) {
                listRequest?.abort();
                listRequest = null;
                delete notice.dataset.loading;
                delete notice.dataset.error;
                status('');
                clearDetails();
                if (changedContext) {
                    data = null;
                    expanded.song.clear();
                    expanded.rehearsal.clear();
                    query = '';
                }
            } else if (previous && config.loadDetail !== previous.loadDetail) {
                clearDetails();
            }
            if (changedContext || oldKey !== getKey()) {
                pref = M.preferences(readPreferences() ?? {view:config.initialView}, config, data?.songs);
                query = '';
            }
            if (config.controls?.songs === false) pref.songs = [];
            clearGroups();
            if (Object.prototype.hasOwnProperty.call(changes, 'data') && changes.data) setData(changes.data);
            else {
                buildToolbar();
                if (data) render();
                if ((!data || changedLoader) && config.autoLoad !== false) void reload();
            }
        }
        function destroy() {
            if (destroyed) return;
            destroyed = true;
            config.localPlayer?.destroy();
            listRequest?.abort();
            clearDetails();
            clearGroups();
            document.removeEventListener('click', clickOutside);
            shell.removeEventListener('keydown', escape);
            shell.remove();
        }
        configure(options);
        function reveal(id, refreshRow = false) {
            if (!data?.items[id] || config.restrict && !config.restrict(data.items[id])) return;
            const group = data.groups[currentView()].find(g => g.item_ids.includes(id));
            if (group) {
                if (config.expandGroups) expanded[currentView()].delete(group.id);
                else expanded[currentView()].add(group.id);
            }
            expanded[currentView()].delete('target');
            if (refreshRow) for (const group of groups.values()) if (group.rows.has(id)) removeRow(group,id);
            render(id);
            for (const value of groups.values()) {
                const row = value.rows.get(id);
                if (row) return row.row;
            }
        }
        return { reload, render:() => render(), ready:() => loading || reload(), setData, configure, reveal,
            sharePayload(id,source) {
                const item = data?.items[id];
                if (!item || config.restrict && !config.restrict(item)) return null;
                return ['play','open_original'].map(name=>M.action(data,item,name)).find(action=>action?.rule.source===source);
            }, setRestriction: restrict => {
            if (destroyed) return;
            options.restrict = config.restrict = restrict;
            render();
        },
            setAddedItems(ids) {
                if (destroyed) return;
                const previous = addedItems;
                addedItems = new Set(ids);
                for (const group of groups.values()) {
                    for (const [id, row] of group.rows) {
                        if (previous.has(id) !== addedItems.has(id)) row.updateAdded?.();
                    }
                }
            },
            refreshAvailability() {
                if (destroyed) return;
                for (const watch of watches.values()) watch.stop?.();
                // Recreate subscriptions without replacing visible rows.
                for (const watch of watches.values()) watch.resubscribe?.();
            }, destroy };
    }
    root.Vz2PlaysList = { create };
})(window);
