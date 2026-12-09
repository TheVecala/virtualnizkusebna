(function () {
    'use strict';
    const data = document.getElementById('card-help-data');
    if (!data?.textContent.trim()) return;
    const catalog = JSON.parse(data.textContent);
    const cards = new Map(Object.entries(catalog.cards));
    const contexts = new Map(Object.entries(catalog.contexts));
    const storageKey = 'vz2:card-help:v1';
    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text != null) node.textContent = text;
        return node;
    };
    const icon = name => {
        const node = el('i', 'ti ti-' + name);
        node.setAttribute('aria-hidden', 'true');
        return node;
    };
    function button(label, cls, name) {
        const control = el('button', cls);
        control.type = 'button';
        if (name) control.append(icon(name));
        if (label) control.append(label);
        return control;
    }
    function paragraph(runs) {
        const node = el('p');
        for (const run of runs) node.append(typeof run === 'string' ? run : el('strong', null, run.strong));
        return node;
    }
    function mockControl(control) {
        if (control.type === 'range') {
            const range = el('input', 'card-help-range');
            range.type = 'range';
            range.min = '0'; range.max = '100'; range.value = control.value;
            range.setAttribute('aria-label', control.label);
            return range;
        }
        if (control.type === 'play') {
            const play = button('', 'card-help-play', 'player-play-filled');
            play.dataset.playSource = control.source;
            return play;
        }
        const style = { recording: 'recording-text-action', mixer: 'mt-channel-button' }[control.style] || '';
        return button(control.label, 'card-help-control ' + style, control.icon);
    }
    function example(block) {
        const row = el('div', 'card-help-example');
        const controls = el('div', 'card-help-controls');
        controls.inert = true;
        controls.append(...block.controls.map(mockControl));
        row.append(controls);
        if (block.title || block.runs) {
            const copy = el('div');
            if (block.title) copy.append(el('strong', null, block.title));
            if (block.runs) copy.append(paragraph(block.runs));
            row.append(copy);
        }
        return row;
    }
    function renderContent(card) {
        const body = el('div', 'card-help-content');
        for (const block of card.content) {
            switch (block.type) {
                case 'paragraph':
                    body.append(paragraph(block.runs));
                    break;
                case 'icon': {
                    const row = el('p', 'card-help-icon');
                    row.append(icon(block.name), block.label);
                    body.append(row);
                    break;
                }
                case 'example':
                    body.append(example(block));
                    break;
                case 'image': {
                    const image = el('img', 'card-help-image');
                    image.src = 'help/images/' + block.file;
                    image.alt = block.alt;
                    body.append(image);
                    break;
                }
                case 'download_flow': {
                    const flow = el('div', 'card-help-flow');
                    flow.append(icon('file-download'), icon('arrow-right'));
                    const rows = el('ul');
                    for (const entry of block.entries) {
                        const row = el('li');
                        const play = mockControl({ type: 'play', source: 'offline' });
                        play.inert = true;
                        row.append(play, entry);
                        rows.append(row);
                    }
                    flow.setAttribute('aria-label', 'Jedním stažením získáš tyto skladby');
                    flow.setAttribute('role', 'group');
                    flow.append(rows);
                    body.append(flow);
                    break;
                }
            }
        }
        return body;
    }

    let dialog, heading, topic, content, nav, back, home;
    let history = [], preview = false;
    function save() {
        if (preview) return;
        try { sessionStorage.setItem(storageKey, JSON.stringify(history)); } catch (_) { /* Storage is optional. */ }
    }
    function restore() {
        try {
            const stored = JSON.parse(sessionStorage.getItem(storageKey));
            if (Array.isArray(stored) && stored.length && stored.every(id => cards.has(id))) return stored;
        } catch (_) { /* A missing or unreadable history starts at the intro. */ }
        return [catalog.intro];
    }
    function navigate(id) {
        if (!cards.has(id)) return;
        history.push(id);
        save();
        render();
    }
    function render() {
        const card = cards.get(history.at(-1));
        heading.textContent = card?.title || 'Nápověda není dostupná';
        topic.textContent = card && catalog.areas[card.area] && card.area !== 'intro' ? ' · ' + catalog.areas[card.area] : '';
        content.replaceChildren(card ? renderContent(card) : el('p', null, 'Úvodní kartičku se nepodařilo načíst.'));
        nav.replaceChildren();
        for (const link of card?.links.slice(0, 3) || []) {
            if (!cards.has(link.target)) continue;
            const next = button(link.label, 'card-help-next');
            next.onclick = () => navigate(link.target);
            nav.append(next);
        }
        nav.hidden = !nav.childElementCount;
        back.disabled = history.length < 2;
        home.disabled = !cards.has(catalog.intro);
        dialog.scrollTop = 0;
        if (dialog.open) heading.focus({ preventScroll: true });
    }
    function createDialog() {
        dialog = el('dialog', 'card-help-dialog');
        dialog.id = 'card-help-dialog';
        dialog.dataset.theme = 'dark';
        dialog.setAttribute('aria-labelledby', 'card-help-title');
        const bar = el('div', 'card-help-bar');
        topic = el('span', 'card-help-topic');
        const label = el('div', 'card-help-label');
        label.append(icon('help-circle'), 'Nápověda', topic);
        const close = button('', 'card-help-close', 'x');
        close.setAttribute('aria-label', 'Zavřít nápovědu');
        close.title = 'Zavřít nápovědu';
        close.onclick = () => dialog.close();
        bar.append(label, close);
        heading = el('h2');
        heading.id = 'card-help-title';
        heading.tabIndex = -1;
        content = el('div', 'card-help-card');
        nav = el('div', 'card-help-links');
        nav.setAttribute('role', 'group');
        nav.setAttribute('aria-label', 'Další kartičky');
        const bottom = el('div', 'card-help-bottom');
        back = button('Zpět', null, 'arrow-left');
        home = button('Úvod', null, 'home');
        back.onclick = () => {
            if (history.length < 2) return;
            history.pop();
            save();
            render();
        };
        home.onclick = () => {
            history = [catalog.intro];
            save();
            render();
        };
        bottom.append(back, home);
        dialog.append(bar, heading, content, nav, bottom);
        // Keep shortcut handlers and click-away handlers of the underlying UI out of this dialog.
        // Let the browser handle Escape and restore focus to the opener.
        dialog.addEventListener('keydown', event => event.stopPropagation());
        dialog.addEventListener('click', event => event.stopPropagation());
        document.body.append(dialog);
    }
    function open(id, isPreview = false) {
        if (dialog?.open) return;
        preview = isPreview;
        history = id === undefined ? restore() : [cards.has(id) ? id : catalog.intro];
        save();
        render();
        dialog.showModal();
        dialog.scrollTop = 0;
        heading.focus({ preventScroll: true });
    }
    function openContext(key) {
        open(contexts.get(key)?.target || catalog.intro);
    }
    createDialog();
    document.addEventListener('click', event => {
        const trigger = event.target.closest('button[data-card-help]');
        if (!trigger) return;
        if (trigger.dataset.cardHelp) openContext(trigger.dataset.cardHelp);
        else {
            // The main menu closes before the delegated handler runs.
            trigger.closest('details')?.querySelector('summary')?.focus();
            open();
        }
    });
    window.Vz2CardHelp = {
        openContext,
        ...(data.dataset.admin !== undefined ? { catalog, renderContent, preview: id => open(id, true) } : {})
    };
}());
