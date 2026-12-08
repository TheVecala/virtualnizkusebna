(function () {
    'use strict';
    const tree = document.getElementById('file-tree');
    const filter = document.getElementById('file-filter');
    const status = document.getElementById('file-count');
    const rows = [...tree.querySelectorAll('[data-file-kind]')];
    const folders = [...tree.querySelectorAll('[data-file-folder]')];
    const preview = document.getElementById('file-preview');
    const title = document.getElementById('file-preview-title');
    const content = document.getElementById('file-preview-content');
    let player, request, unfilteredOpen;

    function applyFilter() {
        const kind = filter.value;
        const filtered = kind !== 'all';
        if (filtered && !unfilteredOpen) unfilteredOpen = folders.map(folder => folder.firstElementChild.open);
        let count = 0;
        for (const row of rows) {
            row.hidden = filtered && row.dataset.fileKind !== kind;
            if (!row.hidden) count++;
        }
        // A directory stays visible only when it contains a matching file.
        const visibleFolders = new Set();
        for (const row of rows) {
            if (row.hidden) continue;
            for (let folder = row.parentElement.closest('[data-file-folder]'); folder; folder = folder.parentElement.closest('[data-file-folder]')) {
                visibleFolders.add(folder);
                if (filtered) folder.firstElementChild.open = true;
            }
        }
        folders.forEach((folder, index) => {
            folder.hidden = !visibleFolders.has(folder);
            if (!filtered && unfilteredOpen) folder.firstElementChild.open = unfilteredOpen[index];
        });
        if (!filtered) unfilteredOpen = null;
        tree.hidden = count === 0;
        status.textContent = count ? count + (count === 1 ? ' soubor' : count < 5 ? ' soubory' : ' souborů') : 'Žádné soubory k zobrazení.';
    }
    filter.addEventListener('change', applyFilter);
    applyFilter();

    for (const button of document.querySelectorAll('[data-fold]')) {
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
        player?.destroy();
        player = null;
        content.replaceChildren();
    }
    preview.addEventListener('close', closeContent);
    window.addEventListener('pagehide', () => player?.audio.pause());

    for (const row of rows) {
        const button = row.querySelector('[data-audio]');
        if (!button) continue;
        const file = JSON.parse(button.dataset.audio);
        const name = row.querySelector('.file-name');
        window.Vz2Downloads.markLocal(name, [file], source => window.Vz2Downloads.playSource(button, source));
        button.onclick = () => {
            closeContent();
            title.textContent = name.textContent;
            player = window.Vz2Audio.mountFile(file, { label: title.textContent, inlineControls: true, knownDurationMs: file.duration_ms });
            content.append(player.root);
            preview.showModal();
            void player.play();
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
