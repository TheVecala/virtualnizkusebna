(function (root) {
    'use strict';
/* Tabler Icons 3.19.0
MIT License

Copyright (c) 2020-2024 Paweł Kuna

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
    const icons = {
        'wifi-off':'<path d="' + root.Vz2Downloads?.offlineIconPath + '"/>',
        'check':'<path d="M5 12l5 5l10 -10"/>',
        'calendar':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12z" /> <path d="M16 3v4" /> <path d="M8 3v4" /> <path d="M4 11h16" /> <path d="M11 15h1" /> <path d="M12 15v3" />',
        'share':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M6 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" /> <path d="M18 6m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" /> <path d="M18 18m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" /> <path d="M8.7 10.7l6.6 -3.4" /> <path d="M8.7 13.3l6.6 3.4" />',
        'rewind-forward-10':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M17 9l3 -3l-3 -3" /> <path d="M8 17.918a5.997 5.997 0 0 1 -5 -5.918a6 6 0 0 1 6 -6h11" /> <path d="M12 14v6" /> <path d="M15 15.5v3a1.5 1.5 0 0 0 3 0v-3a1.5 1.5 0 0 0 -3 0z" />',
        'rewind-backward-10':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M7 9l-3 -3l3 -3" /> <path d="M15.997 17.918a6.002 6.002 0 0 0 -.997 -11.918h-11" /> <path d="M6 14v6" /> <path d="M9 15.5v3a1.5 1.5 0 0 0 3 0v-3a1.5 1.5 0 0 0 -3 0z" />',
        'player-pause':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M6 5m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z" /> <path d="M14 5m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z" />',
        'player-play':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M7 4v16l13 -8z" />',
        'car':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M7 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /> <path d="M17 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /> <path d="M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5" />',
        'x':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M18 6l-12 12" /> <path d="M6 6l12 12" />',
        'chevron-down':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M6 9l6 6l6 -6" />',
        'chevron-right':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M9 6l6 6l-6 6" />',
        'thumb-down':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M7 13v-8a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v7a1 1 0 0 0 1 1h3a4 4 0 0 1 4 4v1a2 2 0 0 0 4 0v-5h3a2 2 0 0 0 2 -2l-1 -5a2 3 0 0 0 -2 -2h-7a3 3 0 0 0 -3 3" />',
        'thumb-up':'<path stroke="none" d="M0 0h24v24H0z" fill="none"/> <path d="M7 11v8a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-7a1 1 0 0 1 1 -1h3a4 4 0 0 0 4 -4v-1a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1 -2 2h-7a3 3 0 0 1 -3 -3" />',
    };
    const icon = name => '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
    const isRating = row => row.kind === 'note' && ['👍','👎'].includes(row.body);
    const positive = row => row.body === '👍';
    function mount(host, {mode, seek, remove, userId, expanded = false, onExpand}) {
        const integrated = mode === 'integrated', detailed = mode === 'expandable';
        host.classList.add('ratings', 'ratings-' + mode);
        let rows, start, end, position, hold, menu;
        const tracks = new Map();
        const observer = new ResizeObserver(entries => {
            for (const {target} of entries) if (tracks.has(target)) paint(target);
        });
        function paint(canvas) {
            const w = canvas.clientWidth, h = canvas.clientHeight;
            if (!w || !h) return;
            const ratio = root.devicePixelRatio || 1;
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
            const ctx = canvas.getContext('2d'), style = getComputedStyle(canvas);
            ctx.scale(ratio, ratio);
            const up = style.getPropertyValue('--color-rating-positive'), down = style.getPropertyValue('--color-rating-negative');
            for (const row of tracks.get(canvas)) {
                ctx.fillStyle = positive(row) ? up : down;
                ctx.beginPath();
                ctx.arc((row.time_ms - start) / (end - start) * w, h / 2, 3.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        function track(data, label, personal = false) {
            const line = document.createElement('div'), canvas = document.createElement('canvas');
            line.className = 'rating-line';
            if (label) line.append(label);
            const rail = document.createElement('div');
            rail.className = 'rating-rail';
            rail.append(canvas);
            line.append(rail);
            host.append(line);
            tracks.set(canvas, data);
            observer.observe(canvas);
            if (integrated) return;
            function hit(e) {
                const box = canvas.getBoundingClientRect(), scale = (end - start) / box.width;
                const at = start + (e.clientX - box.left) * scale;
                let distance = 7 * scale, nearest;
                for (const row of data) {
                    const d = Math.abs(row.time_ms - at);
                    if (d <= distance) { nearest = row; distance = d; }
                }
                return {nearest, at};
            }
            const describe = row => [root.Vz2TimestampModel.format(row.time_ms) + '.' + String(row.time_ms % 1000).padStart(3,'0'),row.author,positive(row) ? 'Pozitivní' : 'Negativní'].join(' · ');
            canvas.onmousemove = e => {
                const {nearest} = hit(e);
                canvas.title = nearest ? describe(nearest) : '';
            };
            canvas.onclick = e => {
                if (menu) return;
                const {nearest, at} = hit(e);
                seek?.(nearest?.time_ms ?? Math.round(at));
            };
            if (!personal || !remove) return;
            function context(e) {
                e.preventDefault();
                const {nearest} = hit(e);
                if (!nearest?.can_delete || menu) return;
                menu = document.createElement('div');
                menu.className = 'rating-menu';
                menu.popover = 'auto';
                // Coincident marks still have distinct identities.
                for (const row of data.filter(r => r.time_ms === nearest.time_ms && r.can_delete)) {
                    const b = document.createElement('button');
                    b.textContent = 'Smazat · ' + describe(row) + ' (#' + row.id + ')';
                    b.onclick = () => { dismiss(); remove(row); };
                    menu.append(b);
                }
                host.append(menu);
                menu.ontoggle = event => { if (event.newState === 'closed' && event.target === menu) dismiss(); };
                menu.showPopover();
                menu.style.left = Math.max(0, Math.min(e.clientX, innerWidth - menu.offsetWidth)) + 'px';
                menu.style.top = Math.max(0, Math.min(e.clientY, innerHeight - menu.offsetHeight)) + 'px';
            }
            canvas.oncontextmenu = context;
            canvas.onpointerdown = e => {
                clearTimeout(hold);
                if (e.pointerType === 'touch') hold = setTimeout(() => context(e), 550);
            };
            canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = () => clearTimeout(hold);
        }
        function dismiss() {
            clearTimeout(hold);
            menu?.remove();
            menu = null;
        }
        function clear() {
            dismiss();
            observer.disconnect();
            tracks.clear();
            host.replaceChildren();
        }
        function render() {
            clear();
            const data = rows.filter(r => r.time_ms >= start && r.time_ms <= end);
            host.hidden = end <= start || detailed && !data.length;
            if (host.hidden) return;
            if (!detailed) return track(data);
            const toggle = document.createElement('button'), count = data.filter(positive).length;
            toggle.type = 'button';
            toggle.setAttribute('aria-expanded', expanded);
            toggle.setAttribute('aria-label', 'Hodnocení podle autorů, pozitivní ' + count + ', negativní ' + (data.length-count));
            toggle.innerHTML = icon(expanded ? 'chevron-down' : 'chevron-right') + icon('thumb-up') + count + icon('thumb-down') + (data.length-count);
            toggle.onclick = () => { expanded = !expanded; onExpand?.(expanded); render(); host.querySelector('button').focus({preventScroll:true}); };
            track(data,toggle);
            if (!expanded) return;
            const groups = new Map();
            for (const row of data) {
                if (!groups.has(row.created_by)) groups.set(row.created_by, []);
                groups.get(row.created_by).push(row);
            }
            for (const group of [...groups.values()].sort(([a],[b]) => Number(b.created_by === userId) - Number(a.created_by === userId) || a.author.localeCompare(b.author,'cs'))) {
                const name = document.createElement('span');
                name.title = name.textContent = group[0].author;
                track(group,name,true);
            }
        }
        function move(ms) {
            position = ms;
            if (!integrated && end > start) host.style.setProperty('--rating-cursor', ((ms-start)/(end-start)*100) + '%');
        }
        return {
            update(data, from, to, visible = true) {
                if (host.style.display !== (visible ? '' : 'none')) host.style.display = visible ? '' : 'none';
                if (rows === data && start === from && end === to) return;
                rows = data; start = from; end = to;
                render();
                move(position ?? from);
            },
            move, destroy:clear
        };
    }
    function preference(name, fallback) {
        const key = root.VZ2.cachePrefix + root.VZ2.userId + ':ratings:' + name;
        return {
            read() { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
            write(value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
        };
    }
    root.Vz2Ratings = {preference, mount, isRating, icon};
})(window);
