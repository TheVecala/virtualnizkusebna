// The caller owns persistence and provides consecutive sibling rows in display order.
window.Vz2ListOrder = (() => {
    let current;
    function start({listId, items, selected, allowed, save, onEnd}) {
        if (!allowed || items.length < 2 || current?.saving) return;
        current?.cancel();
        const original = items.slice(), draft = items.slice();
        const parent = items[0].row.parentNode;
        const bar = document.createElement(parent.matches('ul,ol') ? 'li' : 'div');
        bar.className = 'order-bar';
        bar.dataset.list = listId;
        bar.innerHTML = '<strong>Změna pořadí</strong><button type="button">Hotovo</button><button type="button">Zrušit</button><span role="alert"></span>';
        const [done, cancel] = bar.querySelectorAll('button');
        const error = bar.lastElementChild;
        parent.insertBefore(bar, items[0].row);
        let active = items.find(item => item.id === selected) || items[0];
        const mode = current = {saving:false, cancel:() => finish(false)};
        const controls = new Map();
        for (const item of items) {
            const panel = document.createElement('div');
            panel.className = 'order-row';
            // Inline Tabler arrows remain usable when the icon font is unavailable.
            const arrow = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M18 11l-6-6-6 6"/></svg>';
            panel.innerHTML = '<button type="button"></button>' +
                '<button type="button" aria-label="Posunout výše">' + arrow + '</button>' +
                '<button type="button" aria-label="Posunout níže">' + arrow + '</button>';
            const [pick, up, down] = panel.children;
            pick.textContent = pick.title = item.label;
            panel.onclick = event => {
                if (mode.saving || event.target.closest('button') && event.target !== pick) return;
                active = item;
                paint();
            };
            up.onclick = () => move(-1);
            down.onclick = () => move(1);
            item.row.classList.add('ordering');
            item.row.append(panel);
            controls.set(item, {panel,pick,up,down});
        }
        function paint() {
            draft.forEach((item, index) => {
                const {panel,pick,up,down} = controls.get(item);
                panel.classList.toggle('selected', active === item);
                pick.setAttribute('aria-pressed', String(active === item));
                pick.disabled = mode.saving;
                up.disabled = mode.saving || active !== item || !index;
                down.disabled = mode.saving || active !== item || index === draft.length - 1;
            });
            done.disabled = cancel.disabled = mode.saving;
        }
        function move(delta) {
            const i = draft.indexOf(active), next = draft[i + delta];
            if (mode.saving || !next) return;
            [draft[i], draft[i + delta]] = [next, active];
            parent.insertBefore(active.row, delta < 0 ? next.row : next.row.nextSibling);
            paint();
            active.row.scrollIntoView({block:'nearest'});
            const {pick,up,down} = controls.get(active);
            const arrow = delta < 0 ? up : down;
            (arrow.disabled ? pick : arrow).focus({preventScroll:true});
        }
        function finish(saved) {
            if (current !== mode) return;
            current = null;
            let previous = bar;
            for (const item of saved ? draft : original) {
                if (previous.nextSibling !== item.row) previous.after(item.row);
                previous = item.row;
                controls.get(item).panel.remove();
                item.row.classList.remove('ordering');
            }
            bar.remove();
            onEnd?.(saved);
        }
        cancel.onclick = mode.cancel;
        done.onclick = async () => {
            mode.saving = true;
            error.textContent = '';
            paint();
            try {
                await save(draft.map(item => item.id));
            } catch (e) {
                mode.saving = false;
                error.textContent = e.message || 'Pořadí se nepodařilo uložit.';
                paint();
                return;
            }
            finish(true);
        };
        paint();
        controls.get(active).pick.focus();
    }
    return {start, cancel:() => current?.cancel()};
})();
