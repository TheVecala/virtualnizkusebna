(function () {
    'use strict';
    const data = document.getElementById('card-help-data');
    if (!data?.textContent.trim()) return;
    const catalog = JSON.parse(data.textContent);
    const { ui } = catalog;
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
        const node = el('i', name.startsWith('punk-') ? 'punk ' + name : 'ti ti-' + name);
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
        for (const run of runs) {
            if (typeof run === 'string') {
                node.append(run);
                continue;
            }
            const strong = el('strong', null, run.strong);
            if (run.icon) strong.append(icon(run.icon));
            node.append(strong);
        }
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
        const sample = button(control.label, 'card-help-control', control.icon);
        if (control.highlight) sample.classList.add('card-help-highlight');
        if (control.stored) sample.dataset.playSource = 'offline';
        return sample;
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
    function svgElement(tag, attributes) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
        return node;
    }
    function illustration(block) {
        const art = catalog.art[block.art];
        const host = el('div', 'card-help-art');
        host.dataset.art = block.art;
        const image = el('img', 'card-help-image');
        image.src = 'help/images/' + art.file;
        image.alt = block.alt;
        host.append(image);
        if (art.labels.length) {
            const overlay = svgElement('svg', { viewBox: '0 0 ' + art.viewBox.join(' '), 'aria-hidden': 'true' });
            // Allow full rehearsal and song names in the highlighted badges.
            if (art.badge) {
                const [x, y, width, height] = art.badge;
                overlay.append(svgElement('rect', { x, y, width, height, rx: 4, fill: '#1d221c', stroke: '#bbc987' }));
            }
            for (const { x, y, anchor, label } of art.labels) {
                const text = svgElement('text', { x, y, 'text-anchor': anchor });
                text.textContent = label;
                overlay.append(text);
            }
            host.append(overlay);
        }
        return host;
    }
    function iconRows(block) {
        const group = el('div', block.type === 'comparison' ? 'card-help-comparison' : 'card-help-icon-rows');
        for (const item of block.items) {
            const row = el('div', 'card-help-icon-row');
            const copy = el('div');
            copy.append(el('strong', null, item.title), item.runs ? paragraph(item.runs) : el('p', null, item.caption));
            row.append(icon(item.icon), copy);
            group.append(row);
        }
        return group;
    }
    function matrixExample(block) {
        const table = el('table', 'card-help-matrix');
        const header = table.createTHead().insertRow();
        for (const name of [block.axis, ...block.rehearsals]) {
            const cell = el('th', null, name);
            cell.scope = 'col';
            header.append(cell);
        }
        const body = table.createTBody();
        block.songs.forEach((name, index) => {
            const row = body.insertRow();
            const title = el('th', null, name);
            title.scope = 'row';
            row.append(title);
            for (const count of block.counts[index]) {
                row.insertCell().append(el('span', count ? 'card-help-matrix-count' : 'card-help-matrix-empty', count || '—'));
            }
        });
        return table;
    }
    function mapExample(block) {
        const map = el('div', 'card-help-map');
        if (block.sections.every(section => section.bars.length === 1)) map.classList.add('card-help-legend');
        map.setAttribute('role', 'img');
        map.setAttribute('aria-label', block.alt);
        const meter = { numerator: 4, denominator: 4, groups: [1, 1, 1, 1] };
        for (const section of block.sections) {
            const bars = el('div', 'card-help-map-bars');
            for (const symbol of section.bars) {
                const mark = { fill: { unit: 4, state: 'fill' }, pause: { unit: 3, state: 'pause' }, crash: { unit: 1, crash: true } }[symbol];
                const kind = { stop: 'stop', rest: 'pause' }[symbol] || 'rhythm';
                bars.append(window.Vz2SongMapSvg.render({ kind, base: symbol === 'ride' ? 'ride' : 'hihat', meter, marks: mark ? [mark] : [] }));
            }
            map.append(el('div', 'card-help-map-title', section.title), bars);
        }
        return map;
    }

    function renderContent(card) {
        const body = el('div', 'card-help-content');
        for (const block of card.content) {
            switch (block.type) {
                case 'paragraph':
                    body.append(paragraph(block.runs));
                    break;
                case 'warning': {
                    const warning = el('div', 'card-help-warning');
                    warning.append(icon('alert-triangle'), paragraph(block.runs));
                    body.append(warning);
                    break;
                }
                case 'icon': {
                    const row = el('p', 'card-help-icon');
                    row.append(icon(block.name), block.label);
                    body.append(row);
                    break;
                }
                case 'example':
                    body.append(example(block));
                    break;
                case 'image':
                    body.append(illustration(block));
                    break;
                case 'icon_rows':
                case 'comparison':
                    body.append(iconRows(block));
                    break;
                case 'matrix_example':
                    body.append(matrixExample(block));
                    break;
                case 'song_map':
                    body.append(mapExample(block));
                    break;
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
                    flow.setAttribute('aria-label', ui.download_flow);
                    flow.setAttribute('role', 'group');
                    flow.append(rows);
                    body.append(flow);
                    break;
                }
            }
        }
        return body;
    }

    function createNavigation(hasCard, intro) {
        let path = [], preview = false;
        function save() {
            if (preview) return;
            try { sessionStorage.setItem(storageKey, JSON.stringify(path)); } catch (_) { /* Storage is optional. */ }
        }
        function restore() {
            try {
                const stored = JSON.parse(sessionStorage.getItem(storageKey));
                if (Array.isArray(stored) && stored.length && stored.every(hasCard)) return stored;
            } catch (_) { /* A missing or unreadable history starts at the intro. */ }
            return [intro];
        }
        return {
            get current() { return path.at(-1); },
            get canGoBack() { return path.length > 1; },
            open(id, isPreview) {
                preview = isPreview;
                path = id === undefined ? restore() : [hasCard(id) ? id : intro];
                save();
            },
            visit(id) {
                if (!hasCard(id)) return;
                path.push(id);
                save();
            },
            back() {
                if (path.length > 1) path.pop();
                save();
            },
            home() {
                path = [intro];
                save();
            },
        };
    }

    const history = createNavigation(id => cards.has(id), catalog.intro);
    const guide = catalog.guide;
    // null is ordinary help. The guide never writes to the ordinary session history.
    let route = null, step = -1;
    const guideHistory = [];
    function guideStep(index) {
        if (index > step && step >= 0) guideHistory.push(step);
        step = index;
        if (step < 0 || step >= route.length) {
            guideHistory.length = 0;
            route = [];
            step = -1;
        }
        render();
    }
    function addLink(label, visit, symbol = 'chevron-right') {
        const next = button('', 'card-help-next');
        next.append(el('span', null, label), icon(symbol));
        next.onclick = visit;
        nav.append(next);
    }
    function renderLinks(card) {
        nav.replaceChildren();
        if (route && step >= 0) {
            topic.textContent = ' · ' + (step + 1) + ' / ' + route.length;
            if (card?.area === 'guide') {
                for (const link of card.links) {
                    const index = route.indexOf(link.target, step + 1);
                    if (index >= 0) addLink(link.label, () => guideStep(index));
                }
                if (nav.childElementCount) return;
            }
            const next = cards.get(route[step + 1]);
            addLink(next?.title ?? ui.guide_home, () => guideStep(step + 1), next ? 'chevron-right' : 'home');
            return;
        }
        for (const link of card?.links.slice(0, 3) || []) {
            if (!cards.has(link.target)) continue;
            if (route) {
                const steps = guide.routes[link.target];
                if (steps) addLink(link.label, () => { route = steps; guideStep(0); });
            } else {
                addLink(link.label, () => { history.visit(link.target); render(); });
            }
        }
    }
    let dialog, heading, topic, content, nav, navigation, back, home;
    function focusCard() {
        const target = heading.hidden ? nav.querySelector('button') : heading;
        target?.focus({ preventScroll: true });
    }
    function render() {
        const card = cards.get(route ? route[step] ?? guide.start : history.current);
        heading.hidden = !!route && (step < 0 || card?.hideGuideTitle);
        heading.textContent = card?.title || ui.unavailable;
        topic.textContent = card && catalog.areas[card.area] && card.area !== 'intro' ? ' · ' + catalog.areas[card.area] : '';
        content.replaceChildren(card ? renderContent(card) : el('p', null, ui.missing_intro));
        renderLinks(card);
        navigation.hidden = !nav.childElementCount;
        back.hidden = !!route && step < 0;
        back.disabled = !route && !history.canGoBack;
        home.hidden = !!route && (step < 0 || step === route.length - 1);
        home.replaceChildren(icon('home'), route ? ui.guide_home : ui.home);
        home.disabled = !cards.has(catalog.intro);
        dialog.scrollTop = 0;
        if (dialog.open) focusCard();
    }
    function createDialog() {
        dialog = el('dialog', 'card-help-dialog');
        dialog.id = 'card-help-dialog';
        dialog.dataset.theme = 'dark';
        dialog.setAttribute('aria-labelledby', 'card-help-title');
        const bar = el('div', 'card-help-bar');
        topic = el('span', 'card-help-topic');
        const label = el('div', 'card-help-label');
        label.append(icon('help-circle'), ui.help, topic);
        const close = button('', 'card-help-close', 'x');
        close.setAttribute('aria-label', ui.close);
        close.title = ui.close;
        close.onclick = () => dialog.close();
        bar.append(label, close);
        heading = el('h2');
        heading.id = 'card-help-title';
        heading.tabIndex = -1;
        content = el('div', 'card-help-card');
        nav = el('div', 'card-help-links');
        navigation = el('nav', 'card-help-navigation');
        navigation.setAttribute('aria-labelledby', 'card-help-next-label');
        const nextLabel = el('p', 'card-help-next-label', ui.continue);
        nextLabel.id = 'card-help-next-label';
        navigation.append(nextLabel, nav);
        const bottom = el('div', 'card-help-bottom');
        back = button(ui.back, null, 'arrow-left');
        home = button(ui.home, null, 'home');
        back.onclick = () => {
            if (route) return guideStep(guideHistory.pop() ?? step - 1);
            history.back();
            render();
        };
        home.onclick = () => {
            if (route) return guideStep(-1);
            history.home();
            render();
        };
        bottom.append(back, home);
        dialog.append(bar, heading, content, navigation, bottom);
        // Keep shortcut handlers and click-away handlers of the underlying UI out of this dialog.
        // Let the browser handle Escape and restore focus to the opener.
        dialog.addEventListener('keydown', event => event.stopPropagation());
        dialog.addEventListener('click', event => event.stopPropagation());
        document.body.append(dialog);
    }
    function open(id, isPreview = false) {
        if (dialog?.open) return;
        route = null;
        history.open(id, isPreview);
        show();
    }
    function show() {
        render();
        dialog.showModal();
        dialog.scrollTop = 0;
        focusCard();
    }
    function openContext(key) {
        open(contexts.get(key)?.target || catalog.intro);
    }
    function labelContext(trigger, key) {
        const label = ui.context.replace('{area}', contexts.get(key)?.label || ui.help);
        trigger.dataset.cardHelp = key;
        trigger.title = label;
        trigger.setAttribute('aria-label', label);
    }
    function createTrigger(key) {
        const trigger = button('', 'card-help-trigger card-help-context', 'help-circle');
        trigger.setAttribute('aria-haspopup', 'dialog');
        labelContext(trigger, key);
        return trigger;
    }
    createDialog();
    document.querySelectorAll('button[data-card-help]:not([data-card-help=""])').forEach(trigger => {
        labelContext(trigger, trigger.dataset.cardHelp);
    });
    document.addEventListener('click', event => {
        const entry = event.target.closest('button[data-guide]');
        if (entry && !dialog.open && cards.has(guide?.start)) {
            entry.closest('.shell-menu')?.querySelector('summary')?.focus();
            guideHistory.length = 0;
            route = guide.routes[entry.dataset.guide] || [];
            step = Number(entry.dataset.step ?? -1);
            show();
            return;
        }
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
        labelContext,
        createTrigger,
        ...(data.dataset.admin !== undefined ? { catalog, renderContent, preview: id => open(id, true) } : {})
    };
}());
