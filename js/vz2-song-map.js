(function () {
    'use strict';
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    const button = (label, run, cls) => { const b = make('button', label, cls); b.type = 'button'; b.addEventListener('click', run); return b; };
    let current, serial = 0;
    // A snapshot survives song navigation in this tab only. Never put a foreign reference in a map.
    let copiedScore;
    const { Draft, newRhythmBar, meterFor, label, collectDetails, serialize, hasHits, meterMismatch } = window.Vz2SongMapModel;
    const Detail = window.Vz2BarDetail;
    const live = ctx => current === ctx;
    function modal(title) {
        const dialog = make('dialog', undefined, 'vz2-content-dialog song-map-dialog');
        dialog.setAttribute('aria-label', title);
        const header = make('div', undefined, 'dialog-header');
        const close = button('×', () => {
            if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
        }, 'modal-close');
        close.setAttribute('aria-label', 'Zavřít ' + title); header.append(make('h2', title), close); dialog.append(header);
        document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove());
        return dialog;
    }
    function ask(text, title = 'Potvrzení', yes = 'Potvrdit', no = 'Zrušit') {
        return new Promise(resolve => {
            const dialog = modal(title), actions = make('div', undefined, 'toolbar');
            const finish = value => { dialog.close(); resolve(value); };
            const stay = button(no, () => finish(false));
            actions.append(stay, button(yes, () => finish(true))); dialog.append(make('p', text), actions);
            dialog.addEventListener('cancel', e => { e.preventDefault(); finish(false); }); dialog.showModal(); stay.focus();
        });
    }
    async function sectionName(ctx, section) {
        const name = await new Promise(resolve => {
            const dialog = modal(section ? 'Přejmenovat sekci' : 'Nová sekce'), form = make('form');
            const input = make('input'); input.maxLength = 200; input.required = true; input.value = section?.name || '';
            const field = make('label', 'Název sekce'); field.append(input);
            if (!section) {
                const select = make('select'); select.setAttribute('aria-label', 'Vybrat sekci');
                ['', 'Intro', 'Sloka', 'Refrén', 'Bridge', 'Sólo', 'Outro', 'Jiná'].forEach(value => {
                    const option = make('option', value || 'Zvolte sekci'); option.value = value; select.append(option);
                });
                select.addEventListener('change', () => { input.value = select.value === 'Jiná' ? '' : select.value; input.focus(); }); form.append(select);
            }
            const submit = make('button', section ? 'Přejmenovat' : 'Vytvořit sekci'); submit.type = 'submit';
            form.append(field, submit); dialog.append(form);
            const finish = value => { dialog.close(); resolve(value); };
            form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) finish(input.value.trim()); });
            dialog.addEventListener('cancel', e => { e.preventDefault(); finish(null); }); dialog.showModal(); input.focus();
        });
        if (!name || !live(ctx)) return;
        let sectionId;
        try {
            if (section) ctx.draft.rename(section.id, name);
            else sectionId = ctx.draft.addSection(name);
        } catch (error) { ctx.noticeLevel = 'error'; ctx.notice = error.message; }
        render(ctx);
        if (sectionId) focusSectionAction(ctx, sectionId, 'new', false);
    }
    async function api(query, fields) {
        const response = await fetch('php/ajax/vz2_content.php' + (fields ? '' : '?' + new URLSearchParams(query)), {
            method: fields ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
            headers: fields ? { 'Content-Type': 'application/json', 'X-CSRF-Token': window.VZ2.csrf } : {},
            body: fields ? JSON.stringify(fields) : undefined
        });
        let data; try { data = await response.json(); } catch (_) { throw new Error('Server nevrátil platnou odpověď.'); }
        if (!response.ok || !data.ok) { const e = new Error(data.error || 'Operace selhala.'); e.status = response.status; throw e; }
        return data;
    }
    const templates = {
        list: () => api({action:'beat_templates'}),
        read: id => api({action:'beat_templates', id}),
        save(name, rows, previous) {
            window.Vz2SongMapModel.validateTemplateRows(rows);
            return api(null, {action:'beat_template_save', id:previous?.id, revision:previous?.revision ?? 0,
                name, body:JSON.stringify({version:1, rows})});
        }
    };
    const Score = window.Vz2BeatScore;
    const colorKey = window.VZ2.cachePrefix + window.VZ2.userId + ':song-map:shared-colors';
    let showShared = true;
    try { showShared = localStorage.getItem(colorKey) !== '0'; } catch (_) { /* Keep the in-memory default. */ }

    const viewPreference = { size: 28, spacing: 0 };
    try {
        const saved = JSON.parse(localStorage.getItem('vz2-song-map-display'));
        if (Number.isInteger(saved?.size)) viewPreference.size = Math.min(72, Math.max(16, saved.size));
        if (Number.isInteger(saved?.spacing)) viewPreference.spacing = Math.min(4, Math.max(0, saved.spacing));
    } catch (_) { /* Session-only preferences. */ }

    function updateDisplay(ctx) {
        ctx.view.style.setProperty('--song-map-icon-size', viewPreference.size + 'px');
        ctx.view.style.setProperty('--song-map-spacing', viewPreference.spacing / 4);
        const cell = ctx.view.querySelector('.song-map-bar');
        const maxSize = Math.min(72, cell?.clientWidth ? Math.floor(cell.clientWidth) : 72);
        const size = Math.min(viewPreference.size, maxSize);
        ctx.displayButtons.forEach((control, index) => {
            control.disabled = ctx.busy || [size <= 16, size >= maxSize,
                viewPreference.spacing === 0, viewPreference.spacing === 4][index];
        });
    }

    function positionMenu(ctx) {
        const rect = ctx.menuButton.getBoundingClientRect();
        ctx.menu.style.top = rect.bottom + 5 + 'px';
        ctx.menu.style.right = Math.max(8, innerWidth - rect.right) + 'px';
        ctx.menu.style.maxHeight = Math.max(44, innerHeight - rect.bottom - 13) + 'px';
    }

    function menuIsOpen(ctx) {
        const menu = ctx?.menu;
        return !!menu && (ctx.nativeMenu ? menu.matches(':popover-open') : menu.hasAttribute('data-menu-open'));
    }

    function closeMenu(ctx) {
        if (!menuIsOpen(ctx)) return;
        if (ctx.nativeMenu) ctx.menu.hidePopover();
        else {
            ctx.menu.removeAttribute('data-menu-open');
            ctx.menuButton.setAttribute('aria-expanded', 'false');
        }
    }

    function layoutActions(ctx) {
        if (!ctx.menu?.isConnected) return;
        const header = ctx.actions.parentElement;
        const style = getComputedStyle(header);
        const siblingWidth = [...header.children].filter(child => child !== ctx.actions && child.getClientRects().length)
            .reduce((sum, child) => sum + Math.max(child.scrollWidth, child.getBoundingClientRect().width), 0);
        const available = header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - siblingWidth - 16;
        const inline = innerWidth >= 768 && available >= ctx.menuWidth;
        if (inline && ctx.menu.hasAttribute('popover')) {
            closeMenu(ctx);
            ctx.menu.removeAttribute('popover');
        } else if (!inline) {
            ctx.menu.setAttribute('popover', 'auto');
            if (menuIsOpen(ctx)) positionMenu(ctx);
        }
        ctx.menuButton.hidden = inline;
        updateDisplay(ctx);
    }

    const editModes = [
        ['edit', 'Úprava detailu taktů', 'Detail taktů'],
        ['passages', 'Úprava pasáží'],
        ['listen', 'Zápis poslechem']
    ];
    function changeMode(ctx, mode) {
        ctx.mode = mode;
        ctx.copy = null;
        ctx.passageSelection = null;
        ctx.transfer = null;
        render(ctx);
        ctx.host.querySelector(mode === 'map' ? '[data-start-edit]' : '[data-edit-mode="' + mode + '"]')?.focus({ preventScroll: true });
    }
    const Model = window.Vz2SongMapModel;
    const describe = m => Score.meterKey(m) + ' (' + m.groups.join('+') + ')';
    function chooseScope() {
        const answer = window.prompt('Detail je sdílený i mimo výběr. Zadejte 1 pro osamostatnění výběru, 2 pro změnu všech propojených taktů, nebo Zrušit.');
        return answer === '1' ? 'detach' : answer === '2' ? 'all' : null;
    }
    const confirmMeter = count => window.confirm('Změna metra zasáhne zápis, údery nebo značky. Počet měněných taktů: ' + count + '. Pokračovat?');
    function meterDialog(ctx, selection) {
        const dialog = modal('Metrum'), draft = ctx.draft;
        dialog.classList.add('song-map-meter-dialog');
        const scope = make('select'), key = make('input'), groups = make('input'), presets = make('select');
        const section = selection?.section, bars = section?.bars || selection?.bars;
        scope.add(new Option('Vyberte rozsah…', ''));
        scope.add(new Option('Výchozí pro skladbu', 'default'));
        if (section) {
            scope.add(new Option('Výchozí pro sekci ' + section.name, 'section'));
            scope.add(new Option('Sekce přebírá výchozí metrum skladby', 'inherit'));
        }
        if (bars?.length) scope.add(new Option(section ? 'Všechny takty sekce' : 'Vybrané takty (' + bars.length + ')', 'selection'));
        if (draft.barCount) scope.add(new Option('Všechny takty skladby', 'song'));
        presets.add(new Option('Vlastní…', ''));
        for (const value of Object.keys(Model.presets)) presets.add(new Option(value, value));
        const show = m => {
            key.value = Score.meterKey(m);
            presets.value = Model.presets[key.value] ? key.value : '';
            groups.value = m.groups.join('+');
        };
        scope.onchange = () => {
            show(scope.value === 'selection' ? bars[0].meter : scope.value === 'section' && section.defaultMeter || draft.map.defaultMeter);
            key.disabled = groups.disabled = presets.disabled = scope.value === 'inherit';
        };
        scope.onchange();
        presets.onchange = () => {
            if (presets.value) show(Model.customMeter(presets.value));
            else key.select();
        };
        key.oninput = () => { groups.value = ''; presets.value = ''; };
        groups.placeholder = 'Automaticky';
        dialog.append(make('p', 'Výchozí metrum platí pro nové takty včetně zápisu poslechem. Pro změnu sekce nebo úseku nejprve vyberte záhlaví nebo krajní takty v Úpravě pasáží.'));
        for (const [text, field] of [['Rozsah', scope], ['Rychlá volba', presets], ['Metrum (např. 11/8)', key], ['Členění (např. 3+3+3+2)', groups]]) {
            const label = make('label', text + ' ');
            field.setAttribute('data-native-select', '');
            label.append(field);
            dialog.append(label);
        }
        const message = make('p');
        message.setAttribute('role','alert');
        dialog.append(message, button('Použít metrum', () => {
            try {
                if (!scope.value) throw Error('Vyberte rozsah změny.');
                const meter = scope.value === 'inherit' ? null : Model.customMeter(key.value.trim(), groups.value.trim() || null);
                if (['default','section','inherit'].includes(scope.value)) draft.setDefault(scope.value === 'default' ? null : section, meter);
                else {
                    const targets = scope.value === 'song' ? draft.sections.flatMap(s => s.bars) : bars;
                    if (!draft.changeMeter(targets.map(b => b.id), meter, chooseScope, confirmMeter)) return;
                }
                dialog.close();
                render(ctx);
            } catch (e) { message.textContent = e.message; }
        }));
        dialog.showModal();
    }
    function startEdit(ctx) {
        ctx.draft.create();
        if (ctx.response.can_write_v4) {
            try {
                const key = ctx.collection.song_meters?.[0] || '4/4';
                ctx.draft.upgrade(Model.customMeter(key), (number, bar, score, uses) => {
                    const list = uses.slice(0, 8).map(u => u.number + '. ' + describe(u.bar.meter)).join(', ');
                    const answer = window.prompt('Takt ' + number + ' a detail mají různá metra. Volba platí pro všechna použití (' +
                        uses.length + '): ' + list + (uses.length > 8 ? '…' : '') + '.\n1 = metrum detailu ' + describe(score) +
                        '\n2 = metrum taktu ' + describe(bar) + '\nNebo zadejte společné metrum (např. 8/8). Zrušit ponechá původní verzi.');
                    if (!answer || answer === '1' || answer === '2') return answer && (answer === '1' ? 'detail' : 'bar');
                    return Model.customMeter(answer.trim());
                });
            } catch (e) {
                ctx.noticeLevel = 'error';
                ctx.notice = e.message;
                render(ctx);
                return;
            }
        }
        changeMode(ctx, 'edit');
    }
    async function finishEdit(ctx) {
        if (ctx.draft.dirty) {
            const choice = await unsavedChoice('Tabelatura obsahuje neuložené změny.');
            if (!live(ctx) || choice === 'stay') return;
            if (choice === 'save' && !await saveMap(ctx)) return;
        }
        if (!live(ctx)) return;
        if (ctx.draft.dirty || !ctx.response.version) {
            ctx.draft.reset(ctx.response.version?.body ?? null);
            ctx.notice = '';
        }
        changeMode(ctx, 'map');
    }
    function editControls(ctx) {
        const tools = make('div', undefined, 'song-map-edit-controls');
        if (ctx.mode === 'map') {
            const edit = button('Edit', () => startEdit(ctx));
            edit.dataset.startEdit = '';
            tools.append(edit);
            return tools;
        }
        const modes = make('div', undefined, 'song-map-edit-modes');
        modes.setAttribute('role', 'group');
        modes.setAttribute('aria-label', 'Režim úprav tabelatury');
        for (const [mode, title, caption] of editModes) {
            const control = button(caption || title, () => changeMode(ctx, mode));
            control.dataset.editMode = mode;
            control.title = title;
            control.setAttribute('aria-label', title);
            control.setAttribute('aria-pressed', String(ctx.mode === mode));
            modes.append(control);
        }
        const actions = make('div', undefined, 'song-map-edit-actions');
        const undo = button('Zpět', () => {
            ctx.draft.undo();
            ctx.copy = null;
            ctx.passageSelection = null;
            ctx.transfer = null;
            ctx.scrollToEnd = ctx.mode === 'listen';
            render(ctx);
            const next = ctx.host.querySelector('.song-map-undo:not(:disabled)') ||
                ctx.host.querySelector('.song-map-edit-modes [aria-pressed="true"]');
            next?.focus({ preventScroll: true });
        }, 'song-map-undo');
        undo.disabled = !ctx.draft.history.length;
        const save = button('Uložit', () => saveMap(ctx));
        save.setAttribute('aria-label', 'Uložit tabelaturu');
        save.disabled = !ctx.draft.dirty;
        const state = make('span', ctx.draft.dirty ? 'Neuloženo' : 'Uloženo', 'song-map-save-state');
        state.dataset.dirty = String(ctx.draft.dirty);
        actions.append(undo, save, button('Hotovo', () => finishEdit(ctx)), state);
        tools.append(modes, actions);
        return tools;
    }
    function emptyMapPrompt(ctx) {
        const text = ctx.mode === 'listen'
            ? 'Pusť skladbu a během poslechu klepej na tlačítka odpovídající taktům.'
            : ctx.mode === 'edit' ? 'První takt přidáte v Úpravě pasáží nebo v Zápisu poslechem.'
            : 'Tabelatura zatím neobsahuje žádné takty.';
        return make('p', text, 'song-map-empty muted');
    }

    function renderActions(ctx) {
        const { draft } = ctx;
        const menu = make('div', undefined, 'song-map-actions');
        ctx.nativeMenu = typeof menu.showPopover === 'function' && typeof menu.hidePopover === 'function'
            && window.CSS?.supports?.('selector(:popover-open)');
        const menuButton = button('⋯', () => {
            if (ctx.nativeMenu) {
                if (!menuIsOpen(ctx)) positionMenu(ctx);
                return;
            }
            if (menuIsOpen(ctx)) closeMenu(ctx);
            else {
                positionMenu(ctx);
                menu.setAttribute('data-menu-open', '');
                menuButton.setAttribute('aria-expanded', 'true');
            }
        }, 'song-map-menu-button');
        menuButton.setAttribute('aria-label', 'Nabídka tabelatury');
        menuButton.setAttribute('aria-expanded', 'false');
        menu.id = 'song-map-actions-menu';
        menu.setAttribute('popover', 'auto');
        menuButton.setAttribute('aria-controls', menu.id);
        if (ctx.nativeMenu) {
            menuButton.setAttribute('popovertarget', menu.id);
            menu.addEventListener('beforetoggle', event => menuButton.setAttribute('aria-expanded', String(event.newState === 'open')));
            menu.addEventListener('toggle', () => menuButton.setAttribute('aria-expanded', String(menuIsOpen(ctx))));
        } else menu.setAttribute('data-menu-fallback', '');
        ctx.menu = menu;
        ctx.menuButton = menuButton;

        if (ctx.response.document) {
            const versions = button('Historie', () => {
                closeMenu(ctx);
                history(ctx);
            });
            versions.setAttribute('aria-label', 'Historie tabelatury');
            menu.append(versions);
        }
        if (ctx.conflict) menu.append(button('Porovnat aktuální verzi', () => {
            closeMenu(ctx);
            compare(ctx);
        }));
        const details = collectDetails(draft.sections, draft.map.details);
        if (details.size) menu.append(button('Výpis detailů', () => {
            closeMenu(ctx);
            detailList(ctx, details);
        }));

        if (draft.map.details?.length) {
            const colors = button('Barvy sdílených detailů', () => {
                showShared = !showShared;
                try { localStorage.setItem(colorKey, showShared ? '1' : '0'); } catch (_) { /* Session only. */ }
                colors.setAttribute('aria-pressed', String(showShared));
                ctx.view.toggleAttribute('data-shared-colors', showShared);
            });
            colors.setAttribute('aria-pressed', String(showShared));
            menu.append(colors);
        }
        ctx.displayButtons = [];
        for (const [key, title, step] of [['size', 'Velikost ikon', 4], ['spacing', 'Rozestup ikon', 1]]) {
            const group = make('div', undefined, 'song-map-display-controls');
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', title);
            group.append(make('span', title));
            for (const direction of [-1, 1]) {
                const label = (direction < 0 ? 'Zmenšit ' : 'Zvětšit ') + title.toLowerCase();
                const control = button(direction < 0 ? '−' : '+', () => {
                    const cell = ctx.view.querySelector('.song-map-bar');
                    const size = cell?.clientWidth ? Math.min(viewPreference.size, Math.floor(cell.clientWidth)) : viewPreference.size;
                    if (key === 'size') viewPreference.size = Math.max(16, Math.min(72, size + direction * step));
                    else viewPreference.spacing += direction;
                    try { localStorage.setItem('vz2-song-map-display', JSON.stringify(viewPreference)); }
                    catch (_) { /* Session-only preferences. */ }
                    updateDisplay(ctx);
                });
                control.setAttribute('aria-label', label);
                control.title = label;
                ctx.displayButtons.push(control);
                group.append(control);
            }
            menu.append(group);
        }
        const measure = menu.cloneNode(true);
        measure.removeAttribute('id');
        measure.removeAttribute('popover');
        measure.classList.add('song-map-actions-measure');
        measure.inert = true;
        ctx.actions.append(menuButton, menu, measure);
        ctx.menuWidth = measure.getBoundingClientRect().width;
        measure.remove();
        layoutActions(ctx);
    }

    function readSnapshot(response, host) {
        try {
            if (response.map_error) throw new Error(response.map_error);
            return new Draft(response.version?.body ?? null);
        } catch (error) {
            host.replaceChildren(make('p', 'Tuto verzi lze pouze číst. ' + error.message),
                make('pre', response.version.body, 'content-preview'));
            return null;
        }
    }
    function frameColors(ctx) {
        if (!ctx.draft.map?.details) return new Map();
        const key = colorKey + ':' + ctx.collection.id;
        const clean = !ctx.preview && !ctx.draft.dirty;
        const revision = ctx.response.document?.current_revision;
        if (clean && ctx.savedColors && revision === ctx.colorRevision) {
            // Discarding a draft or undoing its last edit restores the saved assignments.
            ctx.colors = new Map(ctx.savedColors);
        } else if (!ctx.colors) {
            try { ctx.colors = new Map(JSON.parse(localStorage.getItem(key))); }
            catch (_) { ctx.colors = new Map(); }
        }
        const shared = window.Vz2SongMapModel.sharedColors(ctx.draft.map, ctx.colors);
        // A newly shared score earlier in the catalog can otherwise claim an
        // existing color on reload. History and unsaved edits stay local to the view.
        if (clean && revision !== ctx.colorRevision) {
            ctx.savedColors = shared;
            ctx.colorRevision = revision;
            try { localStorage.setItem(key, JSON.stringify([...shared])); } catch (_) { /* Session only. */ }
        }
        return shared;
    }
    function render(ctx) {
        syncWarning();
        const draft = ctx.draft, map = draft.map;
        const saved = JSON.parse(draft.saved);
        // V1 retains its saved-text marker. V2 follows the current draft, including undo.
        const savedTexts = new Set((saved?.sections || []).flatMap(section => section.bars
            .filter(bar => Detail.hasDetail(bar.detail)).map(bar => bar.id)));
        const scores = new Set((map?.details || []).filter(hasHits).map(score => score.id));
        const shared = frameColors(ctx);
        const previousScroll = ctx.host.querySelector('.song-map-scroll')?.scrollTop || 0;
        ctx.host.replaceChildren(); ctx.actions.replaceChildren();
        const controls = make('div', undefined, 'song-map-controls');
        if (!ctx.preview) {
            if (!ctx.feedback) ctx.feedback = make('p');
            window.Vz2Notices.show(ctx.feedback, ctx.notice, ctx.noticeLevel, ctx.host);
        }
        if (ctx.response.map_read_only) ctx.host.append(make('p', ctx.response.map_read_only, 'muted'));
        if (!ctx.preview) ctx.host.append(ctx.response.can_edit ? editControls(ctx) : window.Vz2Controls.locked('Edit'));
        if (!map) {
            ctx.host.append(make('p', 'Tato skladba zatím nemá tabelaturu.', 'muted'));
            return;
        }
        const selection = ctx.mode === 'passages' ? passageSelection(ctx) : null;
        const activeSelection = ctx.transfer?.source || selection;
        const selectedBars = new Set((activeSelection?.bars || []).map(bar => bar.id));
        if (ctx.mode === 'passages') passageTools(ctx, controls, selection);
        if (ctx.mode === 'listen') palette(ctx, controls);
        if (ctx.copy) {
            const tools = make('div', undefined, 'song-map-passage-tools');
            const apply = button('Použít detail na vybrané takty', () => applyCopy(ctx));
            apply.disabled = !ctx.copy.targets.size;
            const hint = ctx.copy.imported ? 'Nová nezávislá kopie ze skladby „' + ctx.copy.imported.title + '“. '
                : ctx.copy.score ? 'Vybrané takty budou sdílet tentýž detail. ' : '';
            tools.append(make('span', hint + 'Vyberte cílové takty (' + ctx.copy.targets.size + ')'), apply,
                button('Ukončit kopírování', () => { ctx.copy = null; render(ctx); }));
            if (ctx.copy.score) tools.append(make('span', 'Takty s původním textem V1 se nepřepisují.'));
            controls.append(tools);
        } else if (ctx.mode === 'edit' && ctx.response.can_edit_v2 && copiedScore &&
            copiedScore.source !== String(ctx.collection.id)) {
            const tools = make('div', undefined, 'song-map-passage-tools');
            tools.append(make('span', 'Detail ze skladby „' + copiedScore.title + '“'),
                button('Vložit nezávislou kopii', () => {
                    ctx.copy = { imported: copiedScore, score: copiedScore.score, targets: new Set() };
                    render(ctx);
                }),
                button('Zahodit kopii', () => { copiedScore = null; render(ctx); }));
            controls.append(tools);
        }
        const scroll = make('div', undefined, 'song-map-scroll');
        const view = make('div', undefined, 'song-map'); view.dataset.mode = ctx.mode;
        view.toggleAttribute('data-shared-colors', showShared);
        if (!map.sections.length || (ctx.mode !== 'passages' && !draft.barCount)) view.append(emptyMapPrompt(ctx));
        let number = 0;
        map.sections.forEach(section => {
            const block = make('section', undefined, 'song-map-section'); block.dataset.sectionId = section.id;
            const header = make('div', undefined, 'song-map-section-header');
            const title = make('h3', ctx.mode === 'passages' ? undefined : section.name);
            if (ctx.mode === 'passages') {
                const select = button(section.name, () => selectPassage(ctx, section), 'song-map-select-passage');
                select.setAttribute('aria-pressed', String(activeSelection?.section === section));
                title.append(select);
            }
            header.append(title);
            if (ctx.mode === 'passages' && !ctx.transfer) sectionActions(ctx, section, header);
            block.append(header);
            for (let i = 0; i < section.bars.length; i += 8) {
                const row = make('div', undefined, 'song-map-row');
                section.bars.slice(i, i + 8).forEach(bar => {
                    const cell = button('', () => {
                        if (ctx.mode === 'map' || ctx.mode === 'listen') return detail(ctx, bar);
                        if (ctx.mode === 'passages') return selectPassage(ctx, section, bar);
                        if (!ctx.copy) return openBarEditor(ctx, section, { barId: bar.id, trigger: cell });
                        if (bar.id !== ctx.copy.source) {
                            const targets = ctx.copy.targets;
                            if (targets.has(bar.id)) targets.delete(bar.id); else targets.add(bar.id);
                        }
                        render(ctx);
                        focusBar(ctx, bar.id);
                    }, 'song-map-bar');
                    if (ctx.copy) {
                        cell.disabled = ctx.copy.score
                            ? (typeof bar.detail === 'string' ? bar.detail !== '' : !ctx.copy.imported && bar.detail.ref === ctx.copy.score.id)
                            : typeof bar.detail !== 'string';
                    }
                    cell.append(window.Vz2SongMapSvg.render(bar));
                    cell.dataset.barId = bar.id; cell.dataset.base = bar.base || '';
                    cell.setAttribute('aria-label', 'Takt ' + (++number) + ': ' + label(bar)); cell.title = label(bar);
                    if (ctx.mode === 'edit' || ctx.mode === 'passages') {
                        cell.append(make('small', String(number), 'song-map-number'));
                        if (ctx.mode === 'passages') cell.setAttribute('aria-pressed', String(selectedBars.has(bar.id)));
                        else if (ctx.copy) cell.setAttribute('aria-pressed', String(ctx.copy.targets.has(bar.id)));
                    }
                    const ref = bar.detail.ref;
                    if (ref) cell.dataset.v2 = '';
                    if (ref ? scores.has(ref) : savedTexts.has(bar.id)) cell.classList.add('has-detail');
                    if (shared.has(ref)) {
                        cell.dataset.shared = ref;
                        cell.style.setProperty('--shared-color', shared.get(ref));
                    }
                    row.append(cell);
                });
                block.append(row);
            }
            view.append(block);
        });
        scroll.append(view);
        if (controls.childElementCount) ctx.host.append(controls);
        ctx.host.append(scroll);
        ctx.view = view;
        if (ctx.preview) {
            view.style.setProperty('--song-map-icon-size', viewPreference.size + 'px');
            view.style.setProperty('--song-map-spacing', viewPreference.spacing / 4);
        } else renderActions(ctx);
        scroll.scrollTop = ctx.scrollToEnd ? scroll.scrollHeight : previousScroll;
        ctx.scrollToEnd = false;
        [...ctx.host.querySelectorAll('button'), ...ctx.actions.querySelectorAll('button')].forEach(control => { if (ctx.busy) control.disabled = true; });
    }
    function focusSectionAction(ctx, sectionId, action, preventScroll = true) {
        ctx.host.querySelector('[data-section-id="' + sectionId + '"] [data-add="' + action + '"]')?.focus({ preventScroll });
    }
    function focusBar(ctx, id, preventScroll = true) {
        ctx.host.querySelector('[data-bar-id="' + id + '"]')?.focus({ preventScroll });
    }
    // Whole-bar copies carry the original meter, even when replacing an existing target.
    function barCopyWarning(draft, bars, targets = []) {
        if (!draft.map.details?.length) return '';
        const scores = new Map(draft.map.details.map(item => [item.id, item]));
        const mismatch = bars.some((bar, i) => {
            const score = scores.get(bar.detail.ref);
            return score && (meterMismatch(bar, score) || (targets[i] && meterMismatch(targets[i], score)));
        });
        if (!mismatch) return '';
        return 'Metrum detailu se liší od metra taktu. Kopie převezme celý zdrojový takt včetně jeho metra. ' +
            'Metrum sdíleného detailu se nezmění.';
    }
    function sectionActions(ctx, section, host) {
        const toolbar = make('div', undefined, 'song-map-section-actions');
        const last = section.bars.at(-1);
        const repeat = button('Přidat stejný takt', async () => {
            const warning = barCopyWarning(ctx.draft, [last]);
            if (warning && !await ask(warning, 'Odlišné metrum', 'Přidat takt')) return;
            if (!live(ctx)) return;
            if (!ctx.draft.copyBar(last.id, section.id, section.bars.length)) {
                ctx.noticeLevel = 'error';
                ctx.notice = 'Kopie by překročila limit Tabelatury (1 MiB nebo 8 192 taktů).';
            }
            render(ctx);
            focusSectionAction(ctx, section.id, 'repeat');
        });
        repeat.disabled = !last || ctx.draft.barCount >= 8192;
        repeat.dataset.add = 'repeat';
        const add = button('Přidat nový takt', () => openBarEditor(ctx, section, { trigger: add }));
        add.disabled = ctx.draft.barCount >= 8192;
        add.dataset.add = 'new';
        toolbar.append(add, repeat);
        host.append(toolbar);
    }
    function openBarEditor(ctx, section, { barId, trigger }) {
        if (ctx.editor || ctx.busy || !live(ctx)) return;
        const found = barId && ctx.draft.find(barId);
        const anchor = section.bars.at(-1);
        const unified = ctx.draft.map.schema_version === 4;
        const bar = found?.bar || newRhythmBar('hihat', section.defaultMeter || ctx.draft.map.defaultMeter || anchor?.meter || meterFor('4/4'));
        ctx.editor = window.Vz2SongMapEditor.open({
            onChange:syncWarning,
            unified, allowV2: ctx.response.can_edit_v2 === true,
            hasSavedText: () => ctx.draft.hasSavedText(bar), templateStore: templates,
            score: ctx.draft.scoreFor(bar),
            usage: typeof bar.detail === 'string' ? 0 : ctx.draft.usage(bar.detail.ref),
            bar, title: found ? 'Upravit takt' : 'Přidat takt',
            submitLabel: found ? 'Použít' : 'Přidat takt',
            copyDetail: found && (external => {
                const score = ctx.draft.scoreFor(ctx.draft.find(barId).bar);
                if (external && score) {
                    copiedScore = { source: String(ctx.collection.id), title: ctx.collection.title, score: structuredClone(score) };
                    ctx.noticeLevel = 'info';
                    ctx.notice = 'Detail zkopírován. V této kartě otevřete jinou skladbu a v režimu Edit zvolte Vložit nezávislou kopii.';
                } else ctx.copy = { source: barId, score, targets: new Set() };
                render(ctx);
                focusBar(ctx, barId);
            }),
            onSubmit: (value, score, scope) => {
                if (found && unified && Model.signature(bar.meter) !== Model.signature(value.meter)) {
                    const edit = { bar:value, score, scope };
                    if (!ctx.draft.changeMeter([barId], value.meter, chooseScope, confirmMeter, edit)) return false;
                    return barId;
                }
                if (found) { ctx.draft.replaceBar(barId, value, score, scope); return barId; }
                return ctx.draft.insertBar(section.id, section.bars.length, value, score);
            },
            onClose: result => {
                ctx.editor = null; syncWarning();
                if (!result) { trigger?.focus({ preventScroll: true }); return; }
                render(ctx);
                if (trigger?.dataset.add === 'new') focusSectionAction(ctx, section.id, 'new');
                else focusBar(ctx, result);
            }
        });
    }
    function passageSelection(ctx) {
        const selection = ctx.passageSelection;
        if (!selection) return null;
        if (selection.sectionId) {
            const section = ctx.draft.sections.find(item => item.id === selection.sectionId);
            return section ? { section } : null;
        }
        const bars = ctx.draft.range(selection.first, selection.last || selection.first);
        return bars.length ? { bars } : null;
    }
    function focusPassage(ctx, sectionId) {
        ctx.host.querySelector('[data-section-id="' + sectionId + '"] .song-map-select-passage')?.focus({ preventScroll: true });
    }
    function selectPassage(ctx, section, bar) {
        if (ctx.transfer) {
            return pasteDialog(ctx, section, ctx.transfer.source.section ? null : bar);
        }
        if (!bar) ctx.passageSelection = { sectionId: section.id };
        else if (ctx.passageSelection?.first && !ctx.passageSelection.last) ctx.passageSelection.last = bar.id;
        else ctx.passageSelection = { first: bar.id };
        render(ctx);
        if (bar) focusBar(ctx, bar.id);
        else focusPassage(ctx, section.id);
    }
    function passageTools(ctx, host, selection) {
        const tools = make('div', undefined, 'song-map-passage-tools');
        const clear = () => {
            ctx.passageSelection = null;
            ctx.transfer = null;
            render(ctx);
        };
        if (ctx.transfer) {
            const target = ctx.transfer.source.section ? 'cílovou pasáž' : 'cílový takt nebo záhlaví pasáže';
            tools.append(make('span', 'Vyberte ' + target + '.'), button('Zrušit výběr', clear));
            host.append(tools);
            return;
        }

        const add = button('+ Sekce', () => sectionName(ctx));
        add.disabled = ctx.draft.sections.length >= 200;
        tools.append(add);
        if (ctx.draft.map.schema_version === 4) tools.append(button('Metrum', () => meterDialog(ctx, selection)));
        if (!selection) {
            if (ctx.draft.barCount) tools.append(make('span', 'Vyberte krajní takty úseku nebo záhlaví pasáže.'));
            host.append(tools);
            return;
        }

        const { section, bars } = selection;
        const begin = move => {
            ctx.transfer = { source: selection, move };
            render(ctx);
            if (section) focusPassage(ctx, section.id);
            else focusBar(ctx, bars[0].id);
        };
        const describe = section ? section.name : 'Vybrané takty: ' + bars.length;
        const duplicate = button('Duplikovat za výběr', async () => {
            const warning = barCopyWarning(ctx.draft, section ? section.bars : bars);
            if (warning && !await ask(warning, 'Odlišné metrum', 'Duplikovat')) return;
            if (!live(ctx)) return;
            if (section) ctx.draft.placeSection(section, section, 'after');
            else {
                const last = bars.at(-1);
                const target = ctx.draft.find(last.id);
                ctx.draft.placeBars(bars, target.section.id, last.id, 'after');
            }
            clear();
        });
        duplicate.disabled = ctx.draft.copyLimit(selection) < 1;
        tools.append(make('span', describe), button('Kopírovat', () => begin(false)), button('Přesunout', () => begin(true)), duplicate,
            button('Smazat', async () => {
                const question = section ? 'Smazat pasáž „' + section.name + '“ včetně jejích taktů?' : 'Smazat vybrané takty (' + bars.length + ')?';
                if (!await ask(question, 'Smazat výběr', 'Smazat') || !live(ctx)) return;
                if (section) ctx.draft.removeSection(section.id);
                else ctx.draft.removeRange(bars);
                clear();
            }));
        if (section) {
            const index = ctx.draft.sections.indexOf(section);
            tools.append(button('Přejmenovat', () => sectionName(ctx, section)));
            for (const [direction, title] of [[-1, 'Sloučit s předchozí'], [1, 'Sloučit s následující']]) {
                if (ctx.draft.sections[index + direction]) tools.append(button(title, () => {
                    ctx.draft.mergeSections(section, direction);
                    clear();
                }));
            }
        } else if (bars.length === 1 && ctx.draft.find(bars[0].id).index > 0) {
            const split = button('Rozdělit pasáž', () => {
                ctx.draft.splitSection(bars[0].id);
                clear();
                focusBar(ctx, bars[0].id);
            });
            split.disabled = ctx.draft.sections.length >= 200;
            tools.append(split);
        }
        tools.append(button('Zrušit výběr', clear));
        host.append(tools);
    }
    function pasteDialog(ctx, section, bar) {
        const { source, move } = ctx.transfer;
        const dialog = modal(move ? 'Přesunout výběr' : 'Vložit kopii');
        const tools = make('div', undefined, 'song-map-passage-tools');
        const error = make('p', '', 'error');
        error.setAttribute('role', 'alert');
        const limit = ctx.draft.copyLimit(source, section);
        if (!move && !limit) error.textContent = 'Další kopie se nevejde do limitu Tabelatury (1 MiB, 8 192 taktů nebo 200 pasáží).';
        const place = async (placement, count = 1) => {
            if (!move) {
                let targets = [];
                if (placement === 'into') {
                    const bars = ctx.draft.sections.flatMap(item => item.bars);
                    targets = source.section ? section.bars : bars.slice(bars.indexOf(bar));
                }
                const warning = barCopyWarning(ctx.draft, source.section ? source.section.bars : source.bars, targets);
                if (warning && !await ask(warning, 'Odlišné metrum', 'Vložit kopii')) return;
                if (!live(ctx) || !dialog.open) return;
            }
            const options = { move, count };
            const done = source.section
                ? ctx.draft.placeSection(source.section, section, placement, options)
                : ctx.draft.placeBars(source.bars, section.id, bar?.id, placement, options);
            if (!done) {
                error.textContent = placement === 'into'
                    ? 'Do tohoto cíle se celý výběr nevejde.'
                    : 'Výběr se na toto místo nevejde nebo je cíl součástí výběru.';
                return;
            }
            dialog.close();
            ctx.transfer = null;
            ctx.passageSelection = null;
            render(ctx);
            if (ctx.draft.selected && !source.section) focusBar(ctx, ctx.draft.selected, false);
            else focusPassage(ctx, section.id);
        };

        const placements = bar || source.section ? [['before', 'mezi'], ['after', 'za']] : [['after', 'na konec pasáže']];
        for (const [placement, title] of placements) {
            const control = button((move ? 'Přesunout ' : 'Vložit ') + title, () => place(placement));
            control.disabled = !move && limit < 1;
            tools.append(control);
        }
        if (!move && (bar || source.section)) {
            const replace = button('Vložit do', () => place('into'));
            if (source.section) {
                replace.disabled = source.section === section ||
                    ctx.draft.barCount - section.bars.length + source.section.bars.length > 8192;
            } else {
                replace.disabled = ctx.draft.range(bar.id, ctx.draft.sections.flatMap(item => item.bars).at(-1).id).length < source.bars.length;
            }
            tools.append(replace);
        }
        if (!move && limit > 0) tools.append(button('Vložit opakovaně', () => {
            const form = make('form', undefined, 'song-map-repeat-form');
            const position = make('select');
            for (const [value, title] of placements) position.add(new Option('Vložit ' + title, value));
            position.setAttribute('aria-label', 'Místo vložení');
            const count = make('input');
            Object.assign(count, { type: 'number', min: '1', max: String(limit), value: String(Math.min(2, limit)), required: true });
            const field = make('label', 'Počet kopií'); field.append(count);
            const submit = make('button', 'Vložit kopie'); submit.type = 'submit';
            form.append(position, field, submit);
            form.addEventListener('submit', event => { event.preventDefault(); place(position.value, Number(count.value)); });
            tools.replaceChildren(form);
            count.select();
        }));
        dialog.append(make('p', bar ? 'Cílový takt · ' + section.name : section.name), tools, error);
        dialog.showModal();
    }
    function detailList(ctx, details) {
        const dialog = modal('Výpis detailů skladby');
        const tools = make('div', undefined, 'toolbar');
        const status = make('p', '', 'muted');
        status.setAttribute('role', 'status');
        async function download(unique) {
            try {
                const revision = ctx.draft.dirty ? null : ctx.response.document?.current_revision;
                const file = Score.detailExport(ctx.draft.map, ctx.collection.title, revision, unique);
                const mb = file.size / (1024 * 1024);
                if (mb > 8 && !await ask('Soubor má přibližně ' + Math.ceil(mb) + ' MiB.' +
                    (unique ? '' : ' Pro menší soubor zvolte unikátní detaily.'),
                    'Velký soubor TXT', 'Stáhnout')) return;
                const link = make('a');
                link.download = file.filename;
                link.href = URL.createObjectURL(new Blob(file.parts, { type: 'text/plain;charset=utf-8' }));
                try { link.click(); }
                finally { setTimeout(() => URL.revokeObjectURL(link.href), 60000); }
                status.textContent = file.filename;
            } catch (error) {
                status.textContent = 'Export se nezdařil. ' + error.message;
            }
        }
        tools.append(button('TXT · unikátní detaily', () => download(true)),
            button('TXT · všechny výskyty', () => download(false)));
        // Ask before laying out the notation, rather than forcing a fixed column count.
        const form = make('form', undefined, 'song-map-detail-layout-form');
        const countLabel = make('label', 'Počet taktů na řádek');
        const columns = make('select');
        columns.setAttribute('data-native-select', '');
        columns.setAttribute('aria-label', 'Počet taktů na řádek');
        for (let count = 1; count <= 8; count++) columns.add(new Option(String(count), String(count)));
        columns.value = innerWidth >= 900 ? '2' : '1';
        countLabel.append(columns);
        const submit = make('button', 'Zobrazit výpis');
        submit.type = 'submit';
        const actions = make('div', undefined, 'toolbar');
        actions.append(button('Zrušit', () => dialog.close()), submit);
        form.append(countLabel, actions);
        dialog.append(form);
        form.addEventListener('submit', event => {
            event.preventDefault();
            if (!live(ctx)) { dialog.close(); return; }
            const perRow = Number(columns.value);
            if (!Number.isInteger(perRow) || perRow < 1 || perRow > 8) return;
            form.remove();
            dialog.classList.add('song-map-detail-list-dialog');
            const total = [...details.values()].reduce((sum, occurrences) => sum + occurrences.length, 0);
            const summary = make('details', undefined, 'song-map-detail-summary');
            summary.open = true;
            summary.append(make('summary', 'Použití detailů · ' + details.size + ' skupin · ' + total + ' výskytů'));
            const uses = make('div', undefined, 'song-map-detail-uses');
            const grid = make('div', undefined, 'song-map-detail-list');
            grid.style.setProperty('--details-per-row', perRow);
            const read = Score.listReader(ctx.draft.map.details);
            let serial = 0;
            for (const [text, occurrences] of details) {
                const key = 'D' + (++serial);
                const links = make('div', undefined, 'song-map-detail-use');
                links.append(make('strong', key));
                for (const { id, number, section } of occurrences) {
                    links.append(button(section + ' · takt ' + number, () => { dialog.close(); focusBar(ctx, id, false); }));
                }
                uses.append(links);
                const item = make('article', undefined, 'song-map-detail-item');
                item.append(make('h3', key));
                item.append(typeof text === 'string' ? make('pre', text, 'content-preview') : read(text.id));
                grid.append(item);
            }
            summary.append(uses);
            dialog.append(tools, status, summary, grid);
            summary.querySelector('summary').focus();
        });
        ctx.detailDialog = dialog;
        dialog.addEventListener('close', () => { if (ctx.detailDialog === dialog) ctx.detailDialog = null; });
        dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
        dialog.showModal();
        columns.focus();
    }
    function palette(ctx, host) {
        const palette = make('div', undefined, 'song-map-palette song-map-palette-listen');
        palette.setAttribute('role', 'group');
        palette.setAttribute('aria-label', 'Zápis taktů poslechem');
        for (const [base, name, suffix] of [['hihat', 'hi-hat', 'HH'], ['ride', 'ride', 'RD']]) {
            for (const newSection of [true, false]) {
                const code = newSection ? 'NEW+' + suffix : suffix;
                const label = newSection ? '+ nová pasáž a takt ' + name : 'Takt ' + name;
                const control = button(label, () => {
                    try {
                        if (!ctx.draft.recordBar(base, newSection ? 'Pasáž' : null)) return;
                        ctx.scrollToEnd = true;
                    } catch (error) { ctx.noticeLevel = 'error'; ctx.notice = error.message; }
                    render(ctx);
                    ctx.host.querySelector('[data-type="' + code + '"]')?.focus({ preventScroll: true });
                });
                control.dataset.type = code;
                control.disabled = ctx.draft.barCount >= 8192 || (newSection && ctx.draft.sections.length >= 200);
                control.prepend(window.Vz2SongMapSvg.render({ kind: 'rhythm', base, meter: null, marks: [] }));
                palette.append(control);
            }
        }
        host.append(palette);
    }
    function fields(ctx, action) {
        return { action, kind: 'song_map', song_map_schema: ctx.response.can_write_v4 ? 4 : 3, collection_id: Number(ctx.collection.id), document_id: ctx.response.document?.id ?? null, current_revision: ctx.response.document?.current_revision ?? 0 };
    }
    async function write(ctx, fields) {
        if (ctx.busy || !live(ctx)) return false;
        ctx.noticeLevel = 'info';
        ctx.busy = true; ctx.notice = 'Ukládám tabelaturu…'; render(ctx);
        try {
            const response = await api(null, fields);
            if (!live(ctx)) return false;
            ctx.draft.reset(response.version.body); ctx.response = response; ctx.conflict = false; ctx.copy = null; ctx.transfer = null; ctx.passageSelection = null;
            const used = ctx.draft.sections.flatMap(s => s.bars.map(b => b.meter || ctx.draft.scoreFor(b)?.meter));
            window.Vz2SongDetails?.updateMeters?.(ctx.collection.id, [...new Set(used.filter(Boolean).map(Score.meterKey))]);
            ctx.noticeLevel = 'success';
            ctx.notice = 'Tabelatura uložena · verze ' + response.document.current_revision;
            return true;
        } catch (e) {
            if (live(ctx)) { ctx.noticeLevel = 'error'; ctx.notice = e.message; ctx.conflict = e.status === 409; }
            return false;
        } finally { ctx.busy = false; if (live(ctx)) render(ctx); }
    }
    function saveMap(ctx) {
        try {
            return write(ctx, { ...fields(ctx, 'document_save'), body: serialize(ctx.draft.map) });
        } catch (error) {
            ctx.noticeLevel = 'error'; ctx.notice = error.message; render(ctx);
            return false;
        }
    }
    async function compare(ctx) {
        if (ctx.busy) return;
        try {
            const latest = await api({ action: 'document', kind: 'song_map', collection_id: ctx.collection.id });
            if (!live(ctx)) return;
            const dialog = modal('Porovnání Tabelatury');
            dialog.append(make('p', 'Rozpracovaná Tabelatura zůstává zachovaná. Aktuálně na serveru: verze ' + (latest.document?.current_revision || 0)));
            dialog.append(latest.version ? Score.mapPreview(latest.version.body) : make('p', 'Tabelatura zatím neexistuje.'));
            const newerSchema = latest.version && !latest.map_error && JSON.parse(latest.version.body).schema_version > ctx.draft.map?.schema_version;
            if (latest.can_edit && !newerSchema) dialog.append(button('Použít aktuální revizi pro další uložení', async () => {
                if (!await ask('Dalším uložením vytvoříte novou verzi ze své rozpracované Tabelatury nad touto serverovou verzí. Pokračovat?', 'Použít aktuální revizi', 'Použít revizi')) return;
                if (!live(ctx)) return;
                ctx.response = latest; ctx.conflict = false; ctx.noticeLevel = 'info'; ctx.notice = 'Zkontrolujte změny a použijte Uložit tabelaturu.'; dialog.close(); render(ctx);
            }));
            dialog.addEventListener('cancel', e => { e.preventDefault(); dialog.close(); }); dialog.showModal();
        } catch (e) { ctx.noticeLevel = 'error'; ctx.notice = e.message; render(ctx); }
    }
    function history(ctx) {
        if (ctx.busy) return;
        const dialog = modal('Historie tabelatury'), status = make('p', 'Načítám…'), list = make('div');
        const help = window.Vz2CardHelp?.createTrigger('document_history');
        if (help) dialog.querySelector('.modal-close').before(help);
        const older = button('Starší verze', () => load(before)); let before, loading = false; older.hidden = true;
        dialog.append(status, list, older); dialog.addEventListener('cancel', e => { e.preventDefault(); dialog.close(); }); dialog.showModal();
        async function load(cursor) {
            if (loading) return; loading = true; older.disabled = true;
            try {
                const result = await api({ action: 'history', kind: 'song_map', collection_id: ctx.collection.id, ...(cursor ? { before: cursor } : {}) });
                if (!dialog.isConnected) return;
                status.textContent = '';
                result.versions.forEach(version => {
                    const row = make('div', undefined, 'song-map-history-row');
                    row.append(make('span', 'Verze ' + version.revision + ' · ' + new Date(version.created_at).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague' }) + ' · ' + version.author + (Number(version.author_active) === 0 ? ' (neaktivní účet)' : '')),
                        button('Zobrazit', () => preview(version.revision))); list.append(row);
                });
                before = result.next_before; older.hidden = !before;
            } catch (e) { status.textContent = e.message; status.append(button('Zkusit znovu', () => load(cursor))); }
            finally { loading = false; older.disabled = false; }
        }
        async function preview(revision) {
            try {
                const result = await api({ action: 'document', kind: 'song_map', collection_id: ctx.collection.id, revision });
                if (!dialog.isConnected || !live(ctx)) return;
                const viewer = modal('Verze ' + revision), host = make('div'), actions = make('div', undefined, 'toolbar');
                viewer.append(actions, host);
                const draft = readSnapshot(result, host);
                if (draft) render({ ...ctx, host, actions, draft, colors: new Map(ctx.colors), response: result, mode: 'map', preview: true, notice: '', copy: null, transfer: null, passageSelection: null, conflict: false });
                if (!draft || !ctx.response.can_edit || !result.can_edit) viewer.append(window.Vz2Controls.locked('Obnovit tuto verzi'));
                else viewer.append(button('Obnovit tuto verzi', async () => {
                    if (!await ask('Obnovit verzi ' + revision + ' jako novou verzi Tabelatury?' + (ctx.draft.dirty ? ' Rozpracované změny se nahradí.' : ''), 'Obnovit Tabelaturu', 'Obnovit tuto verzi')) return;
                    viewer.close(); dialog.close(); await write(ctx, { ...fields(ctx, 'document_restore'), source_revision: Number(revision) });
                }));
                viewer.addEventListener('cancel', e => { e.preventDefault(); viewer.close(); }); viewer.showModal();
            } catch (e) { status.textContent = e.message; }
        }
        load();
    }
    const usageLabel = count => 'Sdílený detail · počet taktů ' + count;
    async function applyCopy(ctx) {
        const copy = ctx.copy;
        if (!copy?.targets.size) return;
        const targets = [...copy.targets];
        if (copy.score) {
            const meters = new Set();
            let replace = 0;
            for (const key of targets) {
                const bar = ctx.draft.find(key)?.bar;
                if (!bar) return;
                if (ctx.draft.map.schema_version === 4 && Model.signature(bar.meter) !== Model.signature(copy.score.meter)) {
                    window.alert('Před připojením sjednoťte metrum i členění cílových taktů na ' + describe(copy.score.meter) + '.');
                    return;
                }
                if (meterMismatch(bar, copy.score)) meters.add(Score.meterKey(bar.meter));
                if (typeof bar.detail !== 'string') replace++;
            }
            const warnings = [];
            if (meters.size) warnings.push('Metrum detailu ' + Score.meterKey(copy.score.meter) +
                ' se liší od metra cílových taktů (' + [...meters].join(', ') + '). Obě metra zůstanou beze změny.');
            if (replace) warnings.push('Počet nahrazovaných vazeb je ' + replace + '. Ostatní takty si své detaily ponechají.');
            if (warnings.length && !await ask(warnings.join(' '), 'Připojit detail', 'Připojit')) return;
        } else if (targets.some(key => ctx.draft.find(key)?.bar.detail) &&
            !await ask('Některé cílové takty už obsahují Detail. Přepsat jejich text?', 'Přepsat Detaily', 'Přepsat detaily')) return;
        if (!live(ctx) || ctx.copy !== copy) return;
        try {
            const done = copy.imported ? ctx.draft.importScore(copy.score, targets) : ctx.draft.copyDetail(copy.source, targets);
            if (!done) throw new Error('Detail nelze připojit k vybraným taktům.');
            ctx.copy = null;
            if (copy.imported) copiedScore = null;
        } catch (error) {
            ctx.noticeLevel = 'error';
            ctx.notice = error.message;
        }
        render(ctx);
    }
    function unsavedChoice(message) {
        return new Promise(resolve => {
            const dialog = modal('Ukončit úpravy'), actions = make('div', undefined, 'song-map-passage-tools');
            const finish = value => { dialog.close(); resolve(value); };
            const stay = button('Pokračovat v úpravách', () => finish('stay'));
            actions.append(stay, button('Zahodit změny', () => finish('discard')), button('Uložit a ukončit', () => finish('save')));
            dialog.append(make('p', message), actions);
            dialog.addEventListener('cancel', e => { e.preventDefault(); finish('stay'); });
            dialog.showModal(); stay.focus();
        });
    }
    function detail(ctx, bar) {
        if (ctx.detailDialog?.open) return;
        const dialog = modal('Detail taktu');
        dialog.classList.add('song-map-detail');
        const score = ctx.draft.scoreFor(bar);
        const usage = score && ctx.draft.usage(score.id);
        if (usage > 1) dialog.append(make('p', usageLabel(usage)));
        if (score) dialog.append(Score.reader(score));
        else {
            const text = make('textarea');
            Object.assign(text, { value: Detail.normalize(bar.detail), rows: 10, readOnly: true, wrap: 'off' });
            const field = make('label', 'Tabulatura / poznámka'); field.append(text);
            let fontSize = 16;
            const smaller = button('−', () => resize(-2)), bigger = button('+', () => resize(2));
            smaller.setAttribute('aria-label', 'Zmenšit písmo'); bigger.setAttribute('aria-label', 'Zvětšit písmo');
            function resize(delta) {
                fontSize = Math.max(12, Math.min(28, fontSize + delta));
                text.style.fontSize = fontSize + 'px';
                smaller.disabled = fontSize === 12;
                bigger.disabled = fontSize === 28;
            }
            for (const control of [smaller, bigger]) control.addEventListener('mousedown', event => event.preventDefault());
            const tools = make('div', undefined, 'song-map-detail-tools song-map-detail-font');
            tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', 'Velikost písma');
            tools.append(smaller, bigger);
            dialog.append(tools, field);
        }
        const actions = make('div', undefined, 'toolbar');
        actions.append(button('Zavřít', () => dialog.close()));
        dialog.append(actions);
        ctx.detailDialog = dialog;
        dialog.addEventListener('close', () => { if (ctx.detailDialog === dialog) ctx.detailDialog = null; });
        dialog.showModal();
    }
    const menuResize = new ResizeObserver(() => { if (current) layoutActions(current); });
    async function mount(collection) {
        if (current?.collection.id === collection?.id) return;
        const ticket = ++serial;
        const host = document.getElementById('song-map-content'), actions = document.getElementById('tablature-actions');
        menuResize.disconnect();
        current = null; syncWarning(); host.replaceChildren(); actions.replaceChildren();
        if (!collection || collection.kind !== 'song') { host.append(make('p', collection ? 'Tabelatura je dostupná u skladeb.' : 'Vyberte skladbu.', 'muted')); return; }
        const ctx = { collection, host, actions, draft: new Draft(), response: null, mode: 'map', copy: null, notice: '', busy: false }; current = ctx;
        menuResize.observe(actions.parentElement);
        menuResize.observe(host);
        host.append(make('p', 'Načítám tabelaturu…', 'muted'));
        try {
            ctx.response = await api({ action: 'document', collection_id: collection.id, kind: 'song_map' });
            if (ticket !== serial) return;
            const draft = readSnapshot(ctx.response, host);
            if (!draft) {
                ctx.response.can_edit = false;
                actions.append(button('Historie tabelatury', () => history(ctx)));
                return;
            }
            ctx.draft = draft; render(ctx);
        } catch (e) {
            if (ticket !== serial) return;
            host.replaceChildren();
            window.Vz2Notices.retry(make('p'), e.message, host, () => { current = null; mount(collection); });
        }
    }
    let leaving;
    async function canLeave(nextCollectionId) {
        const ctx = current;
        if (!ctx || (nextCollectionId !== undefined && String(nextCollectionId) === String(ctx.collection.id))) return true;
        if (ctx.busy || ctx.editor) return false;
        if (!ctx.draft.dirty) { ctx.detailDialog?.close(); return true; }
        if (leaving) return false;
        leaving = ask('Tabelatura obsahuje neuložené změny. Chcete je zahodit?', 'Neuložené změny', 'Zahodit změny', 'Zůstat');
        let discard; try { discard = await leaving; } finally { leaving = null; }
        if (!discard) return false;
        if (live(ctx)) {
            ctx.detailDialog?.close();
            ctx.draft.reset(ctx.response.version?.body ?? null);
            ctx.notice = '';
            changeMode(ctx, 'map');
        }
        return true;
    }
    async function reload() {
        const ctx = current;
        if (!ctx || !await canLeave() || !live(ctx)) return;
        current = null;
        await mount(ctx.collection);
    }
    document.addEventListener('click', event => {
        if (current?.nativeMenu || !menuIsOpen(current)) return;
        if (!current.menu.contains(event.target) && !current.menuButton.contains(event.target)) closeMenu(current);
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !menuIsOpen(current)) return;
        event.preventDefault();
        closeMenu(current);
        current.menuButton.focus({ preventScroll: true });
    }, true);
    function warn(e) {
        if (atRisk()) { e.preventDefault(); e.returnValue = ''; }
    }
    function atRisk() { return current?.draft.dirty || current?.editor?.dirty() || current?.busy; }
    function syncWarning() {
        if (atRisk()) window.addEventListener('beforeunload', warn);
        else window.removeEventListener('beforeunload', warn);
    }
    window.Vz2SongMap = { mount, canLeave, reload };
}());
