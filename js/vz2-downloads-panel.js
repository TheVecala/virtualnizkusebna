(function (root) {
    'use strict';
    const D = root.Vz2Downloads;
    const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; };
    const fileCount = n => n + (n === 1 ? ' soubor' : n >= 2 && n <= 4 ? ' soubory' : ' souborů');
    const size = n => n == null ? 'Velikost neznámá' : n < 1024 ? n + ' B' :
        (n / (n < 1048576 ? 1024 : 1048576)).toLocaleString('cs', { maximumFractionDigits: 1 }) + (n < 1048576 ? ' kB' : ' MB');
    root.Vz2DownloadsPanel = {
        mount(host, getCatalog) {
            const status = el('p'), filter = el('select'), choices = el('div'), estimate = el('p'), queue = el('div'), empty = el('p'), usage = el('span');
            const report = (text, level = 'error') => root.Vz2Notices.show(status, text, level, host);
            const button = (label, fn) => {
                const b = el('button', label);
                b.type = 'button';
                b.onclick = () => Promise.resolve().then(fn).catch(e => { if (e.name !== 'AbortError') report(e.message); });
                return b;
            };
            const selected = new Set(), watches = [];
            let revision = 0, lastInventory = '';
            const saved = new Map(), fileButtons = new Map();
            let pending = 0, bytes = 0;
            host.replaceChildren(); host.classList.add('download-manager'); status.setAttribute('role', 'status');
            filter.setAttribute('aria-label', 'Zkouška nebo skladba');
            const add = button('Zařadit vybrané do fronty', async () => {
                const catalog = getCatalog(), serial = revision;
                const plan = await D.plan(records().filter(r => selected.has(String(r.id))));
                if (serial !== revision || catalog !== getCatalog()) return;
                if (!plan.missing.length) { report('Vybrané soubory už jsou v zařízení.', 'success'); return; }
                if (!confirm('Stáhnout ' + fileCount(plan.missing.length) + ' · ' + size(plan.missingBytes) + (plan.unknown ? ' + soubory s neznámou velikostí' : '') + '?')) return;
                queuePanel.open = true;
                plan.missing.forEach(f => { void D.enqueue(f); });
                report('Zařazeno do fronty. Zavření přehrávače stahování nezruší. Při opuštění stránky se přeruší.', 'success');
            });
            function selectAll(checked) {
                selected.clear();
                for (const box of choices.querySelectorAll('input')) {
                    box.checked = checked;
                    if (checked) selected.add(box.value);
                }
                void showEstimate();
            }
            const all = button('Vybrat zobrazené', () => selectAll(true));
            const none = button('Zrušit výběr', () => selectAll(false));
            const only = button(null, () => {
                only.setAttribute('aria-checked', String(!onlyStored()));
                choices.scrollTop = 0;
                updateView();
                void showEstimate();
            });
            only.className = 'vz-switch';
            only.setAttribute('role', 'switch');
            only.append(el('span', 'Jen uložené'));
            const onlyStored = () => only.getAttribute('aria-checked') === 'true';
            const heading = el('div'), tools = el('div'), batch = el('div');
            heading.className = 'download-heading';
            heading.append(usage, only);
            tools.className = 'download-tools';
            tools.append(all, none);
            batch.className = 'download-batch';
            batch.append(estimate, add);
            choices.className = 'download-choices';
            const queuePanel = el('details'), summary = el('summary');
            queuePanel.className = 'download-queue';
            queuePanel.append(summary, queue);
            const selection = el('section');
            selection.className = 'download-selection';
            selection.append(heading, filter, tools, choices, empty, batch);
            host.append(queuePanel, selection, status);
            const iconButton = (title, icon, fallback, action) => {
                const b = button(null, action);
                b.title = title;
                b.setAttribute('aria-label', title);
                b.append(root.Vz2Audio?.icon(icon) || fallback);
                return b;
            };
            // The cache prefix identifies a dataset, not a user. Only the current catalog
            // can authorize a version, including after an asynchronous IDB read.
            function permittedFiles() {
                const files = new Map();
                for (const r of getCatalog()?.recordings || []) {
                    if (r.lifecycle !== 'active') continue;
                    for (const f of r.files || []) if (f.url && f.sha256) files.set(D.key(f), f);
                }
                return files;
            }
            function matches(file, bytes) {
                return file && (file.byte_size == null || bytes === Number(file.byte_size));
            }
            function records() {
                return (getCatalog()?.recordings || []).filter(r => r.lifecycle === 'active' &&
                    (!filter.value || String(r.collection_id) === filter.value) && r.files?.some(f => f.url && f.sha256));
            }
            async function showEstimate() {
                const serial = ++revision;
                batch.hidden = !selected.size || onlyStored();
                add.disabled = true;
                if (batch.hidden) return;
                try {
                    const plan = await D.plan(records().filter(r => selected.has(String(r.id))));
                    if (serial !== revision) return;
                    estimate.textContent = fileCount(plan.total) + ' · ' + plan.stored + ' v zařízení · ke stažení ' + size(plan.missingBytes) + (plan.unknown ? ' + neznámá velikost' : '');
                    add.disabled = !plan.missing.length;
                } catch (e) { report(e.message); }
            }
            function updateView() {
                const local = onlyStored();
                choices.classList.toggle('stored-only', local);
                tools.hidden = local || !choices.childElementCount;
                batch.hidden = local || !selected.size;
                usage.textContent = pending ? 'Ověřuji…' : 'V zařízení · ' + fileCount(saved.size) + ' · ' + size(bytes);
                empty.hidden = local ? !!saved.size : !!choices.childElementCount;
                empty.textContent = pending ? 'Ověřuji dostupnost…' : local ? 'Ve výběru není žádná místní kopie.' : 'Žádné dostupné soubory.';
            }
            function fileRow(file, parent, label) {
                const id = D.key(file), name = file.display_name || file.original_name || 'Audio ' + file.id;
                const row = el('div'), info = el('span'), caption = el('span', name), meta = el('small');
                row.className = 'download-file';
                info.append(caption, meta);
                if (label) { label.append(info); row.append(label); }
                else row.append(info);
                const keep = iconButton('Podržet v zařízení', 'wifi-off', '＋', async () => {
                    const current = permittedFiles().get(id);
                    if (!current) throw Error('Soubor již není dostupný.');
                    queuePanel.open = true;
                    await D.enqueue(current);
                });
                const exportFile = iconButton('Uložit soubor do počítače', 'device-floppy', '↓', async () => {
                    const blob = permittedFiles().has(id) && await D.storedBlob(id);
                    if (!(blob instanceof Blob) || !matches(permittedFiles().get(id), blob.size)) throw Error('Místní kopie již není dostupná.');
                    const url = URL.createObjectURL(blob), a = el('a');
                    a.href = url; a.download = blob.name || file.original_name || name;
                    a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
                });
                const remove = iconButton('Odebrat ze zařízení', 'trash', '×', async () => {
                    if (permittedFiles().has(id) && confirm('Odebrat místní kopii „' + name + '“ ze zařízení? Na serveru soubor zůstane.')) {
                        await D.removeKey(id);
                        await showEstimate();
                    }
                });
                keep.hidden = exportFile.hidden = remove.hidden = true;
                fileButtons.set(id, keep);
                row.append(keep, exportFile, remove);
                parent.append(row);
                pending++;
                let checked = false;
                const update = (available, blob, error) => {
                    if (!checked) { pending--; checked = true; }
                    bytes -= saved.get(id) || 0;
                    saved.delete(id);
                    if (available) { saved.set(id, blob.size); bytes += blob.size; }
                    row.classList.toggle('is-local', available);
                    keep.hidden = available || !!error;
                    exportFile.hidden = remove.hidden = !available;
                    meta.textContent = error ? 'Úložiště nelze ověřit' :
                        (available ? 'V zařízení' : 'Online') + ' · ' + size(blob?.size ?? file.byte_size);
                    updateView();
                };
                watches.push(D.watch(file, row, update, error => update(false, null, error)));
                return caption;
            }
            function showChoices() {
                watches.splice(0).forEach(release => release());
                choices.replaceChildren();
                saved.clear(); fileButtons.clear(); pending = bytes = 0;
                for (const r of records()) {
                    const group = el('div'), label = el('label'), box = el('input');
                    group.className = 'download-recording';
                    box.type = 'checkbox'; box.value = r.id; box.checked = selected.has(String(r.id));
                    box.onchange = () => { if (box.checked) selected.add(String(r.id)); else selected.delete(String(r.id)); void showEstimate(); };
                    label.append(box);
                    choices.append(group);
                    const files = r.files.filter(f => f.url && f.sha256);
                    let name;
                    if (files.length === 1) name = fileRow(files[0], group, label);
                    else {
                        name = el('strong', (r.title || 'Nahrávka ' + r.id) + ' · ' + files.length + ' stop');
                        label.append(name);
                        group.append(label);
                        for (const file of files) fileRow(file, group);
                    }
                    watches.push(D.markLocal(name, files));
                }
                updateView();
                showQueue();
                void showEstimate();
            }
            function showQueue() {
                queue.replaceChildren();
                const labels = { queued: 'Čeká', checking: 'Ověřuji místní kopii', downloading: 'Stahuji', saving: 'Ukládám', complete: 'Uloženo', failed: 'Chyba', cancelled: 'Zrušeno', interrupted: 'Přerušeno' };
                const files = permittedFiles();
                const tasks = D.snapshot().filter(t => files.has(t.key));
                const busy = new Set(tasks.filter(t => ['queued','checking','downloading','saving'].includes(t.state)).map(t => t.key));
                for (const [id, control] of fileButtons) {
                    if (control.disabled !== busy.has(id)) control.disabled = busy.has(id);
                }
                summary.textContent = 'Fronta stahování · ' + (busy.size ? 'aktivní ' + busy.size : tasks.length ? 'celkem ' + tasks.length : 'prázdná') +
                    (tasks.some(t => ['failed','interrupted'].includes(t.state)) ? ' · chyba' : '');
                for (const t of tasks) {
                    const file = files.get(t.key);
                    if (!file) continue;
                    const row = el('div'); row.className = 'download-task';
                    row.append(el('span', (file.original_name || 'Audio ' + file.id) + ' · ' + labels[t.state] + (t.state === 'downloading' && t.progress != null ? ' ' + t.progress + ' %' : '') + (t.error ? ' · ' + t.error : '')));
                    if (['queued', 'checking', 'downloading', 'saving'].includes(t.state)) row.append(button('Zrušit', () => D.cancel(t.key)));
                    if (['failed', 'cancelled', 'interrupted'].includes(t.state)) row.append(button('Opakovat', () => { const current = permittedFiles().get(t.key); if (current) void D.enqueue(current); }));
                    queue.append(row);
                }
                if (!queue.childElementCount) queue.append(el('p', 'Fronta je prázdná.'));
                const fingerprint = tasks.filter(t => ['complete', 'failed', 'cancelled'].includes(t.state)).map(t => t.key + t.state).join('|');
                if (fingerprint !== lastInventory) { lastInventory = fingerprint; void showEstimate(); }
            }
            filter.onchange = () => { selected.clear(); showChoices(); };
            D.subscribe(showQueue);
            return { refresh:showChoices, open(resetStored = true) {
                if (resetStored) only.setAttribute('aria-checked', 'true');
                filter.replaceChildren(new Option('Všechny zkoušky a skladby', ''));
                (getCatalog()?.collections || []).forEach(c => filter.add(new Option(c.title, String(c.id))));
                selected.clear(); showChoices();
                queuePanel.open = D.snapshot().some(t => !['complete','cancelled'].includes(t.state));
            } };
        }
    };
})(window);
