(function () {
    'use strict';
    const root = document.getElementById('file-browser');
    const find = id => root.querySelector('#' + id);
    const tree = find('file-tree');
    const filter = find('file-filter');
    const availability = find('file-availability');
    const controls = find('file-settings-controls');
    const status = find('file-count');
    const empty = find('file-empty');
    const rows = [...tree.querySelectorAll('[data-file-kind]')];
    const folders = [...tree.querySelectorAll('[data-file-folder]')];
    const preview = find('file-preview');
    const title = find('file-preview-title');
    const content = find('file-preview-content');
    const menus = [...tree.querySelectorAll('.file-actions')];
    let request, unfilteredOpen, updatePending = false;

    function applyFilter(revealMatches = false) {
        const kind = filter.value;
        const source = availability.value;
        const filtered = kind !== 'all' || source !== 'all';
        if (filtered && !unfilteredOpen) unfilteredOpen = folders.map(folder => folder.firstElementChild.open);

        let count = 0;
        const visibleFolders = new Set();
        for (const row of rows) {
            const wasHidden = row.hidden;
            const onDevice = row.dataset.deviceSource === 'offline';
            const matchesKind = kind === 'all' || row.dataset.fileKind === kind;
            row.hidden = !matchesKind || (source !== 'all' && onDevice !== (source === 'offline'));
            if (row.hidden) continue;
            count++;
            // Keep only directories containing a match. Cache changes open only new matches.
            for (let folder = row.parentElement.closest('[data-file-folder]'); folder; folder = folder.parentElement.closest('[data-file-folder]')) {
                visibleFolders.add(folder);
                if (filtered && (revealMatches || wasHidden)) folder.firstElementChild.open = true;
            }
        }
        folders.forEach((folder, index) => {
            folder.hidden = !visibleFolders.has(folder);
            if (!filtered && unfilteredOpen) folder.firstElementChild.open = unfilteredOpen[index];
        });
        if (!filtered) unfilteredOpen = null;
        tree.hidden = count === 0;
        empty.hidden = count !== 0;
        status.textContent = count + (count === 1 ? ' soubor' : count >= 2 && count <= 4 ? ' soubory' : ' souborů');
    }

    for (const select of [filter, availability]) select.addEventListener('change', () => applyFilter(true));
    applyFilter(true);

    function refreshAvailability() {
        if (availability.value === 'all' || updatePending) return;
        updatePending = true;
        queueMicrotask(() => {
            updatePending = false;
            applyFilter();
        });
    }

    for (const button of controls.querySelectorAll('[data-fold]')) {
        button.onclick = () => {
            for (const folder of folders) {
                if (folder.hidden) continue;
                folder.firstElementChild.open = button.dataset.fold === 'expand'
                    || (button.dataset.fold === 'subfolders' && folder.parentElement === tree);
            }
        };
    }

    function closeContent() {
        request?.abort();
        request = null;
        content.replaceChildren();
    }
    preview.addEventListener('close', closeContent);
    for (const [index,menu] of menus.entries()) {
        const file = JSON.parse(menu.dataset.audio);
        const name = menu.querySelector('.file-name');
        const keep = menu.querySelector('.file-keep');
        const trigger = menu.firstElementChild;
        const feedback = menu.querySelector('.file-action-status');
        let manager, caption;
        // A large directory tree only needs dialogs for files actually opened.
        trigger.onclick = () => {
            if (manager) return manager.open();
            manager = window.Vz2RecordingDialog.create({id:'file-actions-' + index, name:name.textContent, helpKey:'files'});
            trigger.setAttribute('aria-controls', manager.dialog.id);
            const editor = menu.querySelector('a[href*="view="]');
            const looper = editor && new URL(editor.href).searchParams.get('view') === 'looper';
            if (editor) manager.add(manager.work, editor, looper ? 'looper' : 'adjustments-horizontal');
            keep.dataset.stay = '';
            caption = manager.add(manager.access, keep, 'wifi-off');
            const share = window.Vz2Share;
            if (looper && file.sha256 && share?.available) {
                const params = new URL(editor.href).searchParams;
                const target = {page:'index.php', ...share.physical(Number(params.get('recording_id')), file),
                    collection_id:Number(params.get('collection_id')), target:'recording', view:'looper'};
                const send = document.createElement('button');
                send.type = 'button';
                send.onclick = () => share.present([{label:'Nahrávka',target}]);
                manager.add(manager.access, send, 'share', 'Sdílet');
            }
            manager.add(manager.access, menu.querySelector('a'), 'download');
            manager.access.append(feedback);
            updateAction();
            manager.open();
        };
        let busy = false, saved = false;
        function updateAction() {
            if (!caption) return;
            keep.disabled = busy || saved;
            caption.textContent = saved ? 'V zařízení' : busy ? 'Stahuji…' : 'Podržet v zařízení';
        }
        const row = menu.closest('.file-entry');
        window.Vz2Downloads.markLocal(name, [file], source => {
            saved = source === 'offline';
            updateAction();
            if (row.dataset.deviceSource !== source) {
                row.dataset.deviceSource = source;
                refreshAvailability();
            }
        });
        keep.onclick = async () => {
            busy = true;
            feedback.hidden = true;
            updateAction();
            try {
                await window.Vz2Downloads.enqueue(file);
                saved = true;
            } catch (_) {
                feedback.hidden = false;
                feedback.textContent = 'Soubor se nepodařilo uložit.';
            } finally {
                busy = false;
                updateAction();
            }
        };
    }

    for (const button of tree.querySelectorAll('[data-preview]')) {
        button.onclick = async () => {
            closeContent();
            title.textContent = button.textContent;
            content.textContent = 'Načítám soubor…';
            preview.showModal();
            const controller = new AbortController();
            request = controller;
            try {
                const response = await fetch(button.dataset.preview, { signal: controller.signal, cache: 'no-store' });
                if (!response.ok) throw new Error();
                const doc = button.hasAttribute('data-document') ? await response.json() : null;
                const text = doc ? doc.version?.body : await response.text();
                if (request !== controller) return;
                if (typeof text !== 'string') throw new Error();
                if (doc?.kind === 'song_map') {
                    content.replaceChildren(window.Vz2BeatScore.mapPreview(text));
                    return;
                }
                const body = document.createElement('pre');
                body.textContent = text;
                content.replaceChildren(body);
            } catch (_) {
                if (request === controller) content.textContent = 'Soubor se nepodařilo otevřít.';
            }
        };
    }
})();
