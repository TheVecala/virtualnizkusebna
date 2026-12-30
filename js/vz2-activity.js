(function () {
    'use strict';
    const dayLabel = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'full', timeZone: 'Europe/Prague' });

    function mount(panel, trigger, api, node, openTarget) {
        const list = panel.querySelector('.log-entries'), more = panel.querySelector('#log-more');
        const status = panel.querySelector('.log-status');
        const form = panel.querySelector('form'), fields = form.elements;
        const toggle = panel.querySelector('#log-toggle'), clear = panel.querySelector('#log-clear');
        const options = panel.querySelector('#log-options'), dates = panel.querySelector('.log-dates');
        const scroll = panel.querySelector('.log-scroll');
        let before, lastDay, snapshot, day, controller, timer, filters, needOptions, resume;
        let navigation, body;
        let mode = 'timeline', sort = 'time', direction = 'desc';
        const modes = panel.querySelectorAll('.log-modes button');
        for (const button of modes) button.addEventListener('click', () => {
            mode = button.dataset.mode;
            panel.dataset.mode = mode;
            for (const item of modes) item.setAttribute('aria-pressed', String(button === item));
            reset(0, true);
        });

        async function readLog(query, signal) {
            try {
                return await api(null, 'log&' + query, signal);
            } catch (error) {
                if (!signal.aborted && (error.status === 403 || error.status === 401)) {
                    body = null; list.replaceChildren();
                    setOptions({ actor: [], object: [], category: [], song: [], rehearsal: [] });
                    resume = null;
                    more.hidden = true;
                    status.textContent = error.message;
                }
                throw error;
            }
        }

        function contextLink(entry) {
            const button = node('button', entry.target.label, 'log-target');
            button.type = 'button';
            button.addEventListener('click', async () => {
                navigation?.abort();
                navigation = new AbortController();
                const { signal } = navigation;
                button.disabled = true;
                try {
                    const { target } = await readLog('target=' + entry.id, signal);
                    if (signal.aborted) return;
                    if (!target) {
                        button.replaceWith(node('span', 'Položka už není dostupná.', 'log-unavailable'));
                        return;
                    }
                    const position = scroll.scrollTop;
                    if (await openTarget(target, signal) && !signal.aborted) {
                        resume = { position, button };
                        panel.hidden = true;
                    }
                } catch (error) {
                    if (!signal.aborted) {
                        const warning = node('span', error.message, 'log-unavailable');
                        warning.setAttribute('role', 'status');
                        button.parentNode?.querySelector('.log-unavailable')?.remove();
                        button.after(warning);
                    }
                } finally { button.disabled = false; }
            });
            return button;
        }

        function eventRow(entry) {
            const row = node('details', undefined, 'log-entry');
            const summary = node('summary'), description = node('span');
            const icon = window.Vz2Audio.icon(entry.icon);
            icon.classList.add('log-' + entry.category);
            const title = entry.action === 'collections.reordered'
                ? ({ song: 'Skladby', rehearsal: 'Zkoušky' }[entry.target_title] || entry.target_title) : entry.target_title;
            description.append(node('b', entry.actor_name), ' ' + entry.verb + ' ', node('strong', title || 'Bez názvu'));
            summary.append(node('time', entry.time), icon, description);
            if (entry.group_size > 1) {
                const count = entry.group_size;
                description.append(node('span', count + (count < 5 ? ' záznamy' : ' záznamů'), 'log-count'));
                const children = node('div', undefined, 'log-children');
                row.append(summary, children);
                row.addEventListener('toggle', () => {
                    if (row.open && !children.childElementCount) loadGroup(entry, children);
                });
                return row;
            }
            const info = node('div', undefined, 'log-info');
            info.append(node('div', [entry.exact, entry.actor_name, entry.object, entry.environment].join(' · ')));
            if (mode === 'table' || title !== entry.target_title) info.append(node('div', entry.target_title));
            if (entry.detail) info.append(node('div', entry.detail, 'log-detail'));
            for (const [label, value] of Object.entries(entry.properties || {})) {
                const line = node('div');
                line.append(node('b', label + ': '), String(value));
                info.append(line);
            }
            if (entry.collection_title_snapshot && !entry.properties?.Skladba && !entry.properties?.Zkouška) info.append(node('div', entry.collection_title_snapshot));
            info.append(node('small', entry.action + ' · ' + entry.target_type + ' #' + entry.target_id));
            if (entry.target) info.append(contextLink(entry));
            row.append(summary, info);
            return row;
        }

        async function loadGroup(entry, children, cursor) {
            const { signal } = controller;
            const notice = node('div', 'Načítám záznamy…', 'log-status');
            children.append(notice);
            function next(label, nextCursor) {
                const button = node('button', label);
                button.type = 'button';
                button.addEventListener('click', () => {
                    button.remove();
                    loadGroup(entry, children, nextCursor);
                });
                notice.replaceChildren(button);
            }
            try {
                const page = await request({
                    ...(entry.batch_id ? { batch: entry.batch_id, group_env: entry.environment } : { operation: entry.operation_id, group_env: entry.environment }),
                    group_actor: entry.actor_id,
                    ...(cursor ? { before: cursor } : {}) }, signal);
                if (signal.aborted) return;
                for (const child of page.entries) notice.before(eventRow(child));
                if (page.before) next('Další záznamy operace', page.before);
                else notice.remove();
            } catch (error) {
                if (signal.aborted) return;
                next('Zkusit znovu', cursor);
                notice.prepend(error.message + ' ');
            }
        }

        function appendTable(entries) {
            if (!entries.length) return;
            if (!body) {
                const table = node('table', undefined, 'log-table');
                const header = table.createTHead().insertRow();
                for (const [field, label] of [['time','Kdy'],['actor','Uživatel'],['action','Událost'],['title','Objekt'],
                    ['collection','Skladba / zkouška'],[null,'Popis'],['environment','Prostředí']]) {
                    const th = node('th');
                    th.scope = 'col';
                    if (field) {
                        const active = sort === field;
                        const control = node('button', label + (active ? direction === 'asc' ? ' ↑' : ' ↓' : ''));
                        if (active) th.setAttribute('aria-sort', direction === 'asc' ? 'ascending' : 'descending');
                        control.onclick = () => {
                            direction = active && direction === 'asc' ? 'desc' : 'asc';
                            sort = field;
                            reset(0, true);
                        };
                        th.append(control);
                    } else th.textContent = label;
                    header.append(th);
                }
                body = table.createTBody();
                list.append(table);
            }
            for (const entry of entries) {
                const row = body.insertRow(), detail = body.insertRow();
                detail.hidden = true;
                const cell = detail.insertCell();
                cell.colSpan = 7;
                const item = eventRow(entry);
                const button = node('button', entry.verb + (entry.group_size > 1 ? ' × ' + entry.group_size : ''));
                button.setAttribute('aria-expanded', 'false');
                button.onclick = () => {
                    detail.hidden = !detail.hidden;
                    button.setAttribute('aria-expanded', String(!detail.hidden));
                    item.open = !detail.hidden;
                };
                cell.append(item);
                row.insertCell().textContent = entry.day.split('-').reverse().join('.') + ' ' + entry.time;
                row.insertCell().textContent = entry.actor_name;
                row.insertCell().append(button);
                for (const value of [entry.target_title || entry.object, entry.collection_title_snapshot,
                    entry.detail, entry.environment === 'alpha' ? 'Alfa' : 'Beta']) {
                    const td = row.insertCell();
                    td.append(node('span', value || '—'));
                }
            }
        }

        function aggregate(data) {
            const counts = node('dl', undefined, 'log-counts');
            const number = value => value == null ? 'Neznámo' : Number(value).toLocaleString('cs-CZ');
            for (const [label, value] of [['Události',data.events],['Doložené operace',data.operations],
                ['Dávky',data.batches],['Potvrzené soubory',data.files]]) {
                const pair = node('div');
                pair.append(node('dt',label),node('dd',number(value)));
                counts.append(pair);
            }
            list.append(counts);
            if (data.legacy) list.append(node('p','Záznamy bez ověřených podrobností: ' + number(data.legacy) +
                '. Počty dávek a souborů mohou být neúplné. Události bez určené operace: ' + number(data.unknown_operations) + '.', 'muted'));
            if (!data.events) return;
            list.append(node('p','Počítají se jednotlivé události. Zahrání se může týkat skladby i zkoušky.', 'muted'));
            const charts = mode === 'charts';
            if (charts) list.append(node('p','Počet událostí · Kliknutím na pruh upřesníš výběr.', 'muted'));
            const sections = node('div', undefined, 'log-breakdown');
            list.append(sections);
            const unit = { day:'po dnech', week:'po týdnech', month:'po měsících' }[data.unit];
            for (const [key,label] of [['values','Vývoj ' + unit],['actor','Uživatelé'],['category','Druhy událostí'],
                ['object','Typy objektů'],['song','Skladby'],['rehearsal','Zkoušky'],['environment','Prostředí']]) {
                const block = node('section');
                block.append(node('h3',label));
                const max = data[key].reduce((n,item) => Math.max(n,item.count),1);
                for (const item of data[key]) {
                    const interactive = charts && (item.from || item.key != null);
                    const line = node(interactive ? 'button' : 'div',undefined,'log-value');
                    line.append(node('span',item.label),node('b',number(item.count)));
                    if (charts) {
                        line.classList.add('log-bar');
                        line.style.setProperty('--share', (item.count / max * 100) + '%');
                    }
                    if (interactive) {
                        line.type = 'button';
                        line.setAttribute('aria-label', label + ' · ' + item.label + ' · počet událostí ' + number(item.count));
                        line.onclick = () => {
                            if (item.from) {
                                fields.period.value = 'custom';
                                fields.from.value = item.from;
                                fields.to.value = item.to;
                            } else fields[key].value = String(item.key);
                            options.hidden = false;
                            toggle.setAttribute('aria-expanded','true');
                            reset(0,true);
                            toggle.focus();
                        };
                    }
                    block.append(line);
                }
                sections.append(block);
            }
        }

        function appendPage(page) {
            if (page.summary) return aggregate(page.summary);
            if (mode === 'table') return appendTable(page.entries);
            for (const entry of page.entries) {
                if (entry.day !== lastDay) {
                    const label = entry.day === page.today ? 'Dnes' : entry.day === page.yesterday ? 'Včera'
                        : dayLabel.format(new Date(entry.day + 'T12:00:00Z'));
                    list.append(node('h3', label, 'log-day'));
                    lastDay = entry.day;
                }
                list.append(eventRow(entry));
            }
        }

        function setOptions(values) {
            for (const [name, items] of Object.entries(values)) {
                const select = fields[name], previous = select.value;
                select.replaceChildren(select.options[0], ...items.map(([id, label]) => new Option(label, id)));
                select.value = previous;
            }
            needOptions = false;
        }

        function request(extra, signal) {
            return readLog(new URLSearchParams({ ...filters, ...(snapshot ? { snapshot, day } : {}), ...extra }), signal);
        }

        async function load() {
            const { signal } = controller;
            more.hidden = true;
            status.textContent = 'Načítám…';
            try {
                const page = await request({
                    ...(mode === 'timeline' ? {} : { mode }),
                    ...(mode === 'table' ? { sort, direction } : {}),
                    ...(before ? { [mode === 'table' ? 'offset' : 'before']: before } : {}),
                    ...(needOptions ? { options: 1 } : {})
                }, signal);
                if (signal.aborted) return;
                if (page.options) setOptions(page.options);
                snapshot = page.snapshot;
                day = page.today;
                appendPage(page);
                before = page.before;
                more.hidden = !before;
                status.textContent = list.childElementCount ? '' : 'Žádné změny neodpovídají výběru.';
            } catch (error) {
                if (signal.aborted) return;
                status.textContent = error.message;
                more.hidden = false;
                more.textContent = 'Zkusit znovu';
            }
        }

        function reset(delay = 0, keep = false) {
            navigation?.abort();
            controller?.abort();
            controller = new AbortController();
            clearTimeout(timer);
            body = null; list.replaceChildren();
            scroll.scrollTop = 0;
            before = lastDay = body = null;
            if (!keep || snapshot === '0') snapshot = null;
            more.hidden = true;
            more.textContent = mode === 'table' ? 'Další řádky' : 'Starší změny';
            dates.hidden = fields.period.value !== 'custom';
            filters = {};
            for (const [name, value] of new FormData(form)) {
                if (value.trim() && !(dates.hidden && (name === 'from' || name === 'to'))) filters[name] = value.trim();
            }
            const active = [...options.querySelectorAll('select')].filter(s => s.value);
            toggle.textContent = active.length ? 'Filtry (' + active.length + ')' : 'Filtry';
            toggle.title = active.map(s => s.selectedOptions[0].textContent).join(' · ');
            toggle.classList.toggle('log-active', !!active.length);
            clear.hidden = !Object.keys(filters).length;
            if (!dates.hidden && (!filters.from || !filters.to || filters.from > filters.to)) {
                status.textContent = 'Vyberte platné období od–do.';
                return;
            }
            status.textContent = 'Načítám…';
            timer = setTimeout(load, delay);
        }

        toggle.addEventListener('click', () => {
            options.hidden = !options.hidden;
            toggle.setAttribute('aria-expanded', String(!options.hidden));
        });
        form.addEventListener('submit', event => { event.preventDefault(); reset(); });
        fields.q.addEventListener('input', () => reset(250));
        options.addEventListener('change', () => reset());
        clear.addEventListener('click', () => { form.reset(); reset(); });
        trigger.addEventListener('click', async () => {
            if (resume) {
                const { signal } = navigation;
                try {
                    await readLog('access=1', signal);
                    if (signal.aborted || !resume) return;
                    panel.hidden = false;
                    scroll.scrollTop = resume.position;
                    resume.button.focus({ preventScroll: true });
                    resume = null;
                    return;
                } catch (error) {
                    if (signal.aborted) return;
                    resume = null;
                }
            }
            panel.hidden = false;
            needOptions = true;
            reset();
        });
        panel.querySelector('[data-close-utility]').addEventListener('click', () => navigation?.abort());
        more.addEventListener('click', () => { more.textContent = mode === 'table' ? 'Další řádky' : 'Starší změny'; load(); });
        document.addEventListener('vz2:session-revoked', () => {
            panel.hidden = true;
            navigation?.abort();
            controller?.abort();
            clearTimeout(timer);
            resume = null;
            body = null; list.replaceChildren();
        });
    }
    window.Vz2Activity = { mount };
})();
