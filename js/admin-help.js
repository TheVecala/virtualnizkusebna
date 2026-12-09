(function () {
    'use strict';
    const { catalog, renderContent, preview } = window.Vz2CardHelp;
    const cards = new Map(Object.entries(catalog.cards));
    const contexts = Object.entries(catalog.contexts);
    const get = id => document.getElementById(id);
    const el = (tag, text) => {
        const node = document.createElement(tag);
        if (text != null) node.textContent = text;
        return node;
    };
    function button(text, fn) {
        const node = el('button', text);
        node.type = 'button';
        node.onclick = fn;
        return node;
    }
    function cardLink(id, label) {
        if (!cards.has(id)) return el('span', label + ' · kartička chybí');
        const link = button(label, () => showDetail(id));
        link.className = 'card-help-detail-link';
        return link;
    }
    function linkList(title, rows) {
        const section = el('section');
        section.append(el('h3', title));
        if (!rows.length) {
            section.append(el('p', 'Žádné.'));
            return section;
        }
        const list = el('ul');
        for (const row of rows) {
            const item = el('li');
            item.append(row);
            list.append(item);
        }
        section.append(list);
        return section;
    }
    function showDetail(id) {
        const card = cards.get(id);
        const detail = get('help-detail');
        const heading = el('h2', card.title);
        heading.id = 'help-detail-title';
        heading.tabIndex = -1;
        const metadata = el('dl');
        for (const [label, value] of [
            ['ID', card.id], ['Oblast', catalog.areas[card.area] || card.area],
            ['Tematické štítky', card.topics.join(', ')], ['Zdrojový soubor', card.file],
        ]) {
            metadata.append(el('dt', label), el('dd', value));
        }
        const body = el('div');
        body.className = 'card-help-admin-content';
        body.dataset.theme = 'dark';
        body.append(renderContent(card));
        const incoming = catalog.incoming[id].map(link => cardLink(link.source, cards.get(link.source).title + ' → „' + link.label + '“'));
        const outgoing = card.links.map(link => cardLink(link.target, '„' + link.label + '“ → ' + (cards.get(link.target)?.title || link.target)));
        const entries = contexts.filter(([, entry]) => entry.target === id).map(([key, entry]) => entry.label + ' (' + key + ')');
        if (id === catalog.intro) entries.unshift('Hlavní nápověda');
        detail.replaceChildren(heading, metadata, body, button('Otevřít modální náhled', () => preview(id)),
            linkList('Příchozí vazby', incoming), linkList('Odchozí vazby', outgoing), linkList('Vstupní body', entries));
        detail.hidden = false;
        heading.focus();
    }

    // Give each card one expandable location, preferring paths from the intro.
    // Other edges are references, even if the primary branch is still collapsed.
    const parent = new Map();
    function mapBranch(root) {
        if (!cards.has(root) || parent.has(root)) return;
        const queue = [root];
        parent.set(root, null);
        for (const id of queue) {
            for (const link of cards.get(id).links) {
                if (!cards.has(link.target) || parent.has(link.target)) continue;
                parent.set(link.target, { id, link });
                queue.push(link.target);
            }
        }
    }
    mapBranch(catalog.intro);
    contexts.forEach(([, entry]) => mapBranch(entry.target));

    function branch(id, label) {
        const card = cards.get(id);
        const details = el('details');
        details.className = 'card-help-branch';
        details.append(el('summary', label));
        details.addEventListener('toggle', () => {
            if (!details.open || details.childElementCount > 1) return;
            details.append(cardLink(id, 'Detail kartičky'));
            const children = el('ul');
            const ancestors = new Set([id]);
            for (let ancestor = parent.get(id); ancestor; ancestor = parent.get(ancestor.id)) ancestors.add(ancestor.id);
            for (const link of card.links) {
                const child = el('li');
                const target = cards.get(link.target);
                const title = '„' + link.label + '“ → ' + (target?.title || link.target);
                if (parent.get(link.target)?.link === link) {
                    child.append(branch(link.target, title));
                } else {
                    child.append(cardLink(link.target, title));
                    if (target) child.append(el('small', ancestors.has(link.target) ? ' · cyklus' : ' · odkaz na kartičku'));
                }
                children.append(child);
            }
            if (children.childElementCount) details.append(children);
        });
        return details;
    }
    const tree = get('help-tree');
    if (cards.has(catalog.intro)) tree.append(branch(catalog.intro, cards.get(catalog.intro).title));
    else tree.append(el('p', 'Úvodní kartička chybí.'));
    tree.append(el('h2', 'Kontextové vstupy'));
    const renderedRoots = new Set([catalog.intro]);
    for (const [, entry] of contexts) {
        const label = entry.label + ' → ' + (cards.get(entry.target)?.title || entry.target);
        if (parent.get(entry.target) === null && !renderedRoots.has(entry.target)) {
            renderedRoots.add(entry.target);
            tree.append(branch(entry.target, label));
        } else {
            const row = el('div');
            row.className = 'card-help-context-row';
            row.append(cardLink(entry.target, label));
            if (cards.has(entry.target)) row.append(el('small', ' · odkaz na kartičku'));
            tree.append(row);
        }
    }

    const fold = text => text.toLocaleLowerCase('cs').normalize('NFD').replace(/\p{M}/gu, '');
    const strings = value => {
        if (typeof value === 'string') return [value];
        if (value && typeof value === 'object') return Object.entries(value)
            .filter(([key]) => !['type', 'style', 'source', 'file'].includes(key)).flatMap(([, part]) => strings(part));
        return [];
    };
    const byArea = new Map(Object.entries(catalog.areas).map(([key, label]) => [key, { label, entries: [] }]));
    for (const card of cards.values()) {
        if (!byArea.has(card.area)) byArea.set(card.area, { label: card.area, entries: [] });
        byArea.get(card.area).entries.push({
            card, text: fold([card.id, card.title, ...strings(card.content)].join(' ')),
        });
    }
    function renderList() {
        const query = fold(get('help-filter').value.trim()).split(/\s+/);
        const groups = get('help-groups');
        groups.replaceChildren();
        let count = 0;
        for (const { label, entries } of byArea.values()) {
            const matches = entries.filter(entry => query.every(term => entry.text.includes(term)));
            count += matches.length;
            if (!matches.length) continue;
            const section = el('section');
            section.append(el('h2', label + ' (' + matches.length + (matches.length < entries.length ? ' / ' + entries.length : '') + ')'));
            for (const { card } of matches) {
                const row = el('div');
                row.className = 'card-help-list-row';
                row.append(cardLink(card.id, card.title), el('code', card.id));
                section.append(row);
            }
            groups.append(section);
        }
        if (!count) groups.append(el('p', 'Žádná kartička neodpovídá filtru.'));
        get('help-count').textContent = 'Zobrazeno ' + count + ' z ' + cards.size + ' kartiček.';
    }
    get('help-filter').addEventListener('input', renderList);
    renderList();
    const modes = { tree: get('help-show-tree'), list: get('help-show-list') };
    for (const [key, toggle] of Object.entries(modes)) {
        toggle.onclick = () => {
            for (const [name, control] of Object.entries(modes)) {
                control.setAttribute('aria-pressed', String(name === key));
                get('help-' + name).hidden = name !== key;
            }
        };
    }

    const { errors, warnings, fileCount } = catalog;
    get('help-check-summary').textContent = 'Kontrola konzistence · ' + errors.length + ' chyb · ' + warnings.length + ' upozornění';
    if (errors.length || warnings.length) get('help-check-summary').parentElement.open = true;
    const checks = get('help-check-results');
    checks.append(el('p', 'Zkontrolováno ' + fileCount + ' JSON souborů a ' + cards.size + ' kartiček.'));
    if (errors.length) checks.append(linkList('Chyby', errors));
    if (warnings.length) checks.append(linkList('Upozornění', warnings));
    if (!errors.length && !warnings.length) checks.append(el('p', 'Všechny strukturální kontroly prošly.'));
}());
