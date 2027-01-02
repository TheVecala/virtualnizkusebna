(function () {
    'use strict';
    const { meters, meterFor, label } = window.Vz2SongMapModel;
    const Model = window.Vz2SongMapModel;
    function meterOptions() {
        return options([...Object.keys(Model.presets).map(key => [key, key]), ['custom','Vlastní…']]);
    }
    function selectMeter(field, meter) {
        const key = window.Vz2BeatScore.meterKey(meter);
        if (![...field.options].some(o => o.value === key)) field.add(new Option(key, key));
        field.value = key;
    }
    function chosenMeter(field, current) {
        if (field.value !== 'custom') return Model.customMeter(field.value);
        const key = window.prompt('Metrum (například 11/8)', window.Vz2BeatScore.meterKey(current));
        if (key === null) return null;
        const preset = Model.customMeter(key.trim());
        const groups = window.prompt('Členění jednotek', preset.groups.join('+'));
        return groups === null ? null : Model.customMeter(key.trim(), groups);
    }
    const Svg = window.Vz2SongMapSvg;
    const Detail = window.Vz2BarDetail;

    function make(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function button(text, action) {
        const node = make('button', text);
        node.type = 'button';
        node.addEventListener('click', action);
        return node;
    }

    function field(title, control) {
        const node = make('label', title);
        control.setAttribute('aria-label', title);
        node.append(control);
        return node;
    }

    function options(values) {
        const select = make('select');
        select.setAttribute('data-native-select', '');
        for (const [value, text] of values) select.add(new Option(text, value));
        return select;
    }

    function keyboard(keys, select) {
        for (const symbol of Detail.strokes) {
            const key = button(symbol.glyph, () => {
                select(symbol);
                for (const item of keys.children) item.setAttribute('aria-pressed', String(item === key));
            });
            key.title = symbol.title;
            key.setAttribute('aria-label', symbol.glyph + ' · ' + symbol.title);
            key.setAttribute('aria-pressed', String(symbol === Detail.strokes[0]));
            keys.append(key);
        }
    }

    function showGrid(viewport, actions, keys, changed) {
        const dialog = make('dialog', undefined, 'beat-editor');
        dialog.dataset.theme = 'dark';
        dialog.setAttribute('aria-label', 'Detail taktu');
        dialog.append(viewport, actions, keys);
        document.body.append(dialog);
        let locked = false;
        dialog.addEventListener('close', () => {
            if (locked) screen.orientation.unlock();
            dialog.remove();
            changed?.();
        }, { once:true });
        dialog.showModal();
        // Keep the landscape CSS fallback while the lock is pending or unavailable.
        if (matchMedia('(pointer: coarse)').matches && screen.orientation?.lock) {
            Promise.resolve().then(() => screen.orientation.lock('landscape')).then(() => {
                if (dialog.open) locked = true;
                else screen.orientation.unlock();
            }).catch(() => {});
        }
        return dialog;
    }

    function rowHandle(header, index, edit, move) {
        header.setAttribute('aria-label', 'Upravit řádek ' + (index + 1) + ' · ' + header.textContent);
        let start, target, dragged = false, frame;
        header.addEventListener('click', event => {
            if (!dragged || !event.detail) edit(index, header);
        });
        header.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0) return;
            dragged = false;
            start = { x: event.clientX, y: event.clientY };
            header.setPointerCapture(event.pointerId);
        });
        function locate(x, y) {
            // Use the row axis of the landscape score even in the rotated fallback.
            const viewport = header.closest('.beat-viewport');
            const bounds = viewport.getBoundingClientRect();
            const rotated = getComputedStyle(viewport).getPropertyValue('--beat-rotated').trim() === '1';
            const offset = rotated ? bounds.right - x : y - bounds.top;
            const bottom = viewport.clientHeight - 23;
            const rect = header.getBoundingClientRect();
            const hovered = document.elementFromPoint(rotated ? x : rect.left + rect.width / 2,
                rotated ? rect.top + rect.height / 2 : y)?.closest('.beat-name');
            if (hovered !== target) {
                target?.classList.remove('beat-drop');
                target = hovered;
                target?.classList.add('beat-drop');
            }
            if (offset >= 0 && offset < bottom && (offset < 20 || offset > bottom - 20)) {
                frame = requestAnimationFrame(() => {
                    const previous = viewport.scrollTop;
                    viewport.scrollTop += offset < 20 ? -6 : 6;
                    if (viewport.scrollTop !== previous) locate(x, y);
                });
            }
        }
        header.addEventListener('pointermove', event => {
            if (!start || !event.isPrimary) return;
            if (!dragged && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
            dragged = true;
            header.classList.add('beat-dragging');
            cancelAnimationFrame(frame);
            locate(event.clientX, event.clientY);
        });
        function finish(event) {
            if (!event.isPrimary || !start) return;
            cancelAnimationFrame(frame);
            if (event.type === 'pointerup' && dragged) {
                locate(event.clientX, event.clientY);
                cancelAnimationFrame(frame);
            }
            const destination = target;
            start = target = null;
            header.classList.remove('beat-dragging');
            destination?.classList.remove('beat-drop');
            if (event.type === 'pointerup' && destination && destination !== header) {
                move(index, [...header.parentNode.querySelectorAll('.beat-name')].indexOf(destination));
            }
        }
        header.addEventListener('pointerup', finish);
        header.addEventListener('lostpointercapture', finish);
    }

    function openScore(initial, save, changed, templateStore, reference, unified) {
        const Score = window.Vz2BeatScore;
        const viewport = make('div', undefined, 'beat-viewport');
        const actions = make('div', undefined, 'beat-actions beat-score-actions');
        const keys = make('div', undefined, 'beat-keys');
        const meter = unified ? meterOptions() : options(Detail.meters.map(key => [key, key]));
        meter.setAttribute('aria-label', unified ? 'Metrum taktu' : 'Metrum detailu');
        const names = { 3:'Trioly', 5:'Kvintoly', 6:'Sextoly', 7:'Septoly', 9:'Nonoly' };
        const division = unified ? options(Array.from({ length:16 }, (_, i) =>
            [i+1, (names[i+1] ? names[i+1] + ' · ' : '') + (i+1) + ' na jednotku'])) : options(Object.entries(Score.subdivisions));
        division.setAttribute('aria-label', 'Rytmické členění');
        const history = [];
        let active = Detail.strokes[0].kind, score = initial, closePanel;
        keyboard(keys, symbol => { active = symbol.kind; });

        function display() {
            selectMeter(meter, score.meter);
            division.value = score.grid.positions_per_unit ?? score.grid.subdivision;
            viewport.replaceChildren(Score.render(score, {
                row: (header, index) => rowHandle(header, index, editRow, moveRow),
                write(index, position, cell) {
                    const row = score.rows[index];
                    if (row.cells[position] === active) return;
                    const rows = [...score.rows], cells = [...row.cells];
                    cells[position] = active;
                    rows[index] = { ...row, cells };
                    if (apply({ ...score, rows }, false)) Score.paint(cell, active, Score.rowName(row, index), position);
                }
            }));
        }
        function apply(next, redraw = true) {
            try {
                window.Vz2SongMapModel.validateCatalog([next]);
            } catch (error) {
                window.alert(error.message);
                return false;
            }
            history.push(score);
            if (history.length > 100) history.shift();
            undo.disabled = false;
            score = next;
            if (redraw) display();
            changed?.();
            return true;
        }
        function resize(event) {
            if (unified) {
                try {
                    const target = event.target === meter ? chosenMeter(meter, score.meter) : score.meter;
                    if (!target) return;
                    const result = Score.convert(score, target, { positions_per_unit:Number(division.value) });
                    if (result.lost.length) {
                        window.alert('Počet úderů bez přesné pozice: ' + result.lost.length + '. Upravte je před změnou mřížky.');
                        return;
                    }
                    if (Model.hasHits(score) && !window.confirm('Přepočítat mřížku se zachováním času úderů?')) return;
                    apply(result.score, false);
                } catch (e) { window.alert(e.message); }
                finally { display(); }
                return;
            }
            const nextMeter = meter.value === Score.meterKey(score.meter) ? score.meter : Score.meterFor(meter.value);
            const next = Score.convert(score, nextMeter, division.value);
            selectMeter(meter, score.meter);
            division.value = score.grid.positions_per_unit ?? score.grid.subdivision;
            if (next.lost.length) {
                const examples = next.lost.slice(0, 5).map(hit => hit.name + ' · pozice ' + hit.position + ' · ' + hit.glyph);
                if (!window.confirm('Počet úderů bez přesné pozice v nové mřížce je ' + next.lost.length + '.\n' +
                    examples.join('\n') + (next.lost.length > 5 ? '\n…' : '') + '\nOdstranit tyto údery a změnit mřížku?')) return;
            }
            apply(next.score);
        }
        meter.addEventListener('change', resize);
        division.addEventListener('change', resize);

        function reveal(index) {
            const header = viewport.querySelectorAll('.beat-name')[index];
            if (header) {
                header.focus({ preventScroll: true });
                viewport.scrollTop = header.offsetTop - viewport.offsetTop - (viewport.clientHeight - header.offsetHeight) / 2;
            }
        }
        function moveRow(index, target, row = score.rows[index]) {
            const rows = [...score.rows];
            rows.splice(index, 1);
            rows.splice(target, 0, row);
            if (apply({ ...score, rows })) {
                closePanel?.();
                reveal(target);
            }
        }
        function showPanel(title, className, trigger) {
            const panel = make('div', undefined, className);
            panel.setAttribute('role', 'dialog');
            panel.setAttribute('aria-label', title);
            panel.setAttribute('aria-modal', 'true');
            const siblings = [...dialog.children];
            siblings.forEach(item => { item.inert = true; });
            closePanel = () => {
                panel.remove();
                siblings.forEach(item => { item.inert = false; });
                closePanel = null;
                trigger.focus({ preventScroll: true });
                changed?.();
            };
            dialog.append(panel);
            return panel;
        }
        function preview(event) {
            const panel = showPanel('Textový náhled', 'beat-tools', event.currentTarget);
            const content = Score.textPreview(score);
            const output = make('pre', content);
            output.tabIndex = 0;
            const status = make('span');
            status.setAttribute('role', 'status');
            const copy = button('Kopírovat do schránky', async () => {
                try {
                    await navigator.clipboard.writeText(content);
                    status.textContent = 'Zkopírováno.';
                } catch (_) {
                    if (!panel.isConnected) return;
                    output.focus();
                    window.getSelection().selectAllChildren(output);
                    status.textContent = 'Automatické kopírování se nezdařilo. Zkopírujte označený text ručně.';
                }
            });
            const controls = make('div', undefined, 'toolbar');
            controls.append(button('Zavřít', closePanel), copy);
            panel.append(make('strong', 'Textový náhled'), output, status, controls);
            copy.focus();
        }
        function templates(event) {
            const panel = showPanel('Šablony nástrojů', 'beat-tools', event.currentTarget);
            const select = options(Score.builtins.map((item, index) => [index, item.name]));
            const band = make('optgroup');
            band.label = 'Kapelní šablony';
            select.append(band);
            const rows = make('div', undefined, 'beat-template-rows');
            const status = make('span');
            status.setAttribute('role', 'status');
            const name = make('input');
            name.maxLength = 200;
            name.placeholder = 'Název nové šablony';
            name.setAttribute('aria-label', name.placeholder);
            let current, request = 0;
            function describe(template) {
                current = template;
                use.disabled = !template;
                update.hidden = !template?.can_update;
                rows.replaceChildren(...(template?.rows || []).map((row, i) => make('span', Score.rowName(row, i))));
            }
            const use = button('Použít šablonu', () => {
                let result;
                try { result = Score.applyTemplate(score, current); }
                catch (error) { status.textContent = error.message; return; }
                if (window.Vz2SongMapModel.hasHits(score) && !window.confirm(
                    'Změnit sestavu podle šablony „' + current.name + '“? Všechny údery zůstanou zachované.' +
                    (result.kept ? ' Řádky s údery mimo šablonu zůstanou na konci (' + result.kept + ').' : ''))) return;
                if (apply(result.score)) closePanel();
            });
            async function saveSetup(previous) {
                const title = previous ? previous.name : name.value.trim();
                if (!title) { name.focus(); status.textContent = 'Zadejte název nové šablony.'; return; }
                if (previous && !window.confirm('Nahradit sestavu kapelní šablony „' + title +
                    '“ aktuálními řádky? Již vytvořené detaily se nezmění.')) return;
                select.disabled = name.disabled = create.disabled = update.disabled = use.disabled = true;
                status.textContent = 'Ukládám sestavu…';
                try {
                    const {template} = await templateStore.save(title, Score.templateRows(score), previous);
                    if (!panel.isConnected) return;
                    const key = 'band-' + template.id;
                    if (!previous) {
                        band.append(new Option(template.name, key));
                        name.value = '';
                    }
                    select.value = key;
                    describe(template);
                    status.textContent = 'Šablona uložena pro celou kapelu.';
                } catch (error) {
                    status.textContent = error.message;
                } finally {
                    select.disabled = name.disabled = create.disabled = update.disabled = false;
                    use.disabled = !current;
                }
            }
            const create = button('Uložit novou šablonu', () => saveSetup());
            const update = button('Aktualizovat šablonu', () => saveSetup(current));
            const save = make('div', undefined, 'beat-template-save');
            save.append(name, create);
            create.disabled = true;
            const controls = make('div', undefined, 'toolbar');
            controls.append(button('Zavřít', closePanel), update, use);
            panel.append(field('Šablona nástrojů', select), rows, controls,
                make('small', 'Pro celou kapelu se uloží aktuální řádky editoru bez úderů. Uložení je nezávislé na taktu.'),
                save, status);
            select.addEventListener('change', async () => {
                const token = ++request;
                status.textContent = '';
                if (!select.value.startsWith('band-')) {
                    describe(Score.builtins[select.value]);
                    if (band.children.length) create.disabled = false;
                    return;
                }
                describe(null);
                create.disabled = true;
                status.textContent = 'Načítám sestavu…';
                try {
                    const {template} = await templateStore.read(select.value.slice(5));
                    if (token !== request || !panel.isConnected) return;
                    window.Vz2SongMapModel.validateTemplateRows(template.rows);
                    describe(template);
                    status.textContent = '';
                } catch (error) {
                    if (token === request) status.textContent = error.message;
                } finally {
                    if (token === request) create.disabled = false;
                }
            });
            describe(Score.builtins[0]);
            templateStore.list().then(({templates}) => {
                if (!panel.isConnected) return;
                for (const item of templates) band.append(new Option(item.name, 'band-' + item.id));
                create.disabled = false;
            }).catch(error => { status.textContent = 'Kapelní šablony nejsou dostupné. ' + error.message; });
            select.focus();
        }
        function editRow(index, header) {
            const row = score.rows[index];
            const panel = showPanel('Upravit řádek', 'beat-row-settings', header);
            const instrument = options([['', 'Bez nástroje'], ...Object.entries(Detail.instruments)
                .map(([code, name]) => [code, code + ' · ' + name])]);
            instrument.value = row.instrument || '';
            const name = make('input');
            name.value = row.label;
            name.maxLength = 200;
            name.placeholder = 'Volitelný název';
            function update(target) {
                const edited = { ...row, instrument: instrument.value || null, label: name.value };
                if (target === index && edited.label === row.label && edited.instrument === row.instrument) closePanel();
                else moveRow(index, target, edited);
            }
            const up = button('Výš', () => update(index - 1));
            const down = button('Níž', () => update(index + 1));
            up.disabled = index === 0;
            down.disabled = index === score.rows.length - 1;
            const remove = button('Odstranit řádek', () => {
                if (row.cells.some(Boolean) && !window.confirm('Odstranit řádek „' + Score.rowName(row, index) + '“ včetně úderů?')) return;
                if (apply({ ...score, rows: score.rows.filter(item => item !== row) })) {
                    closePanel();
                    if (score.rows.length) reveal(Math.min(index, score.rows.length - 1));
                    else add.focus();
                }
            });
            const controls = make('div');
            controls.append(up, down, remove, button('Zrušit', () => closePanel()), button('Použít', () => update(index)));
            panel.append(field('Nástroj', instrument), field('Vlastní název', name), controls);
            instrument.focus();
            if (changed) panel.addEventListener('input', changed);
            name.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) update(index); });
        }
        const add = button('+ Řádek', () => {
            if (apply({ ...score, rows: [...score.rows, Score.newRow(score)] })) reveal(score.rows.length - 1);
        });
        const undo = button('Zpět', () => {
            score = history.pop();
            undo.disabled = !history.length;
            display();
            changed?.();
        });
        undo.disabled = true;
        const clear = button('Vymazat', () => {
            if (!window.Vz2SongMapModel.hasHits(score)) return;
            apply({ ...score, rows: score.rows.map(row => ({ ...row, cells: Array(row.cells.length).fill(null) })) });
        });
        const text = button('Text', preview);
        text.setAttribute('aria-label', 'Textový náhled');
        actions.append(meter, division, add, button('Šablony', templates), text, undo, clear, button('Zrušit', () => dialog.close()),
            button('Uložit', () => {
                if (reference !== undefined && !window.confirm('Připravit náhradu původního textu V1 detailem V2?' +
                    (window.Vz2SongMapModel.hasHits(score) ? '' : ' Nová osnova nemá žádné údery.') +
                    ' Náhradu dokončíte potvrzením taktu a uložením tabelatury.')) return;
                if (save(score) === false) return;
                dialog.close();
            }));
        display();
        const dialog = showGrid(viewport, actions, keys, changed);
        if (reference !== undefined) {
            const source = make('details', undefined, 'beat-reference');
            source.open = true;
            source.append(make('summary', 'Předloha V1'), make('pre', Detail.normalize(reference)));
            dialog.prepend(source);
        }
        dialog.addEventListener('cancel', event => {
            if (closePanel) { event.preventDefault(); closePanel(); }
        });
        return { close: () => dialog.close(), dirty: () => dialog.open && (score !== initial || !!closePanel) };
    }

    function openGrid(text, meter, save, changed) {
        const viewport = make('div', undefined, 'beat-viewport');
        const grid = make('div', undefined, 'beat-grid');
        const actions = make('div', undefined, 'beat-actions');
        const keys = make('div', undefined, 'beat-keys');
        const symbols = new Map(Detail.strokes.map(s => [s.token, s]));
        let active = Detail.strokes[0].token;
        const history = [], changes = new Map();
        let source = text, score = Detail.score(source, meter);
        if (!score.rows.length) {
            source += (source && !source.endsWith('\n') ? '\n' : '') + Detail.template(score.meter);
            score = Detail.score(source, meter);
        }

        function update(cell, token) {
            if (cell.token === token) changes.delete(cell);
            else changes.set(cell, token);
            const symbol = symbols.get(token);
            cell.control.textContent = symbol.glyph;
            cell.control.dataset.empty = String(token === Detail.emptyToken);
            cell.control.dataset.wide = String(symbol.glyph.length > 1);
            cell.control.setAttribute('aria-label', cell.label + ', ' + symbol.title);
        }
        function write(cells, token) {
            const previous = [];
            for (const cell of cells) {
                const before = changes.get(cell) ?? cell.token;
                if (before === token) continue;
                previous.push([cell, before]);
                update(cell, token);
            }
            if (previous.length) history.push(previous);
            undo.disabled = !history.length;
            changed?.();
        }
        function commit() {
            if (!changes.size) return dialog.close();
            let result = '', offset = 0;
            for (const row of score.rows) for (const cell of row.cells) {
                if (!changes.has(cell)) continue;
                result += source.slice(offset, cell.start) + changes.get(cell);
                offset = cell.start + cell.token.length;
            }
            result += source.slice(offset);
            if (new TextEncoder().encode(result).length > 65536) {
                window.alert('Detail může mít nejvýše 64 KiB.');
                return;
            }
            save(result);
            dialog.close();
        }
        const undo = button('Zpět', () => {
            for (const [cell, token] of history.pop()) update(cell, token);
            undo.disabled = !history.length;
            changed?.();
        });
        undo.disabled = true;
        actions.append(undo, button('Vymazat', () => write(score.rows.flatMap(row => row.cells), Detail.emptyToken)),
            button('Zrušit', () => dialog.close()), button('Uložit', commit));
        keyboard(keys, symbol => { active = symbol.token; });
        const count = Math.max(...score.rows.map(row => row.cells.length));
        const beats = Number(score.meter.split('/')[0]);
        const beatAt = i => Math.floor(i * beats / count);
        grid.style.setProperty('--positions', count);
        grid.style.setProperty('--instruments', score.rows.length);
        for (const row of score.rows) {
            grid.append(make('strong', row.name));
            for (const [i, cell] of row.cells.entries()) {
                cell.control = button('', () => write([cell], active));
                cell.label = row.name + ', pozice ' + (i + 1);
                if (beatAt(i) !== beatAt(i - 1)) cell.control.className = 'beat-start';
                update(cell, cell.token);
                grid.append(cell.control);
            }
        }
        grid.append(make('strong', score.meter));
        for (let i = 0; i < count; i++) grid.append(make('small', beatAt(i) !== beatAt(i - 1) ? beatAt(i) + 1 : ''));
        viewport.append(grid);
        const dialog = showGrid(viewport, actions, keys, changed);
        return { close: () => dialog.close(), dirty: () => dialog.open && changes.size > 0 };
    }

    function open({ bar, unified, allowV2, hasSavedText, templateStore, score, usage, title, submitLabel, copyDetail, onSubmit, onClose, onChange }) {
        const draft = structuredClone(bar);
        const structured = typeof bar.detail !== 'string';
        const useV2 = allowV2 && (structured || bar.detail === '');
        let pendingScore, scope;
        let base = bar.base;
        const overlay = make('div', undefined, 'song-map-editor-overlay');
        const panel = make('div', undefined, 'song-map-editor');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', title);
        const obscured = [...document.body.children].filter(node => !node.inert);
        obscured.forEach(node => { node.inert = true; });
        overlay.append(panel);
        document.body.append(overlay);

        const kind = options([['rhythm', 'Rytmus'], ['unknown', 'Neurčený'], ['pause', 'Pauza'], ['stop', 'Stop']]);
        kind.value = draft.kind;
        const meter = unified ? meterOptions() : options([['', 'Neurčené'], ...Object.keys(meters).map(key => [key, key])]);
        const groups = make('input');
        groups.type = 'text';
        groups.inputMode = 'text';
        groups.maxLength = 96;
        const settings = make('div', undefined, 'song-map-editor-settings');
        const foundations = make('div', undefined, 'song-map-editor-bases');
        const hihat = button('Hi-hat', () => chooseBase('hihat'));
        const ride = button('Ride', () => chooseBase('ride'));
        foundations.append(hihat, ride);
        foundations.setAttribute('role', 'group');
        foundations.setAttribute('aria-label', 'Rytmický základ');

        const figure = make('div', undefined, 'song-map-editor-figure');
        const marks = make('div', undefined, 'song-map-editor-targets');
        const picture = make('div', undefined, 'song-map-editor-picture');
        figure.append(picture, marks);
        const summary = make('span', '', 'song-map-editor-description');
        summary.setAttribute('role', 'status');
        const legacy = button('', () => {
            if (draft.base || base) {
                draft.base = base;
                draft.unresolved_fill = null;
                renderFigure();
                (base === 'ride' ? ride : hihat).focus();
            }
        });
        const detail = make('details');
        detail.append(make('summary', 'Text a poznámka'));
        const text = make('textarea');
        text.value = Detail.normalize(bar.detail);
        text.rows = 5;
        text.wrap = 'off';
        text.spellcheck = false;
        // The overwrite handler can consume beforeinput without a native input event.
        const textEditor = Detail.attach(text, () => onChange?.());
        const textActions = make('div', undefined, 'toolbar');
        const template = options(Detail.meters.map(value => [value, value]));
        template.value = draft.meter ? draft.meter.numerator + '/' + draft.meter.denominator : Detail.meterPreference.get();
        if (!template.value) template.value = '4/4';
        template.addEventListener('change', () => Detail.meterPreference.set(template.value));
        const fillTemplate = () => {
            textEditor.replace(Detail.template(template.value));
            text.focus();
        };
        textActions.append(field('Šablona', template), button('Předvyplnit', () => {
            textEditor.flush();
            if (!text.value) fillTemplate();
            else confirmAction('Nahradit celý text šablonou?', 'Nahradit', fillTemplate);
        }), button('Zpět', () => { textEditor.undo(); text.focus(); }),
        button('Znovu', () => { textEditor.redo(); text.focus(); }));
        detail.append(textActions, field('Tabulatura / poznámka', text));

        const message = make('div', undefined, 'song-map-editor-message');
        message.setAttribute('aria-live', 'polite');
        const actions = make('div', undefined, 'toolbar song-map-editor-actions');
        const cancel = button('Zrušit', requestClose);
        const submit = button(submitLabel, apply);
        actions.append(cancel, submit);
        settings.append(field('Typ', kind), field('Metrum', meter), field('Členění', groups));
        const legacyControls = make('div', undefined, 'song-map-legacy-controls');
        const copyText = button('Kopírovat detail', () => {
            const run = () => { close(); copyDetail(); };
            if (isDirty()) confirmAction('Zahodit rozpracované změny taktu a pokračovat?', 'Pokračovat', run);
            else run();
        });
        if (copyDetail && !structured && !useV2) actions.prepend(copyText);
        let gridEditor;
        const scorePanel = make('div', undefined, 'song-map-score-actions');
        function editScore(choice) {
            const Score = window.Vz2BeatScore;
            let initial = pendingScore || score || Score.create(draft.meter || Score.meterFor(template.value), unified);
            if (unified && Model.signature(initial.meter) !== Model.signature(draft.meter)) {
                try { initial = Model.retime(initial, draft.meter); }
                catch (e) { message.textContent = e.message; return; }
            }
            gridEditor = openScore(initial, result => {
                if (unified && Model.signature(result.meter) !== Model.signature(draft.meter)) {
                    try { draft.marks = Model.moveMarks(draft.marks, draft.meter, result.meter); }
                    catch (e) { window.alert(e.message); return false; }
                    draft.meter = structuredClone(result.meter);
                    setMeterFields();
                    renderFigure();
                }
                // Saving an unchanged detached score is still an explicit request for a new identity.
                pendingScore = result === score && choice !== 'detach' ? undefined : result;
                scope = pendingScore && choice;
                renderScoreActions();
                onChange?.();
            }, onChange, templateStore, choice === 'replace' ? bar.detail : undefined, unified);
        }
        function copyScore(external) {
            if (isDirty()) {
                confirmAction('Před kopírováním použít změny taktu v rozpracované tabelatuře?', 'Použít a kopírovat', () => {
                    if (apply()) copyDetail(external);
                });
            } else {
                close();
                copyDetail(external);
            }
        }
        function renderScoreActions() {
            scorePanel.replaceChildren();
            legacyControls.hidden = copyText.hidden = !!pendingScore;
            if (!useV2 && !pendingScore) return;
            const removed = scope === 'unlink';
            const current = pendingScore || score;
            const shared = usage > 1;
            const status = make('span', '', 'song-map-score-status');
            if (removed) status.textContent = 'Po potvrzení zůstane tento takt bez detailu.';
            else if (scope === 'replace') status.textContent = 'Náhrada V1 čeká na potvrzení taktu a uložení tabelatury.';
            else if (scope === 'detach') status.textContent = 'Samostatná kopie pouze pro tento takt';
            else if (shared) status.textContent = (scope === 'all' ? 'Úprava pro všechny' : 'Sdílený detail') + ' · počet taktů ' + usage;
            if (status.textContent) scorePanel.append(status);
            if (!removed) {
                if (current) {
                    try {
                        const preview = unified && Model.signature(current.meter) !== Model.signature(draft.meter)
                            ? Model.retime(current, draft.meter) : current;
                        scorePanel.append(window.Vz2BeatScore.reader(preview));
                    } catch (e) { scorePanel.append(make('p', e.message)); }
                }
                if (shared && !scope) {
                    scorePanel.append(button('Upravit pro všechny', () => editScore('all')),
                        button('Osamostatnit a upravit', () => editScore('detach')));
                } else {
                    const edit = button('Detail taktu', () => editScore(scope));
                    edit.className = 'edit-hits';
                    scorePanel.append(edit);
                }
                if (copyDetail && current) {
                    scorePanel.append(button('Kopírovat detail', () => copyScore(false)),
                        button('Kopírovat do jiné skladby', () => copyScore(true)));
                }
                if (score && !pendingScore) {
                    scorePanel.append(button('Odpojit detail', () => confirmAction(
                        shared ? 'Odpojit detail pouze od tohoto taktu? Ostatní takty jej zachovají.'
                            : 'Odpojit poslední takt? Detail zůstane v uložených verzích.',
                        'Odpojit', () => { scope = 'unlink'; renderScoreActions(); onChange?.(); }
                    )));
                }
            }
            if (removed || pendingScore) scorePanel.append(button('Vrátit změny detailu', () => {
                pendingScore = scope = undefined;
                renderScoreActions();
                onChange?.();
            }));
        }
        panel.append(foundations, settings, figure, legacy, summary);
        if (useV2) {
            renderScoreActions();
            panel.append(scorePanel);
        } else if (structured) panel.append(make('p', 'Detail V2 zůstane při úpravě taktu zachován.'));
        else {
            const editHits = button('Detail taktu', () => {
                textEditor.flush();
                const key = draft.meter && window.Vz2BeatScore.meterKey(draft.meter);
                const value = Detail.meters.includes(key) ? key : template.value;
                gridEditor = openGrid(text.value, value, result => textEditor.replace(result, false), onChange);
            });
            editHits.className = 'edit-hits';
            legacyControls.append(editHits);
            if (allowV2) legacyControls.append(button('Nahradit detailem V2', () => {
                textEditor.flush();
                if (text.value !== Detail.normalize(bar.detail) || !hasSavedText()) {
                    message.textContent = 'Před nahrazením nejprve uložte změny textu V1 do historie nebo je vraťte.';
                    return;
                }
                message.textContent = '';
                editScore('replace');
            }));
            legacyControls.append(detail);
            panel.append(legacyControls, scorePanel);
        }
        panel.append(message, actions);

        function chooseBase(value) {
            base = value;
            draft.kind = 'rhythm';
            draft.base = base;
            kind.value = draft.kind;
            renderFigure();
        }

        function renderFigure(focusKey) {
            picture.replaceChildren(Svg.render(draft, true));
            marks.replaceChildren();
            hihat.setAttribute('aria-pressed', String(draft.kind === 'rhythm' && draft.base === 'hihat'));
            ride.setAttribute('aria-pressed', String(draft.kind === 'rhythm' && draft.base === 'ride'));
            summary.textContent = label(draft);
            legacy.hidden = !draft.unresolved_fill || draft.kind !== 'rhythm';
            legacy.disabled = !draft.base;
            legacy.textContent = 'Odstranit původní F' + draft.unresolved_fill;
            if (draft.kind !== 'rhythm' || !draft.base || !draft.meter) return;
            const layout = Svg.layout(draft.meter, draft.base);
            for (const point of layout.positions) {
                const mark = draft.marks.find(item => item.unit === point.unit);
                const group = point.groupStart ? ', začátek skupiny' : '';
                const state = mark?.state === 'fill' ? 'přechod' : mark?.state === 'pause' ? 'pauza' : 'základní rytmus';
                const center = target(point, 'state', state + group, layout);
                center.textContent = mark?.state ? '' : String(point.unit);
                center.classList.toggle('song-map-group-start', point.groupStart);
                const edge = target({ ...point.crash, unit: point.unit }, 'crash', 'Crash', layout);
                edge.setAttribute('aria-pressed', String(Boolean(mark?.crash)));
                edge.textContent = mark?.crash ? '' : '·';
                marks.append(center, edge);
            }
            if (focusKey) marks.querySelector('[data-target="' + focusKey + '"]')?.focus();
        }

        function target(point, type, state, { width, height, padding }) {
            const key = point.unit + '-' + type;
            const node = button('', () => {
                const mark = draft.marks.find(item => item.unit === point.unit) ||
                    { unit: point.unit, state: null, crash: false };
                if (type === 'crash') mark.crash = !mark.crash;
                else mark.state = mark.state === null ? 'fill' : mark.state === 'fill' ? 'pause' : null;
                draft.marks = draft.marks.filter(item => item.unit !== point.unit);
                if (mark.state || mark.crash) draft.marks.push(mark);
                draft.marks.sort((a, b) => a.unit - b.unit);
                renderFigure(key);
            });
            node.className = 'song-map-editor-target song-map-editor-target-' + type;
            node.dataset.target = key;
            node.style.left = (point.x + padding) / width * 100 + '%';
            node.style.top = (point.y + padding) / (height + padding * 2) * 100 + '%';
            node.setAttribute('aria-label', point.unit + '. pozice: ' + state);
            return node;
        }

        function setMeterFields() {
            if (unified) selectMeter(meter, draft.meter);
            else meter.value = draft.meter ? draft.meter.numerator + '/' + draft.meter.denominator : '';
            groups.value = draft.meter?.groups.join('+') || '';
            groups.disabled = !draft.meter;
            groups.setCustomValidity('');
        }

        function confirmAction(question, actionLabel, action, restore = document.activeElement) {
            message.replaceChildren(make('span', question), button('Zpět', () => {
                message.replaceChildren();
                restore?.focus();
            }), button(actionLabel, () => {
                message.replaceChildren();
                action();
            }));
            message.querySelector('button').focus();
        }

        meter.addEventListener('change', () => {
            if (unified) {
                try {
                    const next = chosenMeter(meter, draft.meter);
                    if (!next) return;
                    const marks = Model.moveMarks(draft.marks, draft.meter, next);
                    if (pendingScore) pendingScore = Model.retime(pendingScore, next);
                    draft.marks = marks;
                    draft.meter = next;
                    renderFigure();
                    renderScoreActions();
                } catch (e) { message.textContent = e.message; }
                finally { setMeterFields(); }
                return;
            }
            const next = meter.value ? meterFor(meter.value) : null;
            const discarded = draft.marks.some(mark => next
                ? mark.unit > next.numerator || (draft.meter && draft.meter.denominator !== next.denominator && mark.unit > 1)
                : mark.unit !== 1 || mark.state !== null);
            const use = () => {
                draft.marks = draft.marks.flatMap(mark => {
                    if (!next) return mark.unit === 1 && mark.crash ? [{ ...mark, state: null }] : [];
                    if (mark.unit > next.numerator || (draft.meter && draft.meter.denominator !== next.denominator && mark.unit > 1)) return [];
                    return [mark];
                });
                draft.meter = next;
                setMeterFields();
                renderFigure();
                meter.focus();
            };
            if (discarded) {
                setMeterFields();
                confirmAction('Při změně metra se některé značky odstraní. Pokračovat?', 'Změnit metrum', use, meter);
            } else use();
        });

        function readGroups() {
            if (!draft.meter) return true;
            const input = groups.value.trim();
            const values = input.split('+').map(Number);
            const valid = /^\d+(\s*\+\s*\d+)*$/.test(input) && values.every(n => n > 0)
                && values.reduce((sum, n) => sum + n, 0) === draft.meter.numerator;
            groups.setCustomValidity(valid ? '' : 'Součet členění musí odpovídat čitateli metra.');
            if (valid) {
                draft.meter.groups = values;
                if (unified && pendingScore) pendingScore = { ...pendingScore, meter:structuredClone(draft.meter) };
            }
            return valid;
        }

        groups.addEventListener('input', () => { if (readGroups()) renderFigure(); });
        kind.addEventListener('change', () => {
            draft.kind = kind.value;
            if (draft.kind === 'rhythm' && !draft.base && draft.unresolved_fill !== 4) chooseBase(base || 'hihat');
            renderFigure();
        });

        function apply() {
            if (message.querySelector('button')) return;
            if (!readGroups()) { groups.reportValidity(); return; }
            textEditor.flush();
            if (new TextEncoder().encode(text.value).length > 65536) {
                message.textContent = 'Detail může mít nejvýše 64 KiB.';
                return;
            }
            const value = { ...draft, detail: structured || text.value === Detail.normalize(bar.detail) ? bar.detail : text.value };
            if (value.kind !== 'rhythm') Object.assign(value, { base: null, marks: [], unresolved_fill: null });
            let result;
            try { result = onSubmit(value, pendingScore, scope); }
            catch (error) { message.textContent = error.message; return; }
            if (result === false) return false;
            close(result);
            return true;
        }

        function isDirty() {
            return scope === 'unlink' || !!pendingScore || gridEditor?.dirty() || JSON.stringify(draft) !== JSON.stringify(bar) || text.value !== Detail.normalize(bar.detail);
        }

        function requestClose() {
            textEditor.flush();
            const valid = readGroups();
            if (valid && !isDirty()) close();
            else confirmAction('Zahodit rozpracované změny taktu?', 'Zahodit', () => close());
        }

        function close(result) {
            gridEditor?.close();
            textEditor.destroy();
            overlay.remove();
            obscured.forEach(node => { node.inert = false; });
            onClose(result);
        }

        overlay.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                const back = message.querySelector('button');
                if (back) back.click();
                else requestClose();
            }
            if (event.key !== 'Tab') return;
            const controls = [...panel.querySelectorAll('button, select, input, textarea, summary')]
                .filter(node => !node.disabled && node.getClientRects().length > 0);
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        });
        for (const type of ['input','change','click','keydown']) {
            panel.addEventListener(type, () => queueMicrotask(() => onChange?.()), true);
        }
        setMeterFields();
        renderFigure();
        (base === 'ride' ? ride : hihat).focus();
        return {
            dirty: isDirty,
            close: () => close()
        };
    }

    window.Vz2SongMapEditor = { open };
}());
