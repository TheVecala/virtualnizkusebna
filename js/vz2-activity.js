(function () {
    'use strict';
    const dayLabel = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'full', timeZone: 'Europe/Prague' });

    function mount(panel, trigger, api, node) {
        const list = panel.querySelector('.log-entries'), more = panel.querySelector('#log-more');
        const status = panel.querySelector('.log-status');
        let before, lastDay;

        function eventRow(entry) {
            const row = node('details', undefined, 'log-entry');
            const summary = node('summary'), description = node('span');
            const icon = window.Vz2Audio.icon(entry.icon);
            icon.classList.add('log-' + entry.category);
            const title = entry.action === 'collections.reordered'
                ? ({ song: 'Skladby', rehearsal: 'Zkoušky' }[entry.target_title] || entry.target_title) : entry.target_title;
            description.append(node('b', entry.actor_name), ' ' + entry.verb + ' ', node('strong', title || 'Bez názvu'));
            summary.append(node('time', entry.time), icon, description);
            const info = node('div', undefined, 'log-info');
            info.append(node('div', [entry.exact, entry.actor_name, entry.object, entry.environment].join(' · ')));
            if (entry.detail) info.append(node('div', entry.detail, 'log-detail'));
            if (entry.collection_title_snapshot) info.append(node('div', entry.collection_title_snapshot));
            info.append(node('small', entry.action + ' · ' + entry.target_type + ' #' + entry.target_id));
            row.append(summary, info);
            return row;
        }

        function appendPage(page) {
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

        async function load(reset) {
            if (reset) {
                list.replaceChildren();
                before = lastDay = null;
                panel.hidden = false;
            }
            more.hidden = true;
            status.textContent = 'Načítám…';
            try {
                const page = await api(null, 'log' + (before ? '&before=' + before : ''));
                appendPage(page);
                before = page.entries.at(-1)?.id;
                more.hidden = page.entries.length < 50;
                status.textContent = list.childElementCount ? '' : 'Deník je prázdný.';
            } catch (error) {
                status.textContent = error.message;
            }
        }
        trigger.addEventListener('click', () => load(true));
        more.addEventListener('click', () => load(false));
    }
    window.Vz2Activity = { mount };
})();
