// Poslech only selects occurrences. Vz2Downloads owns the queue and local copies.
window.Vz2CarDownloads = (() => {
    'use strict';
    const D = window.Vz2Downloads;
    const $ = id => document.getElementById(id);
    const busy = new Set(['checking','queued','downloading','saving']);
    const captions = {
        missing: 'Podržet v zařízení', saving: 'Ukládání…', stored: 'V zařízení',
        partial: 'Částečně v zařízení', failed: 'Zkusit znovu'
    };
    const size = bytes => bytes > 0 && bytes < 104858 ? '< 0,1 MB' :
        (bytes / 1048576).toLocaleString('cs', {maximumFractionDigits:1}) + ' MB';
    function mount(describe) {
        const keep = $('car-keep'), dialog = $('car-files'), list = $('car-files-list');
        const label = keep.querySelector('.car-keep-label');
        const all = $('car-files-all'), save = $('car-files-save'), summary = $('car-files-summary');
        const files = new Map(), stops = [];
        let rows = [], signature, frame;
        $('car-files-close').innerHTML = window.Vz2Ratings.icon('x');
        $('car-files-close').onclick = () => dialog.close();

        function clear() {
            dialog.close();
            stops.splice(0).forEach(stop => stop());
            cancelAnimationFrame(frame);
            frame = signature = null;
            files.clear();
            rows = [];
            list.replaceChildren();
            keep.disabled = true;
        }
        function schedule() {
            frame ??= requestAnimationFrame(() => { frame = null; refresh(); });
        }
        function update(items) {
            const next = JSON.stringify(items.map(i => [i.id,i.available,i.file?.id,i.file?.sha256,i.file?.byte_size,i.title,i.file_name]));
            if (next === signature) return;
            clear();
            signature = next;
            rows = items.map(item => {
                const file = item.file;
                if (!item.available || !file?.url || !file.id || !file.sha256) return {item};
                const key = D.key(file);
                if (!files.has(key)) {
                    const source = {file,key};
                    files.set(key,source);
                    stops.push(D.watch(file,keep,stored => {
                        source.stored = stored;
                        source.error = '';
                        schedule();
                    },error => {
                        source.stored = false;
                        source.error = error.message;
                        schedule();
                    }));
                }
                return {item,source:files.get(key)};
            });
            stops.push(D.subscribe(schedule));
            refresh();
        }
        function refresh() {
            const tasks = new Map(D.snapshot().map(t => [t.key,t]));
            let stored = 0, progress = '', failure = '', checking = false;
            for (const source of files.values()) {
                const task = tasks.get(source.key);
                source.pending = busy.has(task?.state);
                source.failed = !source.stored && !source.pending &&
                    (source.error || (['failed','interrupted'].includes(task?.state) && task.error));
                if (source.stored) stored++;
                else if (source.pending) {
                    source.text = task.state === 'downloading' && task.progress != null ? task.progress + ' %' :
                        task.state === 'queued' ? 'Ve frontě' : 'Ukládám…';
                    if (!progress || task.state === 'downloading') progress = source.text;
                } else if (source.failed) failure ||= source.failed;
                else if (source.stored == null) checking = true;
            }
            const complete = stored > 0 && stored === files.size && rows.every(r => r.source);
            const partial = stored > 0 && !complete;
            keep.dataset.deviceSource = complete ? 'offline' : 'web';
            keep.querySelector('.device-audio-dot').dataset.partial = String(partial);
            keep.dataset.state = progress ? 'saving' : failure ? 'failed' : complete ? 'stored' : partial ? 'partial' : 'missing';
            keep.querySelector('small').textContent = progress ? (progress.includes('%') ? progress : '…') : failure ? '!' : '';
            const caption = captions[keep.dataset.state];
            const state = progress ? 'Ukládání · ' + progress : failure ? 'Uložení selhalo. ' + failure + ' ' + caption :
                complete ? 'Již v zařízení' : caption;
            if (label.textContent !== caption) label.textContent = caption;
            keep.title = state;
            keep.setAttribute('aria-description',state);
            keep.disabled = rows.length <= 1 && (!files.size || !!progress || complete || checking);
            if (dialog.open) renderList();
        }
        function createRow(row) {
            const label = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            const {name,caption} = describe(row.item);
            const title = document.createElement('span');
            title.textContent = name || 'Nedostupná nahrávka';
            if (caption) {
                const detail = document.createElement('small');
                detail.textContent = caption;
                title.append(detail);
            }
            const info = document.createElement('small');
            const dot = document.createElement('span');
            dot.className = 'device-audio-dot';
            title.prepend(dot);
            label.append(input,title,info);
            list.append(label);
            Object.assign(row,{input,info,title,selected:true});
            input.onchange = () => { row.selected = input.checked; totals(); };
        }
        function renderList() {
            for (const {source:s,input,info,title,selected} of rows) {
                input.disabled = !s || s.stored !== false || s.pending;
                input.checked = !!s && (s.stored || s.pending || selected);
                title.dataset.deviceSource = s?.stored ? 'offline' : 'web';
                const bytes = s?.file.byte_size;
                const text = !s ? 'Nedostupné' : s.stored ? 'Již v zařízení' : s.pending ? s.text :
                    s.failed ? 'Uložení selhalo' : s.stored == null ? 'Ověřuji…' : bytes == null ? 'Velikost neznámá' : size(bytes);
                if (info.textContent !== text) info.textContent = text;
                info.title = s?.failed || '';
            }
            totals();
        }
        function totals() {
            const available = rows.filter(r => !r.input.disabled);
            const chosen = available.filter(r => r.selected);
            const count = chosen.length;
            all.disabled = !available.length;
            all.checked = count > 0 && count === available.length;
            all.indeterminate = count > 0 && !all.checked;
            const unique = new Set(chosen.map(r => r.source));
            let bytes = 0, unknown = false;
            for (const {file} of unique) {
                if (file.byte_size == null) unknown = true;
                else bytes += Number(file.byte_size);
            }
            const noun = count === 1 ? 'položka' : count >= 2 && count <= 4 ? 'položky' : 'položek';
            const total = unknown ? (bytes ? size(bytes) + ' + ' : '') + 'neznámá velikost' : size(bytes);
            summary.textContent = 'Vybráno: ' + count + ' ' + noun + ' · ' + total;
            save.textContent = 'Uložit vybrané (' + count + ')';
            save.disabled = !count || rows.some(r => r.source && r.source.stored == null && !r.source.pending);
            return unique;
        }
        all.onchange = () => {
            for (const row of rows) if (!row.input.disabled) row.selected = all.checked;
            renderList();
        };
        function enqueue(source) {
            source.error = '';
            D.enqueue(source.file).catch(error => {
                if (files.get(source.key) !== source || error.name === 'AbortError') return;
                source.error = error.message;
                schedule();
            });
        }
        keep.onclick = () => {
            if (rows.length === 1) return enqueue(rows[0].source);
            list.replaceChildren();
            rows.forEach(createRow);
            renderList();
            dialog.showModal();
            list.scrollTop = 0;
        };
        save.onclick = () => {
            const selection = totals();
            if (save.disabled) return;
            for (const source of selection) enqueue(source);
            dialog.close();
        };
        return {update,clear};
    }
    return {mount};
})();
