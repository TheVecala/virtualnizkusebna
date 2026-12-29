/* Take, passage and point-note forms: inline in the Looper, dialogs for other hosts. */
(function (root) {
    'use strict';
    const Model = root.Vz2TimestampModel, Store = root.Vz2TimestampStore;
    const format = ms => Model.format(ms);
    const names = { take: 'úsek', passage: 'pasáž', note: 'poznámka' };
    const make = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
    let active = null, opening = false;
    const panels = new Set(), editors = new Map();
    document.addEventListener('vz2:timestamp-saving',syncWarning);
    async function chooseDraft() {
        const prompt = make('dialog');
        prompt.className = 'draft-guard';
        prompt.innerHTML = '<form method="dialog"><p>V editoru jsou neuložené změny.</p><div class="toolbar"><button value="save">Uložit a pokračovat</button><button value="discard">Zahodit změny</button><button value="stay" autofocus>Zůstat</button></div></form>';
        document.body.append(prompt);
        prompt.showModal();
        await new Promise(resolve => prompt.addEventListener('close', resolve, { once: true }));
        prompt.remove();
        return prompt.returnValue;
    }
    async function permit(panel, modal = null) {
        if (panel && root.Vz2NoteEditor?.owns?.(panel)) {
            panel.error('Nejprve dokončete opravu konce skladby.');
            return null;
        }
        const current = () => modal ? active : editors.get(panel);
        const editor = current();
        let discard = false;
        const id = panel?.id ?? modal?.recording_id;
        const saving = () => id != null && (panel?.quickBusy || Store.saving?.(id) || editor?.busy());
        if (saving()) {
            const wait = make('dialog');
            wait.innerHTML = '<form method="dialog"><p>Čekám na dokončení ukládání…</p><button autofocus>Zůstat</button></form>';
            document.body.append(wait);
            wait.showModal();
            const settled = await Promise.race([
                Store.settle(id).then(() => true, () => false),
                new Promise(resolve => wait.addEventListener('close', () => resolve(false), {once:true}))
            ]);
            wait.close(); wait.remove();
            if (!settled || saving() || panel?.dead || current() !== editor) return null;
        }
        if (editor?.dirty()) {
            const choice = await chooseDraft();
            if (editor !== current() || saving()) return null;
            if (choice === 'save') {
                await editor.save();
                if (editor.dirty()) return null;
            } else if (choice !== 'discard') return null;
            else discard = true;
        }
        const stamp = editor?.stamp();
        const check = () => !panel?.dead && !saving() && !root.Vz2NoteEditor?.owns?.(panel) &&
            current() === editor && editor?.stamp() === stamp;
        check.commitDiscard = () => { if (discard && check()) editor.dialog.close(); };
        return check;
    }
    function mount({ recording_id, list, adapter, kind, item, finish, draft, parent_id, panel, playback }) {
        const dialog = make('dialog', null, 'vz2-annotation-editor vz2-interval-editor');
        dialog.setAttribute('aria-label', names[kind]);
        dialog.dataset.kind = kind;
        if (panel) dialog.classList.add('annotation-inline');
        dialog.innerHTML = `<form autocomplete="off" novalidate>
            <div class="annotation-header"><div><h2 class="annotation-title"></h2><p class="interval-context"></p></div><button type="button" class="annotation-close" aria-label="Zavřít editor">×</button></div>
            <div class="annotation-parent"><div class="annotation-field"><span>Úsek</span><div data-choice="parent"></div></div><p class="annotation-parent-hint" role="status"></p></div>
            <div class="annotation-player"></div>
            <div class="annotation-scroll">
                <fieldset class="annotation-entry">
                    <legend class="visually-hidden">Údaje značky</legend>
                    <div class="annotation-top-row">
                        <div class="annotation-times">
                            <div class="annotation-boundaries">
                                <div class="annotation-time-values" role="group" aria-label="Časový rozsah"><button type="button" data-edit-time="start"></button><span class="annotation-time-dash" aria-hidden="true">–</span><button type="button" class="annotation-end" data-edit-time="end"></button></div>
                                <div class="annotation-captures"><button type="button" data-capture="start">vložit začátek</button><button type="button" class="annotation-end" data-capture="end" aria-label="vložit konec">vložit konec</button><button type="button" class="annotation-add-passages">vložit pasáže</button></div>
                            </div>
                        </div>
                        <div class="annotation-song" data-choice="song"></div>
                        <div class="annotation-passage" data-choice="passage_type"></div>
                    </div>
                    <p class="annotation-time-error error" role="alert"></p>
                    <details class="annotation-fine"><summary aria-label="Zavřít přesné nastavení času">Přesné časy · zavřít</summary><div class="annotation-fine-rows"></div><button type="button" class="annotation-clear-end">Doplnit konec později</button></details>
                    <div class="annotation-caption-row">
                        <div class="annotation-title-field"><label for="annotation-label-${panel?.containerId || 'dialog'}" class="visually-hidden">Popisek</label><input id="annotation-label-${panel?.containerId || 'dialog'}" name="label" placeholder="Popisek" maxlength="4000"><button type="button" class="annotation-note-open" aria-label="Doplňující poznámka">+poz</button></div>
                        <button type="submit" class="annotation-save">uložit</button>
                    </div>
                    <p class="annotation-preview-note"></p>
                    <span class="annotation-save-status" role="status"></span>
                </fieldset>
                <div class="annotation-existing"><span>Rozpracovaný úsek</span><div data-choice="existing"></div></div>
                <p class="error annotation-error" role="alert"></p>
                <div class="interval-current" hidden></div><button type="button" class="interval-reload" hidden>Načíst aktuální verzi k porovnání</button><button type="button" class="annotation-rebase" hidden>Použít aktuální revizi</button>
                <section class="annotation-reference" aria-label="Časové značky nahrávky"><h3></h3><ol tabindex="0" aria-label="Seznam časových značek"></ol></section>
            </div>
        </form>`;
        dialog.querySelector('.annotation-times').append(dialog.querySelector('.annotation-fine'));
        if (kind === 'take') dialog.querySelector('.annotation-top-row').append(dialog.querySelector('.annotation-captures'));
        if (kind === 'note') dialog.querySelector('.annotation-top-row').append(dialog.querySelector('.annotation-caption-row'));
        (panel?.editorHost || document.body).append(dialog);
        if (panel || !playback) dialog.querySelector('.annotation-player').remove();
        if (panel) {
            panel.editorHost.hidden = false; panel.container.classList.add('ts-editing'); panel.openDrawer();
            dialog.querySelector('.annotation-reference').remove();
        }
        if (kind === 'note') {
            const help = window.Vz2CardHelp?.createTrigger('comments');
            if (help) dialog.querySelector('.annotation-close').before(help);
        }
        const form = dialog.querySelector('form'), error = dialog.querySelector('.annotation-error'), timeError = dialog.querySelector('.annotation-time-error');
        const label = form.elements.label, choices = {}, controls = root.Vz2TimestampControls;
        let selected = item, revision = list.timestamps_revision, busy = false, start, end, note = '', baseline, pendingLatest = null, noteDialog = null, latestList = list;
        let disposed = false, mustCompare = false;
        let suggestedLabel = '', saved = !!item, justSaved = false, lastSavedTakeId = null;
        const invalidTimes = new Map();
        const state = (overrides = {}) => JSON.stringify({ kind, start, end, label: label.value, note, song: choices.song.value, passage_type: choices.passage_type.value, parent: choices.parent.value, ...overrides });
        const dirty = () => mustCompare || baseline !== state() || invalidTimes.size > 0;
        const currentTime = () => Math.max(0, Math.round(adapter?.currentTimeMs?.() ?? 0));
        const report = text => { error.textContent = text; };
        const previousFocus = document.activeElement;
        const owner = active = { dialog, panel, busy: () => busy, dirty: () => dirty() || !!noteDialog && noteDialog.querySelector('textarea').value !== note, recording_id, adapter };
        for (const [key, title, search] of [['existing', 'Rozpracovaný úsek', true], ['song', 'Skladba', true], ['passage_type', 'Typ pasáže', false], ['parent', 'Úsek', true]]) {
            choices[key] = controls.choice(dialog.querySelector('[data-choice="' + key + '"]'), title, search);
        }
        const items = () => Model.items(latestList);
        const shortcutTake = () => items().find(i => i.kind === 'take' && i.timestamp_id === (selected?.timestamp_id ?? (justSaved && !dirty() ? lastSavedTakeId : null)));
        const parentTake = () => items().find(i => i.kind === 'take' && i.end_ms !== null && String(i.timestamp_id) === choices.parent.value);
        const passageError = () => {
            if (kind !== 'passage') return '';
            const parent = parentTake();
            if (!parent) return 'Nejdřív vyberte úsek s vyplněným začátkem a koncem.';
            if (start == null) return 'Vložte začátek pasáže.';
            if (start < parent.start_ms || start >= parent.end_ms || end != null && (end <= start || end > parent.end_ms)) return 'Pasáž musí ležet uvnitř vybraného úseku (' + format(parent.start_ms) + ' – ' + format(parent.end_ms) + ').';
            if (end == null) return 'Doplňte konec pasáže ve vybraném úseku.';
            return '';
        };
        function fillOptions() {
            const song = choices.song.value;
            choices.song.setOptions([{ value: '', label: 'Bez přiřazení' }, ...(latestList.songs || []).filter(s => s.lifecycle !== 'archived' || String(s.id) === song || s.id === selected?.song_id).map(s => ({ value: s.id, label: s.title }))]);
            choices.passage_type.setOptions(Object.entries(Model.passageTypes).map(([value, label]) => ({ value, label })));
            choices.parent.setOptions([{ value: '', label: 'Vyberte úsek…' }, ...items().filter(i => i.kind === 'take').map(i => ({ value: i.timestamp_id, disabled: i.end_ms === null, label: format(i.start_ms) + (i.end_ms === null ? ' · nejdřív doplňte konec' : ' – ' + format(i.end_ms)) + ' · ' + [i.song_title, i.label].filter(Boolean).join(' · ') }))]);
            const open = items().filter(i => i.kind === kind && i.status === 'open' && i.can_edit);
            choices.existing.setOptions([{ value: '', label: 'Nový úsek' }, ...open.map(i => ({ value: i.timestamp_id, label: format(i.start_ms) + ' · ' + (i.song_title || i.label) }))]);
            dialog.querySelector('.annotation-existing').hidden = !!selected || kind === 'note' || !open.length;
        }
        function reference() {
            if (panel) return;
            const host = dialog.querySelector('.annotation-reference ol'), scroll = host.scrollTop; host.replaceChildren();
            const rows = kind === 'passage' ? items().filter(i => i.kind === 'passage' && String(i.source.parent_timestamp_id) === choices.parent.value) : items(); dialog.querySelector('.annotation-reference h3').textContent = 'Časové značky · ' + rows.length;
            if (!rows.length) host.append(make('li', 'Zatím žádné časové značky.', 'muted'));
            rows.forEach(i => {
                const row = make('li'); if (i.parent_id) row.classList.add('annotation-child');
                if (i.id === selected?.id) row.classList.add('annotation-selected');
                row.append(make('span', format(i.start_ms) + (i.end_ms == null ? i.kind === 'note' ? '' : ' – …' : '–' + format(i.end_ms))), make('span', [i.song_title, i.label].filter(Boolean).join(' · ')));
                if (i.note_text) row.title = i.note_text;
                host.append(row);
            }); host.scrollTop = scroll;
        }
        function update() {
            if (disposed) return;
            syncWarning();
            if (panel) adapter?.setAnnotationRange?.({ start, end: kind === 'note' ? null : end });
            const point = kind === 'note';
            dialog.querySelector('.annotation-title').textContent = selected ? 'Upravit ' + names[kind] : kind === 'take' ? 'Nový úsek' : kind === 'passage' ? 'Nová pasáž' : 'Nová poznámka';
            dialog.querySelectorAll('.annotation-end').forEach(e => e.hidden = point);
            if (!playback) dialog.querySelectorAll('[data-capture]').forEach(control => control.hidden = true);
            dialog.querySelector('.annotation-time-dash').hidden = point;
            dialog.querySelector('.annotation-time-values').setAttribute('aria-label', point ? 'Čas poznámky' : 'Časový rozsah');
            dialog.querySelector('[data-capture=start]').setAttribute('aria-label', point ? 'vložit čas' : 'vložit začátek');
            dialog.querySelector('[data-capture=start]').title = point ? 'Nastavit čas poznámky podle přehrávače' : 'Nastavit začátek podle přehrávače';
            dialog.querySelector('[data-capture=start]').textContent = point ? 'vložit čas' : 'vložit začátek';
            for (const [edge, ms] of [['start', start], ['end', end]]) {
                const button = dialog.querySelector('[data-edit-time=' + edge + ']');
                button.textContent = ms == null ? '--:--' : format(ms);
                button.classList.toggle('annotation-time-placeholder', ms == null);
            }
            dialog.querySelector('[data-edit-time=start]').setAttribute('aria-label', start == null ? (point ? 'Doplnit čas poznámky' : 'Doplnit začátek') : (point ? 'Upravit čas poznámky ' : 'Upravit začátek ') + format(start));
            dialog.querySelector('[data-edit-time=end]').setAttribute('aria-label', end == null ? 'Doplnit konec' : 'Upravit konec ' + format(end));
            dialog.querySelector('.annotation-song').hidden = kind !== 'take';
            dialog.querySelector('.annotation-passage').hidden = dialog.querySelector('.annotation-parent').hidden = kind !== 'passage';
            dialog.querySelector('.annotation-title-field label').textContent = point ? 'Text poznámky' : 'Popisek';
            label.setAttribute('aria-label', point ? 'Text poznámky' : 'Popisek');
            label.placeholder = point ? 'Text poznámky' : 'Popisek';
            const noteButton = dialog.querySelector('.annotation-note-open'); noteButton.hidden = point; noteButton.classList.toggle('has-note', !!note.trim()); noteButton.setAttribute('aria-label', note.trim() ? 'Upravit doplňující poznámku' : 'Doplňující poznámka');
            dialog.querySelector('.annotation-clear-end').hidden = point || end == null;
            dialog.querySelector('.annotation-fine-end').hidden = point;
            dialog.querySelector('.annotation-save').setAttribute('aria-label', kind === 'take' ? 'Uložit úsek' : kind === 'passage' ? 'Uložit pasáž' : 'Uložit poznámku');
            const parent = parentTake();
            dialog.querySelector('.annotation-entry').disabled = busy || kind === 'passage' && !parent;
            dialog.querySelector('.annotation-parent-hint').textContent = parent ? 'Pasáže vkládáte do úseku ' + format(parent.start_ms) + ' – ' + format(parent.end_ms) + '.' : 'Nejdřív vyberte úsek s vyplněným začátkem a koncem.';
            if (!choices.song.value) dialog.querySelector('.annotation-song > button').textContent = 'skladba ▾';
            dialog.querySelector('.annotation-preview-note').textContent = point ? '' : note;
            const clean = saved && !dirty();
            dialog.querySelector('.annotation-save-status').textContent = busy ? 'Ukládání…' : clean ? '✓ Uloženo' : justSaved && !dirty() ? '✓ Uloženo · Nová značka' : 'Neuložené změny';
            dialog.querySelector('.annotation-save').disabled = busy || clean;
            const shortcut = dialog.querySelector('.annotation-add-passages');
            const target = shortcutTake();
            const complete = start != null && end != null && end > start && !invalidTimes.size || !dirty() && target?.end_ms != null;
            shortcut.hidden = kind !== 'take';
            shortcut.disabled = busy || !latestList.can_create || !complete;
            shortcut.title = complete ? 'Otevřít pasáže tohoto úseku' : 'Nejprve vložte začátek a konec úseku';
            for (const edge of ['start', 'end']) {
                const ms = edge === 'start' ? start : end;
                if (invalidTimes.has(edge) || document.activeElement === form.elements[edge]) continue;
                form.elements[edge].value = ms == null ? '' : format(ms) + (ms % 1000 ? ',' + String(ms % 1000).padStart(3, '0') : '');
            }
        }
        function setEdge(edge, value) {
            const total = adapter?.durationMs?.() || latestList.duration_ms;
            if (!Number.isSafeInteger(value) || value < 0 || total != null && value > total) { timeError.textContent = 'Čas musí ležet v nahrávce.'; invalidTimes.set(edge, timeError.textContent); update(); return; }
            if (kind === 'passage') {
                const parent = parentTake();
                if (!parent || value < parent.start_ms || value > parent.end_ms || edge === 'start' && value === parent.end_ms) {
                    timeError.textContent = parent ? 'Čas musí ležet ve vybraném úseku (' + format(parent.start_ms) + ' – ' + format(parent.end_ms) + ').' : 'Nejdřív vyberte úsek.';
                    invalidTimes.set(edge, timeError.textContent); update(); return;
                }
            }
            invalidTimes.delete(edge);
            if (edge === 'start') start = value; else end = value;
            timeError.textContent = start != null && end != null && end <= start ? 'Konec musí být po začátku.' : '';
            update();
        }
        const fine = dialog.querySelector('.annotation-fine-rows');
        for (const [edge, title] of [['start', 'Začátek'], ['end', 'Konec']]) {
            const row = make('div', null, 'annotation-fine-row annotation-fine-' + edge);
            const input = make('input'); input.name = edge; input.setAttribute('aria-label', title + ' přesně'); input.placeholder = 'mm:ss'; input.inputMode = 'text';
            row.setAttribute('role', 'group'); row.setAttribute('aria-label', title + ' – posun v sekundách');
            row.append(make('label', title)); row.firstChild.append(input);
            for (const [delta, text] of [[-1000, '−1 s'], [-100, '−0,1 s'], [100, '+0,1 s'], [1000, '+1 s']]) {
                const b = make('button', text.replace(' s', '')); b.type = 'button'; b.title = title + ' ' + text; b.setAttribute('aria-label', title + ' ' + text);
                b.onclick = () => { const at = edge === 'start' ? start : end; if (at == null) { timeError.textContent = edge === 'start' ? 'Nejprve vložte začátek.' : 'Nejprve vložte konec.'; return; } setEdge(edge, Math.max(0, at + delta)); }; row.append(b);
            }
            input.oninput = input.onchange = () => { try { if (!input.value.trim()) { if (edge === 'start') start = null; else end = null; invalidTimes.delete(edge); timeError.textContent = ''; update(); } else setEdge(edge, Model.parse(input.value)); } catch (e) { timeError.textContent = e.message; invalidTimes.set(edge, e.message); update(); } };
            fine.append(row);
        }
        function populate(value, initial = false) {
            mustCompare = false; pendingLatest = null;
            dialog.querySelector('.interval-reload').hidden = dialog.querySelector('.annotation-rebase').hidden = true;
            selected = value; kind = value?.kind || kind; invalidTimes.clear();
            start = value?.start_ms ?? draft.time_ms ?? currentTime();
            const capturedEnd = finish && value && value.end_ms == null && adapter?.canPlay?.() && draft.time_ms > start ? draft.time_ms : null;
            end = kind === 'note' ? null : value?.end_ms ?? capturedEnd ?? draft.end_time_ms ?? null;
            label.value = value?.source.body?.replace(/^[↑↓]$/, '') || draft.body || '';
            note = value?.note_text || ''; suggestedLabel = ''; fillOptions();
            choices.song.value = value ? value.song_id : latestList.default_song_id;
            choices.passage_type.value = value?.passage_type || 'custom';
            choices.parent.value = value ? value.source.parent_timestamp_id : parent_id;
            const parent = parentTake();
            if (kind === 'passage' && parent && (start < parent.start_ms || start >= parent.end_ms)) start = parent.start_ms;
            saved = !!value; justSaved = false;
            if (initial) baseline = state(capturedEnd == null ? {} : { end: value.end_ms });
            update(); reference();
        }
        populate(item, true);
        dialog.querySelector('.interval-context').textContent = latestList.source_filename || latestList.title || 'Nahrávka';
        const player = !playback ? null : panel ? {
            seek: ms => {
                if (root.Vz2TimestampPlayback?.state?.()?.adapter === adapter) root.Vz2TimestampPlayback.stop();
                adapter?.seek(ms);
            },
            fitRange: (from, to) => adapter?.fitRange?.(from, to),
            destroy: () => adapter?.setAnnotationRange?.(null)
        } : controls.transport(dialog.querySelector('.annotation-player'), adapter, latestList, () => ({ start, end: kind === 'note' ? null : end }), report);
        if (panel) adapter?.showWave?.();
        if (kind === 'passage' && parentTake()) player?.fitRange(parentTake().start_ms, parentTake().end_ms);
        const readiness = setInterval(() => {
            const ready = !!adapter?.canPlay?.();
            dialog.querySelectorAll('[data-capture]').forEach(b => b.disabled = busy || !ready);
        }, 200);
        dialog.querySelectorAll('[data-capture]').forEach(b => b.onclick = () => { if (adapter?.canPlay?.()) setEdge(b.dataset.capture, currentTime()); });
        const fineBox = dialog.querySelector('.annotation-fine');
        let fineEdge = 'start';
        dialog.querySelectorAll('[data-edit-time]').forEach(b => b.onclick = () => {
            fineEdge = b.dataset.editTime;
            fineBox.open = true;
            // Button adjustments are the primary interaction; typing requires an explicit tap.
            dialog.querySelector('.annotation-fine-' + fineEdge + ' button').focus({ preventScroll: true });
        });
        fineBox.addEventListener('toggle', () => {
            if (!fineBox.open && fineBox.contains(document.activeElement)) dialog.querySelector('[data-edit-time=' + fineEdge + ']').focus({ preventScroll: true });
        });
        label.oninput = update;
        choices.song.onChange(update);
        dialog.querySelector('.annotation-clear-end').onclick = () => { end = null; invalidTimes.delete('end'); timeError.textContent = ''; update(); };
        choices.existing.onChange(async value => {
            if (dirty() || busy) {
                choices.existing.value = selected?.timestamp_id || '';
                if (!(await permit(panel, panel ? null : owner))?.()) return;
            }
            populate(items().find(i => String(i.timestamp_id) === value) || null, true);
        });
        const suggestLabel = () => {
            if (selected || label.value && label.value !== suggestedLabel) return;
            const type = choices.passage_type.value, parent = choices.parent.value;
            const count = items().filter(i => i.kind === 'passage' && i.passage_type === type && String(i.source.parent_timestamp_id ?? '') === parent).length;
            suggestedLabel = type === 'custom' ? '' : Model.passageTypes[type] + (count ? ' ' + (count + 1) : ''); label.value = suggestedLabel;
        };
        choices.passage_type.onChange(() => { suggestLabel(); update(); });
        choices.parent.onChange(() => {
            const parent = parentTake();
            if (parent) {
                if (start == null || start < parent.start_ms || start >= parent.end_ms) start = parent.start_ms;
                end = null; invalidTimes.clear(); timeError.textContent = ''; report('');
                player?.seek(start);
                player?.fitRange(parent.start_ms, parent.end_ms);
            }
            update(); reference();
        });
        dialog.querySelector('.annotation-note-open').onclick = () => {
            noteDialog = make('dialog', null, 'annotation-note-dialog'); noteDialog.setAttribute('aria-labelledby', 'annotation-note-title');
            noteDialog.innerHTML = '<h2 id="annotation-note-title">Doplňující poznámka</h2><label>Text poznámky<textarea maxlength="4000" rows="5"></textarea></label><div><button type="button" class="note-cancel">Zrušit</button><button type="button" class="note-done">Hotovo</button></div>';
            const textarea = noteDialog.querySelector('textarea'); textarea.value = note;
            textarea.oninput = syncWarning;
            const close = async () => {
                if (textarea.value !== note) {
                    const choice = await chooseDraft();
                    if (choice === 'save') { note = textarea.value; update(); }
                    else if (choice !== 'discard') return;
                }
                noteDialog?.close();
            };
            noteDialog.querySelector('.note-cancel').onclick = close;
            noteDialog.querySelector('.note-done').onclick = () => { note = textarea.value; update(); noteDialog.close(); };
            noteDialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
            noteDialog.addEventListener('close', () => { noteDialog.remove(); noteDialog = null; syncWarning(); dialog.querySelector('.annotation-note-open').focus(); });
            document.body.append(noteDialog); noteDialog.showModal(); resize(); textarea.focus();
        };
        const close = async () => {
            if (busy) return;
            if ((await permit(panel, panel ? null : owner))?.()) dialog.close();
        };
        dialog.querySelector('.annotation-close').onclick = close;
        dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
        dialog.addEventListener('keydown', e => { if (panel && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
        const looperPassage = panel?.containerId === 'looper-timestamps' && kind === 'passage';
        const unsubscribe = Store.subscribe((value, write) => {
            if (Number(value.recording_id) !== Number(recording_id)) return;
            // Only our confirmed thumb can advance the draft by one revision.
            // A reload or any intervening edit must still require comparison.
            if (looperPassage && !mustCompare && write?.action === 'create' && root.Vz2Ratings.isRating(write)
                && write.timestamps_revision === revision && value.timestamps_revision === revision + 1) {
                revision = value.timestamps_revision;
            }
            latestList = value; fillOptions(); update(); reference();
        });
        const resize = () => {
            const viewport = root.visualViewport;
            const height = viewport?.height || innerHeight;
            dialog.classList.toggle('annotation-small', height < 650); dialog.classList.toggle('annotation-tiny', height < 420);
            if (noteDialog) { noteDialog.style.maxHeight = Math.max(100, height - 16) + 'px'; noteDialog.style.top = (viewport?.offsetTop || 0) + 8 + 'px'; }
            if (viewport && matchMedia('(max-width: 767px)').matches) { dialog.style.setProperty('--annotation-height', viewport.height + 'px'); dialog.style.setProperty('--annotation-top', viewport.offsetTop + 'px'); }
        };
        root.visualViewport?.addEventListener('resize', resize); root.visualViewport?.addEventListener('scroll', resize); root.addEventListener('resize', resize);
        const destroy = () => {
            if (disposed) return;
            disposed = true;
            if (panel) { panel.editorHost.hidden = true; panel.container.classList.remove('ts-editing'); }
            noteDialog?.close();
            clearInterval(readiness); unsubscribe(); player?.destroy(); Object.values(choices).forEach(c => c.destroy());
            root.visualViewport?.removeEventListener('resize', resize); root.visualViewport?.removeEventListener('scroll', resize); root.removeEventListener('resize', resize);
            const restoreFocus = dialog.contains(document.activeElement) || document.activeElement === document.body;
            dialog.remove();
            if (editors.get(panel) === owner) editors.delete(panel);
            if (active === owner) active = null;
            syncWarning();
            if (restoreFocus && !panel?.dead) previousFocus?.focus?.({ preventScroll: true });
        };
        owner.destroy = destroy;
        owner.stamp = () => JSON.stringify([state(), revision, [...invalidTimes], noteDialog?.querySelector('textarea').value]);
        owner.save = () => {
            if (noteDialog) { note = noteDialog.querySelector('textarea').value; noteDialog.close(); }
            return submit({ preventDefault() {} });
        };
        if (panel) editors.set(panel, owner);
        dialog.addEventListener('close', destroy);
        dialog.querySelector('.interval-reload').onclick = async () => {
            const reload = dialog.querySelector('.interval-reload');
            const original = selected;
            pendingLatest = null;
            reload.disabled = dialog.querySelector('.annotation-rebase').hidden = true;
            try {
                const latest = await Store.reload(recording_id);
                if (disposed || selected !== original || busy) return;
                pendingLatest = latestList = latest;
                const now = selected && Model.items(pendingLatest).find(i => i.id === selected.id);
                const comparison = dialog.querySelector('.interval-current'); comparison.hidden = false; comparison.replaceChildren();
                if (selected && !now) { comparison.textContent = 'Značka byla mezitím odstraněna. Váš rozepsaný text zůstává ve formuláři.'; pendingLatest = null; return; }
                comparison.append(make('strong', 'Aktuálně uložená verze'));
                if (now) {
                    for (const [title, value] of [['Název', now.label], ['Začátek', format(now.start_ms)], ['Konec', now.end_ms == null ? 'Nenastavený' : format(now.end_ms)], ['Skladba', now.song_title || 'Bez přiřazení'], ['Typ pasáže', Model.passageTypes[now.passage_type] || '—'], ['Úsek', items().find(i => i.id === now.parent_id)?.label || 'Samostatná pasáž'], ['Poznámka', now.note_text || '—']]) comparison.append(make('p', title + ': ' + value));
                } else {
                    comparison.append(make('p', 'Zkontrolujte, zda už značka není uložená.'));
                    for (const row of items().filter(i => i.kind === kind && i.start_ms === start))
                        comparison.append(make('p', format(row.start_ms) + ' · ' + row.label + ' ' + (row.note_text || '')));
                }
                dialog.querySelector('.annotation-rebase').hidden = false;
            } catch (e) { report(e.message); }
            finally { reload.disabled = false; }
        };
        dialog.querySelector('.annotation-rebase').onclick = () => {
            if (!pendingLatest || disposed || busy) return;
            const now = selected ? Model.items(pendingLatest).find(i => i.id === selected.id) : null;
            if (selected && !now || now && !now.can_edit || !selected && !pendingLatest.can_create) { report('K této změně již nemáte oprávnění.'); return; }
            selected = now; revision = pendingLatest.timestamps_revision; fillOptions();
            dialog.querySelector('.annotation-rebase').hidden = dialog.querySelector('.interval-reload').hidden = true;
            mustCompare = false; pendingLatest = null; update(); report('Zkontrolujte svoje údaje a znovu uložte.');
        };
        const enterPassages = async take => {
            if (!take || take.end_ms == null) { report('Úsek je uložený, ale pro pasáže je potřeba načíst jeho začátek a konec.'); return; }
            await new Promise(resolve => { dialog.addEventListener('close', resolve, { once: true }); dialog.close(); });
            await root.Vz2TimestampEditor.open({ recording_id, kind: 'passage', adapter, playback, list: latestList, parent_id: take.timestamp_id });
        };
        const submit = async (e, toPassages = false) => {
            e.preventDefault();
            if (mustCompare) { dialog.querySelector('.interval-reload').focus(); return; }
            if (busy || !toPassages && saved && !dirty()) return;
            if (toPassages && !latestList.can_create) { report('K přidání pasáže již nemáte oprávnění.'); return; }
            if (toPassages && !dirty() && shortcutTake()?.end_ms != null) {
                busy = true; update();
                try { await enterPassages(shortcutTake()); }
                catch (err) { report(err.message); }
                finally { busy = false; update(); }
                return;
            }
            timeError.textContent = ''; report('');
            if (start == null) { timeError.textContent = kind === 'note' ? 'Vložte čas poznámky.' : 'Vložte začátek.'; return; }
            if (toPassages && end == null) { timeError.textContent = 'Nejprve vložte konec úseku.'; return; }
            if (passageError()) { report(passageError()); return; }
            if (!selected && !latestList.can_create) { report('K přidání značky již nemáte oprávnění.'); return; }
            if (invalidTimes.size) { timeError.textContent = [...invalidTimes.values()][0]; dialog.querySelector('.annotation-fine').open = true; return; }
            if (kind !== 'note' && start != null && end != null && end <= start) { timeError.textContent = 'Konec musí být po začátku.'; (fineBox.open ? dialog.querySelector('.annotation-fine-end button') : dialog.querySelector('[data-edit-time=end]')).focus({ preventScroll: true }); return; }
            if (kind === 'note' && !label.value.trim()) { report('U poznámky vyplňte text.'); update(); label.focus(); return; }
            const fields = { timestamps_revision: revision, time_ms: start, body: label.value };
            if (selected) { fields.id = selected.timestamp_id; fields.revision = selected.source.revision; }
            if (kind !== 'note') Object.assign(fields, { kind: kind === 'take' ? 'song_start' : 'passage', end_time_ms: end, note_text: note,
                song_collection_id: kind === 'take' && choices.song.value ? Number(choices.song.value) : null,
                passage_type: kind === 'passage' ? choices.passage_type.value : null,
                parent_timestamp_id: kind === 'passage' && choices.parent.value ? Number(choices.parent.value) : null });
            const knownIds = new Set(items().map(i => i.timestamp_id));
            busy = true; update(); const buttons = [...form.querySelectorAll('button,input,textarea,select')]; buttons.forEach(b => b.disabled = true);
            try {
                if (looperPassage && panel.quickBusy) {
                    await Store.settle(recording_id);
                    if (disposed) return;
                    fields.timestamps_revision = revision;
                }
                latestList = await (kind === 'note' ? Store.saveNote(recording_id, fields) : Store.saveInterval(recording_id, fields));
                if (disposed) return;
                revision = latestList.timestamps_revision;
                const savedTake = kind === 'take' ? items().find(i => i.kind === 'take' && (fields.id ? i.timestamp_id === fields.id : !knownIds.has(i.timestamp_id) && i.start_ms === fields.time_ms && i.end_ms === fields.end_time_ms)) : null;
                lastSavedTakeId = savedTake?.timestamp_id ?? null;
                // A successful save starts a blank annotation without replacing the player or its waveform.
                const parentId = choices.parent.value;
                item = null; finish = false; draft = { time_ms: currentTime() }; pendingLatest = null;
                populate(null);
                choices.song.value = ''; choices.passage_type.value = 'custom'; choices.parent.value = kind === 'passage' ? parentId : ''; choices.existing.value = '';
                const parent = parentTake();
                if (kind === 'passage' && parent && (start < parent.start_ms || start >= parent.end_ms)) start = parent.start_ms;
                reference();
                baseline = state(); justSaved = true;
                dialog.querySelector('.annotation-fine').open = false;
                dialog.querySelector('.interval-current').hidden = dialog.querySelector('.interval-reload').hidden = dialog.querySelector('.annotation-rebase').hidden = true;
                if (toPassages) await enterPassages(savedTake);
            }
            catch (err) {
                mustCompare = err.status === 409 || !err.status || err.status >= 500;
                pendingLatest = null;
                report(err.message + (mustCompare && err.status !== 409 ? ' Před dalším zápisem porovnejte stav na serveru.' : ''));
                dialog.querySelector('.interval-reload').hidden = !mustCompare;
                dialog.querySelector('.annotation-rebase').hidden = true;
                error.scrollIntoView({ block: 'nearest' });
            }
            finally { busy = false; buttons.forEach(b => b.disabled = false); update(); }
        };
        form.onsubmit = e => submit(e);
        dialog.querySelector('.annotation-add-passages').onclick = e => submit(e, kind === 'take');
        if (panel) dialog.show(); else dialog.showModal();
        resize(); dialog.querySelector('.annotation-close').focus({ preventScroll: true });
    }
    root.Vz2TimestampEditor = {
        permit, chooseDraft,
        isOpen: () => !!active?.dialog.open || editors.size > 0,
        attach(panel) { panels.add(panel); },
        detach(panel) {
            panels.delete(panel);
            const editor = editors.get(panel);
            if (editor) { editor.dialog.close(); editor.destroy(); }
        },
        async leaveSource(adapter) {
            const editor = [...editors.values()].find(e => e.adapter === adapter) || active;
            if (opening) return false;
            if (!editor?.dialog.open || editor.adapter !== adapter) return true;
            if (!(await permit(editor.panel, editor.panel ? null : editor))?.()) return false;
            await new Promise(resolve => {
                editor.dialog.addEventListener('close', resolve, { once:true });
                editor.dialog.close();
            });
            return true;
        },
        canLeave() { return !active?.panel || !active.dialog.open || !active.busy() && (!active.dirty() || confirm('Zahodit rozepsané změny?')); },
        async open({ recording_id, kind = 'take', item_id = null, adapter = null, finish = false, draft = {}, list = null, parent_id = null, playback = true }) {
            if (opening) return;
            const panel = playback ? [...panels].find(p => !p.dead && Number(p.id) === Number(recording_id) && (!adapter || adapter === p.adapter)) : null;
            adapter = playback ? panel?.adapter || adapter : null;
            // Capture the opening position before loading data; explicit selection drafts take precedence.
            draft = { time_ms: Math.max(0, Math.round(adapter?.currentTimeMs?.() ?? 0)), ...draft };
            opening = true;
            try {
                const previous = panel ? editors.get(panel) : active;
                list = list || await Store.load(recording_id);
                if (panel?.dead) return;
                let item = item_id ? Model.items(list).find(i => i.id === item_id) : null;
                if (item_id && !item) throw Error('Značka již neexistuje.');
                if (item ? !item.can_edit : !list.can_create) throw Error('K úpravě nemáte oprávnění.');
                kind = item?.kind || kind;
                if (!['take', 'passage', 'note'].includes(kind)) throw Error('Vyberte úsek, pasáž nebo poznámku.');
                if (parent_id != null && !Model.items(list).some(i => i.kind === 'take' && i.timestamp_id === Number(parent_id) && i.end_ms != null)) throw Error('Vybraný úsek již nemá platný začátek a konec.');
                if (previous?.dialog.open && (!previous.panel || previous.panel === panel)) {
                    if (!panel || !(await permit(panel))?.()) { previous.dialog.focus(); return; }
                    list = Store.peek(recording_id) || list;
                    if (item_id) item = Model.items(list).find(i => i.id === item_id);
                    if (item_id ? !item?.can_edit : !list.can_create) throw Error('Značku již nelze upravit.');
                    previous.dialog.close();
                    previous.destroy();
                }
                mount({ recording_id, list, adapter, kind, item, finish, draft, parent_id, panel, playback });
            } finally { opening = false; }
        }
    };
    function warn(e) {
        if (atRisk()) { e.preventDefault(); e.returnValue = ''; }
    }
    function atRisk() { return Store.saving?.() || active?.dirty() || active?.busy() || [...editors.values()].some(e => e.dirty() || e.busy()); }
    function syncWarning() {
        if (atRisk()) window.addEventListener('beforeunload', warn);
        else window.removeEventListener('beforeunload', warn);
    }
})(window);
