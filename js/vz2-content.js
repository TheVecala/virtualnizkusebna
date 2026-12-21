(function () {
    'use strict';
    const titles = { lyrics_chords: 'Text a akordy', tablature: 'Tabulatura', rehearsal_starts: 'Začátky skladeb' };
    const isRehearsalNotes = (collection, kind) => kind === 'lyrics_chords' && collection.kind === 'rehearsal';
    const documentTitle = (collection, kind) => isRehearsalNotes(collection, kind) ? 'Zápis ze zkoušky' : titles[kind];
    const hasDocumentTitle = (collection, kind) => !isRehearsalNotes(collection, kind) && kind !== 'rehearsal_starts';
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    const button = (label, run) => { const b = make('button', label); b.type = 'button'; b.onclick = run; return b; };
    const iconButton = (label, icon, run) => {
        const b = button('', run), i = make('i', undefined, 'ti ti-' + icon);
        b.className = 'vz2-icon-button'; b.title = label; b.setAttribute('aria-label', label);
        i.setAttribute('aria-hidden', 'true'); b.append(i); return b;
    };
    const date = value => new Date(value).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague' });
    const author = (name, active) => name + (Number(active) === 0 ? ' (neaktivní účet)' : '');
    let current, ideas;
    async function api(query, fields) {
        const r = await fetch('php/ajax/vz2_content.php' + (fields ? '' : '?' + new URLSearchParams(query)), {
            method: fields ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
            headers: fields ? { 'Content-Type': 'application/json', 'X-CSRF-Token': window.VZ2.csrf } : {},
            body: fields ? JSON.stringify(fields) : undefined
        });
        let data;
        try { data = await r.json(); } catch (_) { throw new Error('Server nevrátil platnou odpověď. Ověřte připojení a přihlášení.'); }
        if (!r.ok || !data.ok) { const e = new Error(data.error || 'Operace selhala.'); e.status = r.status; throw e; }
        return data;
    }
    function close(ctx) {
        if (ctx.busy || (ctx.dirty && !confirm('Zahodit rozepsané změny?'))) return false;
        ctx.dialog.close(); ctx.dialog.remove(); if (current === ctx) current = null; syncWarning();
        if (previewCollection) mountPreviews(previewCollection);
        return true;
    }
    function start(title, helpContext) {
        if (current && !close(current)) return null;
        const dialog = make('dialog', undefined, 'vz2-content-dialog'), header = make('div', undefined, 'dialog-header');
        const ctx = { dialog, header, busy: false, dirty: false, status: make('p', 'Načítám…', 'error') };
        ctx.live = () => current === ctx && dialog.open;
        ctx.status.setAttribute('role', 'status');
        const closeButton = button('×', () => close(ctx));
        closeButton.className = 'modal-close'; closeButton.setAttribute('aria-label', 'Zavřít'); closeButton.title = 'Zavřít';
        header.append(make('h2', title));
        const help = window.Vz2CardHelp?.createTrigger(helpContext);
        if (help) header.append(help);
        header.append(closeButton);
        dialog.append(header, ctx.status); document.body.append(dialog); current = ctx;
        dialog.addEventListener('cancel', e => { e.preventDefault(); close(ctx); });
        dialog.showModal(); return ctx;
    }
    async function busy(ctx, fn) {
        if (ctx.busy) return;
        ctx.busy = true; syncWarning(); ctx.dialog.setAttribute('aria-busy', 'true');
        const controls = [...ctx.dialog.querySelectorAll('button,input,textarea')].map(n => [n,n.disabled]); controls.forEach(([n]) => n.disabled = true);
        try { await fn(); } catch (e) { if (ctx.live()) window.Vz2Notices.show(ctx.status, e.message, 'error'); }
        finally { ctx.busy = false; syncWarning(); ctx.dialog.removeAttribute('aria-busy'); controls.forEach(([n, disabled]) => n.disabled = disabled || n.classList.contains('permission-locked')); }
    }
    function startIdeas() {
        if (current && !close(current)) return null;
        const host = document.getElementById('ideas-workspace');
        const content = document.getElementById('ideas-write'), title = document.getElementById('ideas-title');
        const ctx = { dialog: content, busy: false, dirty: false, status: make('p', 'Načítám…', 'error') };
        ctx.status.setAttribute('role', 'status'); ctx.title = title; ctx.live = () => host.isConnected;
        content.append(ctx.status); ideas = ctx;
        window.Vz2Layout.showIdeas(); return ctx;
    }
    function warn(e) {
        if (atRisk()) { e.preventDefault(); e.returnValue = ''; }
    }
    function atRisk() { return current?.dirty || current?.busy || ideas?.dirty || ideas?.busy; }
    function syncWarning() {
        if (atRisk()) window.addEventListener('beforeunload', warn);
        else window.removeEventListener('beforeunload', warn);
    }
    async function openDocument(collection, kind) {
        const ctx = start(documentTitle(collection, kind) + ' — ' + collection.title, 'document_history'); if (!ctx) return;
        const query = { action: 'document', collection_id: collection.id, kind };
        const meta = make('p', '', 'vz2-attribution'), form = make('form');
        const title = hasDocumentTitle(collection, kind) ? make('input') : null;
        if (title) {
            const label = make('label', 'Název dokumentu');
            title.required = true; title.maxLength = 200; title.name = 'document_title';
            label.append(title); form.append(label);
        }
        const bodyLabel = make('label', 'Obsah'), body = make('textarea'); body.name = 'document_body'; body.rows = 14; body.spellcheck = false; body.required = true; bodyLabel.append(body);
        const save = make('button', 'Uložit'), saveClose = make('button', 'Uložit a zavřít'), compare = button('Načíst aktuální verzi k porovnání', compareLatest);
        save.type = saveClose.type = 'submit';
        compare.hidden = true;
        const comparison = make('pre', '', 'content-preview'); comparison.hidden = true;
        const generate = kind === 'rehearsal_starts' ? button('Předvyplnit ze začátků skladeb', async () => {
            if (body.value.trim() && !confirm('Nahradit obsah editoru návrhem z aktuálních značek? Uložená verze zůstane beze změny.')) return;
            await busy(ctx, async () => {
                const result = await api({ action: 'draft_from_starts', collection_id: collection.id });
                if (!ctx.live()) return;
                body.value = result.text; ctx.dirty = true; syncWarning();
                window.Vz2Notices.show(ctx.status, 'Návrh je v editoru. Upravte ho a uložte jako novou verzi.');
            });
            if (ctx.live() && ctx.dirty) body.focus();
        }) : null;
        const controls = make('div', undefined, 'toolbar');
        if (generate) controls.append(generate);
        controls.append(save, saveClose, compare);
        form.append(bodyLabel, controls);
        const history = make('section'), historyList = make('div'), preview = make('pre', '', 'content-preview'); preview.hidden = true;
        const restore = iconButton('Obnovit jako novou verzi', 'restore', restoreVersion); restore.hidden = true;
        const older = button('Starší verze', () => loadHistory(ctx.before)); older.hidden = true;
        const showHistory = button('Historie verzí', async () => {
            if (!history.hidden) { setHistoryVisible(false); return; }
            await loadHistory(null);
        });
        showHistory.hidden = true;
        history.id = 'document-version-history';
        showHistory.setAttribute('aria-controls', history.id);
        setHistoryVisible(false);
        ctx.header.classList.add('document-editor-header');
        ctx.header.insertBefore(showHistory, ctx.header.lastElementChild);
        history.append(historyList, older, preview, restore); ctx.dialog.append(meta, history, form, comparison);
        let state, viewed;
        form.addEventListener('input', () => { ctx.dirty = true; syncWarning(); });
        function setHistoryVisible(visible) {
            history.hidden = !visible;
            showHistory.setAttribute('aria-expanded', String(visible));
        }
        function showMeta() {
            meta.textContent = state.document ? 'Verze ' + state.document.current_revision + ' · vytvořil/a ' + author(state.document.author,state.document.author_active)
                + ' · upravil/a ' + author(state.document.editor,state.document.editor_active) + ' · ' + date(state.document.updated_at) : 'Dokument se vytvoří při prvním uložení.';
        }
        function assign(value) {
            state = value; body.value = value.version?.body || '';
            if (title) {
                title.value = value.document?.title || documentTitle(collection, kind);
                title.readOnly = !value.can_edit;
            }
            body.readOnly = !value.can_edit; for (const b of [save, saveClose, generate].filter(Boolean)) {
                b.hidden = false;
                window.Vz2Controls.permit(b, value.can_edit);
            }
            showHistory.hidden = !value.document;
            setHistoryVisible(false); historyList.replaceChildren();
            viewed = null; older.hidden = preview.hidden = restore.hidden = accept.hidden = true;
            ctx.dirty = false; syncWarning(); compare.hidden = comparison.hidden = true; window.Vz2Notices.show(ctx.status, ''); showMeta();
        }
        function fields(action) { return { action, collection_id: Number(collection.id), kind, document_id: state.document?.id ?? null, current_revision: state.document?.current_revision ?? 0 }; }
        async function compareLatest() {
            await busy(ctx, async () => {
                const latest = await api(query); if (!ctx.live()) return;
                const latestTitle = title && latest.document?.title;
                comparison.hidden = false; comparison.textContent = 'Aktuálně na serveru' + (latestTitle ? ' — ' + latestTitle : '') + '\n\n' + (latest.version?.body || '(Dokument zatím neexistuje.)');
                // Show the current content first; accepting its revision is a separate action.
                accept.hidden = false; ctx.latest = latest;
            });
        }
        const accept = button('Použít aktuální revizi pro můj text', () => {
            if (!ctx.latest || !confirm('Ponechat rozepsaný text a použít načtenou revizi pro další uložení?')) return;
            state = ctx.latest; showMeta(); accept.hidden = true; compare.hidden = true;
            window.Vz2Notices.show(ctx.status, 'Zkontrolujte porovnání a uložte svou novou verzi.');
        }); accept.hidden = true; ctx.dialog.append(accept);
        form.addEventListener('submit', async e => {
            e.preventDefault(); if (!state || ctx.busy) return;
            const closeAfterSave = e.submitter === saveClose; let saved = false;
            await busy(ctx, async () => {
                try {
                    const savedTitle = title?.value ?? (state.document?.title || documentTitle(collection, kind));
                    const result = await api(null,{ ...fields('document_save'), title: savedTitle, body: body.value });
                    assign(result); window.Vz2Notices.show(ctx.status, 'Nová verze uložena.', 'success'); saved = true;
                } catch (err) { compare.hidden = err.status !== 409; throw err; }
            });
            if (saved && closeAfterSave && ctx.live()) close(ctx);
        });
        async function loadHistory(before) {
            await busy(ctx, async () => {
                const result = await api({ ...query, action: 'history', ...(before ? { before } : {}) });
                if (!before) {
                    historyList.replaceChildren(); preview.hidden = restore.hidden = true; viewed = null;
                    setHistoryVisible(true); ctx.dialog.scrollTop = 0;
                }
                result.versions.forEach(v => {
                    const entry = button('Verze ' + v.revision, () => busy(ctx, async () => {
                        const old = await api({ ...query, revision: v.revision }); viewed = Number(v.revision);
                        preview.hidden = false; preview.textContent = 'Verze ' + viewed + '\n\n' + old.version.body; restore.hidden = false; window.Vz2Controls.permit(restore, state.can_edit);
                    }));
                    entry.append(make('small', author(v.author,v.author_active) + ' · ' + date(v.created_at), 'vz2-attribution'));
                    historyList.append(entry);
                });
                ctx.before = result.next_before; older.hidden = !ctx.before;
            });
        }
        async function restoreVersion() {
            if (!viewed || !confirm('Obnovit verzi ' + viewed + ' jako novou verzi dokumentu?' + (ctx.dirty ? ' Rozepsané změny ve formuláři se nahradí.' : ''))) return;
            await busy(ctx, async () => {
                try { assign(await api(null,{ ...fields('document_restore'), source_revision: viewed })); window.Vz2Notices.show(ctx.status, 'Obnoveno jako nová verze.', 'success'); }
                catch (err) { compare.hidden = err.status !== 409; throw err; }
            });
        }
        await busy(ctx, async () => { assign(await api(query)); });
    }
    async function openDiscussion(scope, thread, editing = null) {
        const isIdeas = scope.scope === 'ideas';
        if (isIdeas && ideas) { window.Vz2Layout.showIdeas(); return; }
        const composeOnly = Boolean(thread);
        const heading = editing ? 'Upravit příspěvek' : 'Napsat příspěvek';
        const ctx = isIdeas ? startIdeas() : start(composeOnly ? heading + ' — ' + thread.title : 'Diskuse', 'discussion'); if (!ctx) return;
        const form = make('form'), label = make('label', editing ? 'Upravit příspěvek' : 'Nový příspěvek'), body = make('textarea');
        body.rows = 5; body.name = 'post_body'; body.required = true; body.value = editing?.body || ''; label.append(body);
        const save = make('button', editing ? 'Uložit úpravu' : 'Odeslat'), cancel = button('Zrušit úpravu', () => reset()), compare = button('Načíst aktuální příspěvek', compareLatest), comparison = make('pre', '', 'content-preview');
        const accept = button('Použít aktuální revizi pro můj text', () => {
            if (ctx.latest && confirm('Ponechat rozepsaný text a použít načtenou revizi pro další uložení?')) { editing = ctx.latest; accept.hidden = compare.hidden = true; window.Vz2Notices.show(ctx.status, 'Zkontrolujte porovnání a uložte svou úpravu.'); }
        });
        const actions = make('div', undefined, 'toolbar'); actions.append(save,cancel,compare);
        cancel.hidden = compare.hidden = comparison.hidden = accept.hidden = true; form.append(label,actions,comparison,accept);
        ctx.dialog.append(form);
        body.addEventListener('input', () => { ctx.dirty = true; syncWarning(); });
        function reset(force = false) {
            if (!force && ctx.dirty && !confirm('Zahodit rozepsaný příspěvek?')) return false;
            editing = null; body.value = ''; ctx.dirty = false; syncWarning(); save.textContent = 'Odeslat'; label.firstChild.textContent = 'Nový příspěvek';
            cancel.hidden = compare.hidden = comparison.hidden = accept.hidden = true; return true;
        }
        async function compareLatest() {
            if (!editing) return;
            await busy(ctx, async () => {
                const result = await api({ action: 'discussion', thread_id: thread.id, post_id: editing.id });
                ctx.latest = result.posts[0]; comparison.textContent = 'Aktuální příspěvek:\n\n' + ctx.latest.body; comparison.hidden = accept.hidden = false;
            });
        }
        async function load(before) {
            await busy(ctx, async () => {
                const result = await api({ action: 'discussion', ...(thread ? { thread_id: thread.id } : scope), ...(before ? { before } : {}) });
                thread = result.thread; (ctx.title || ctx.dialog.querySelector('h2')).textContent = thread.global_key === 'ideas' ? 'Nápady' : 'Diskuse — ' + thread.title;
                if (ctx.status.textContent === 'Načítám…') window.Vz2Notices.show(ctx.status, '');
                label.hidden = !result.can_create;
                window.Vz2Controls.permit(save, result.can_create);
                if (!before) list.replaceChildren();
                if (!before && !result.posts.length) list.append(make('p','Zatím žádné příspěvky.'));
                result.posts.forEach(p => {
                    const item = make('article'); item.dataset.postId = p.id;
                    item.append(make('p',p.body), postAttribution(p));
                    const controls = make('div',undefined,'toolbar');
                    if (!p.can_edit) controls.append(window.Vz2Controls.locked('Upravit'));
                    if (p.can_edit) controls.append(button('Upravit', () => {
                        if (!reset()) return; if (isIdeas) document.querySelector('[data-idea-section=write]').click(); editing = p; body.value = p.body; save.textContent = 'Uložit úpravu'; label.firstChild.textContent = 'Upravit příspěvek'; cancel.hidden = false; body.focus();
                    }));
                    if (!p.can_delete) controls.append(window.Vz2Controls.locked('Smazat'));
                    if (p.can_delete) controls.append(button('Smazat', async () => {
                        if (!confirm('Smazat tento příspěvek?')) return;
                        let deleted = false;
                        await busy(ctx, async () => { await api(null,{action:'post_delete',thread_id:thread.id,post_id:p.id,revision:p.revision}); deleted = true; });
                        if (deleted) { if (editing?.id === p.id) reset(true); await load(); }
                    }));
                    item.append(controls); list.append(item);
                }); ctx.before = result.next_before; older.hidden = !ctx.before;
            });
        }
        form.addEventListener('submit', async e => {
            e.preventDefault(); if (!thread || save.disabled) return;
            let saved = false;
            await busy(ctx, async () => {
                try { await api(null,{action:editing?'post_update':'post_create',thread_id:thread.id,body:body.value,...(editing?{post_id:editing.id,revision:editing.revision}:{})}); reset(true); saved = true; window.Vz2Notices.show(ctx.status, 'Příspěvek uložen.', 'success'); }
                catch (err) { compare.hidden = err.status !== 409; throw err; }
            });
            if (saved && composeOnly) close(ctx);
            else if (saved) await load();
        });
        if (composeOnly) {
            ctx.dialog.classList.add('post-composer');
            window.Vz2Notices.show(ctx.status, '');
            body.focus();
            return;
        }
        const list = make('div', undefined, 'content-posts'), older = button('Starší příspěvky', () => load(ctx.before)); older.hidden = true;
        const feed = isIdeas ? document.getElementById('ideas-shared') : ctx.dialog;
        if (isIdeas) {
            const reload = document.getElementById('ideas-reload');
            reload.onclick = async () => {
                reload.disabled = true;
                try { await load(); }
                finally { reload.disabled = false; }
            };
            feed.append(make('h3', 'Společná fronta nápadů'));
        } else feed.append(iconButton('Obnovit příspěvky', 'refresh', () => load()));
        feed.append(list,older);
        await load();
    }
    let previewCollection, previewSerial = 0, rehearsalPanels = [];
    function postAttribution(post) {
        return make('small', author(post.author, post.author_active) + ' · ' + date(post.created_at)
            + (post.revision > 1 ? ' · upravil/a ' + author(post.editor, post.editor_active) + ' · ' + date(post.updated_at) : ''), 'vz2-attribution');
    }
    function mountPreviews(collection, scroll = {}, recordings) {
        previewCollection = collection;
        const serial = ++previewSerial;
        const live = () => serial === previewSerial;
        const reloads = {};
        for (const id of ['lyrics', 'tablature', 'discussion']) {
            const reload = document.getElementById(id + '-reload');
            reload.onclick = null;
            reload.disabled = !collection;
            reloads[id] = reload;
        }
        const rehearsalPanel = collection?.kind === 'rehearsal' || (!collection && document.body.dataset.collectionKind === 'rehearsal');
        document.getElementById('song-map-content').hidden = rehearsalPanel;
        document.getElementById('tablature-actions').hidden = rehearsalPanel;
        const timestamps = document.getElementById('rehearsal-timestamps');
        timestamps.hidden = !rehearsalPanel;
        if (recordings) {
            rehearsalPanels.forEach(panel => panel.destroy());
            timestamps.replaceChildren();
            const panels = rehearsalPanels = recordings.map(({ id, name }) =>
                window.Vz2Timestamps.mount(timestamps, id, null, { title: name,
                    onEdit: () => window.Vz2App.openTimestampEditor(id) }));
            if (rehearsalPanel && !panels.length) timestamps.append(make('p', collection ? 'Tato zkouška zatím nemá žádné nahrávky.' : 'Vyberte zkoušku.', 'muted'));
            if (scroll.tablature) void Promise.all(panels.map(panel => panel.ready)).then(() => {
                if (panels === rehearsalPanels) timestamps.parentElement.scrollTop = scroll.tablature;
            });
        }
        if (rehearsalPanel) {
            reloads.tablature.disabled = !rehearsalPanels.length;
            reloads.tablature.onclick = async () => {
                reloads.tablature.disabled = true;
                try { await Promise.all(rehearsalPanels.map(panel => panel.load())); }
                finally { if (live()) reloads.tablature.disabled = false; }
            };
        } else {
            window.Vz2SongMap.mount(collection);
            reloads.tablature.onclick = async () => {
                reloads.tablature.disabled = true;
                try { await window.Vz2SongMap.reload(); }
                finally { if (live()) reloads.tablature.disabled = false; }
            };
        }
        const hosts = ['lyrics', 'discussion'].map(id => document.getElementById(id + '-content'));
        const actionHosts = ['lyrics', 'discussion'].map(id => document.getElementById(id + '-actions'));
        actionHosts.forEach(host => host.replaceChildren());
        hosts.forEach(host => host.replaceChildren(make('p', collection ? 'Načítám…' : 'Vyberte skladbu nebo zkoušku.', 'muted')));
        if (!collection) return;
        const lyrics = hosts[0], lyricsKind = 'lyrics_chords', lyricsReload = reloads.lyrics;
        const edit = button('Otevřít', () => openDocument(collection, lyricsKind));
        const lyricsError = make('p'), discussionError = make('p');
        const text = make('pre', '', 'document-preview'), lyricsStatus = make('p', 'Načítám…', 'muted');
        actionHosts[0].replaceChildren(edit);
        lyrics.replaceChildren(lyricsStatus, text);
        async function loadLyrics(scrollTop = scroll.lyrics || 0) {
            if (lyricsReload.disabled) return;
            lyricsReload.disabled = true;
            try {
                const result = await api({ action: 'document', collection_id: collection.id, kind: lyricsKind });
                if (!live()) return;
                window.Vz2Notices.show(lyricsError, '');
                edit.textContent = result.can_edit ? 'Upravit' : 'Otevřít';
                if (result.document) {
                    const title = hasDocumentTitle(collection, lyricsKind) && result.document.title;
                    lyricsStatus.textContent = title ? title + ' · verze ' + result.document.current_revision : 'Verze ' + result.document.current_revision;
                } else lyricsStatus.textContent = 'Zatím bez dokumentu.';
                text.textContent = result.version?.body || '';
                lyrics.scrollTop = scrollTop;
            } catch (e) {
                if (!live()) return;
                if (lyricsStatus.textContent === 'Načítám…') lyricsStatus.textContent = '';
                window.Vz2Notices.retry(lyricsError, e.message, lyrics, () => loadLyrics(scrollTop));
            } finally { if (live()) lyricsReload.disabled = false; }
        }
        lyricsReload.onclick = () => loadLyrics(lyrics.scrollTop);
        void loadLyrics();
        const host = hosts[1], status = make('p', 'Načítám…', 'muted'), posts = make('div', '', 'content-posts');
        const scope = { collection_id: collection.id };
        let before, thread, loading = false;
        const older = button('Starší příspěvky', () => loadDiscussion(before)); older.hidden = true;
        const write = button('Napsat příspěvek', () => openDiscussion(scope, thread)); write.hidden = true;
        write.setAttribute('aria-haspopup', 'dialog');
        actionHosts[1].replaceChildren(write);
        host.replaceChildren(status, posts, older);
        const reload = reloads.discussion;
        reload.onclick = () => loadDiscussion(undefined, host.scrollTop);
        async function loadDiscussion(cursor, scrollTop = scroll.discussion || 0) {
            if (loading) return;
            loading = true; older.disabled = reload.disabled = true;
            try {
                const result = await api({ action: 'discussion', ...scope, ...(cursor ? { before: cursor } : {}) });
                if (!live()) return;
                thread = result.thread;
                write.hidden = false; window.Vz2Controls.permit(write, result.can_create);
                window.Vz2Notices.show(discussionError, '');
                status.textContent = !cursor && !result.posts.length ? 'Zatím žádné příspěvky.' : '';
                if (!cursor) posts.replaceChildren();
                result.posts.forEach(p => {
                    const item = make('article');
                    item.append(make('p', p.body), postAttribution(p));
                    const controls = make('div', undefined, 'toolbar');
                    if (!p.can_edit) controls.append(window.Vz2Controls.locked('Upravit'));
                    if (p.can_edit) {
                        const edit = button('Upravit', () => openDiscussion(scope, thread, p));
                        edit.setAttribute('aria-haspopup', 'dialog');
                        controls.append(edit);
                    }
                    if (!p.can_delete) controls.append(window.Vz2Controls.locked('Smazat'));
                    if (p.can_delete) {
                        const remove = button('Smazat', async () => {
                            if (!confirm('Smazat tento příspěvek?')) return;
                            controls.querySelectorAll('button').forEach(b => b.disabled = true);
                            try {
                                await api(null, { action: 'post_delete', thread_id: thread.id, post_id: p.id, revision: p.revision });
                                if (!live()) return;
                                item.remove();
                                if (!posts.childElementCount && !before) status.textContent = 'Zatím žádné příspěvky.';
                            } catch (e) {
                                if (live()) window.Vz2Notices.show(discussionError, e.message, 'error', host);
                            } finally {
                                controls.querySelectorAll('button:not(.permission-locked)').forEach(b => b.disabled = false);
                            }
                        });
                        controls.append(remove);
                    }
                    if (controls.childElementCount) item.append(controls);
                    posts.append(item);
                });
                before = result.next_before; older.hidden = !before;
                if (!cursor) host.scrollTop = scrollTop;
            } catch (e) {
                if (!live()) return;
                if (status.textContent === 'Načítám…') status.textContent = '';
                window.Vz2Notices.retry(discussionError, e.message, host, () => loadDiscussion(cursor, scrollTop));
            } finally { loading = false; older.disabled = false; if (live()) reload.disabled = false; }
        }
        loadDiscussion();
    }
    window.Vz2Content = { openDocument, openDiscussion, mountPreviews };
}());
