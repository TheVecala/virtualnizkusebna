(function () {
    'use strict';
    const root = document.getElementById('file-browser');
    const find = id => root.querySelector('#' + id);
    const tree = find('file-tree');
    const filter = find('file-filter');
    const availability = find('file-availability');
    const status = find('file-count');
    const empty = find('file-empty');
    const rows = [...tree.querySelectorAll('[data-file-kind]')];
    const folders = [...tree.querySelectorAll('[data-file-folder]')];
    const preview = find('file-preview');
    const title = find('file-preview-title');
    const content = find('file-preview-content');
    const menus = [...tree.querySelectorAll('.file-actions')];
    let request, unfilteredOpen, updatePending = false;

    const mobile = matchMedia('(max-width: 767px)');
    const openSettings = document.getElementById('file-settings-open');
    const drawer = find('file-settings-drawer');
    const sidebar = find('file-settings-sidebar');
    const drawerSlot = find('file-settings-slot');
    const controls = find('file-settings-controls');

    function placeSettings() {
        const wasOpen = drawer.open;
        const target = mobile.matches ? drawerSlot : sidebar;
        if (!mobile.matches && wasOpen) drawer.close();
        if (controls.parentElement !== target) target.append(controls);
        if (!mobile.matches && wasOpen) filter.focus();
    }
    mobile.addEventListener('change', placeSettings);
    placeSettings();
    openSettings.onclick = () => {
        if (!mobile.matches || drawer.open) return;
        drawer.showModal();
        openSettings.setAttribute('aria-expanded', 'true');
    };
    drawer.addEventListener('close', () => {
        openSettings.setAttribute('aria-expanded', 'false');
        if (mobile.matches) openSettings.focus();
    });
    drawer.addEventListener('click', event => {
        if (event.target !== drawer) return;
        const bounds = drawer.getBoundingClientRect();
        if (event.clientX > bounds.right || event.clientX < bounds.left ||
            event.clientY > bounds.bottom || event.clientY < bounds.top) drawer.close();
    });

    function closeMenus(except) {
        for (const menu of menus) {
            if (menu.open && menu !== except) menu.open = false;
        }
    }

    document.addEventListener('click', event => closeMenus(event.target.closest('.file-actions')));
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const open = menus.find(menu => menu.open);
        if (!open) return;
        event.preventDefault();
        closeMenus();
        open.querySelector('summary').focus();
    });

    function applyFilter(revealMatches = false) {
        if (revealMatches) closeMenus();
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
            if (row.hidden) {
                if (!wasHidden) {
                    const menu = row.querySelector('.file-actions');
                    if (menu) menu.open = false;
                }
                continue;
            }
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
    for (const menu of menus) {
        const file = JSON.parse(menu.dataset.audio);
        const name = menu.querySelector('.file-name');
        const keep = menu.querySelector('.file-keep');
        const feedback = menu.querySelector('.file-action-status');
        let busy = false, saved = false;
        function updateAction() {
            keep.disabled = busy || saved;
            keep.textContent = saved ? 'V zařízení' : busy ? 'Stahuji…' : 'Podržet v zařízení';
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
                const text = button.hasAttribute('data-document') ? (await response.json()).version?.body : await response.text();
                if (request !== controller) return;
                if (typeof text !== 'string') throw new Error();
                const body = document.createElement('pre');
                body.textContent = text;
                content.replaceChildren(body);
            } catch (_) {
                if (request === controller) content.textContent = 'Soubor se nepodařilo otevřít.';
            }
        };
    }
})();
