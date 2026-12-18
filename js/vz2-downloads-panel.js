(function (root) {
    'use strict';
    const D = root.Vz2Downloads;
    const el = (tag, text) => { const n = document.createElement(tag); if (text != null) n.textContent = text; return n; };
    const size = n => (n / 1048576).toLocaleString('cs', { maximumFractionDigits: 1 }) + ' MB';
    root.Vz2DownloadsPanel = {
        mount(host, getCatalog) {
            const status = el('p'), filter = el('select'), choices = el('div'), estimate = el('p'), queue = el('div'), stored = el('div'), usage = el('p');
            const report = (text, level = 'error') => root.Vz2Notices.show(status, text, level, host);
            const button = (label, fn) => {
                const b = el('button', label);
                b.type = 'button';
                b.onclick = () => Promise.resolve().then(fn).catch(e => report(e.message));
                return b;
            };
            const selected = new Set(), watches = []; let revision = 0, renderSerial = 0, lastInventory = '';
            host.replaceChildren(); host.classList.add('download-manager'); status.setAttribute('role', 'status');
            filter.setAttribute('aria-label', 'Zkouška nebo skladba ke stažení');
            const add = button('Zařadit vybrané do fronty', async () => {
                const catalog = getCatalog(), serial = revision;
                const plan = await D.plan((catalog?.recordings || []).filter(r => r.lifecycle === 'active' && selected.has(String(r.id))));
                if (serial !== revision || catalog !== getCatalog()) return;
                if (!plan.missing.length) { report('Vybrané soubory už jsou v zařízení.', 'success'); return; }
                if (!confirm('Stáhnout ' + plan.missing.length + ' souborů · ' + size(plan.missingBytes) + (plan.unknown ? ' + soubory s neznámou velikostí' : '') + '?')) return;
                plan.missing.forEach(f => { void D.enqueue(f); });
                report('Zařazeno do fronty. Zavření přehrávače stahování nezruší. Při opuštění stránky se přeruší.', 'success');
            });
            const all = button('Vybrat zobrazené', () => { records().forEach(r => selected.add(String(r.id))); showChoices(); });
            const none = button('Zrušit výběr', () => { selected.clear(); showChoices(); });
            const section = (title, ...items) => { const block = el('section'); block.className = 'download-section'; block.append(el('h3', title), ...items); return block; };
            const selection = section('Podržet v zařízení', filter, all, none, choices, estimate, add, status);
            selection.classList.add('download-selection'); choices.className = 'download-choices';
            const storedSection = section('Soubory v zařízení', usage, stored);
            const clearFooter = host.closest('#offline-files')?.querySelector('.offline-footer');
            if (clearFooter) storedSection.append(clearFooter);
            host.append(storedSection, selection, section('Fronta stahování', queue));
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
            function records() { return (getCatalog()?.recordings || []).filter(r => r.lifecycle === 'active' && (!filter.value || String(r.collection_id) === filter.value) && r.files?.some(f => f.url)); }
            async function showEstimate() {
                const serial = ++revision;
                try {
                    const plan = await D.plan((getCatalog()?.recordings || []).filter(r => selected.has(String(r.id))));
                    if (serial !== revision) return;
                    estimate.textContent = plan.total + ' souborů · ' + plan.stored + ' v zařízení · ke stažení ' + size(plan.missingBytes) + (plan.unknown ? ' + neznámá velikost' : '');
                    add.disabled = !plan.missing.length;
                } catch (e) { report(e.message); }
            }
            function showChoices() {
                watches.splice(0).forEach(release => release());
                choices.replaceChildren();
                for (const r of records()) {
                    const label = el('label'), box = el('input'); box.type = 'checkbox'; box.checked = selected.has(String(r.id));
                    box.onchange = () => { if (box.checked) selected.add(String(r.id)); else selected.delete(String(r.id)); void showEstimate(); };
                    const files = (r.files || []).filter(f => f.url);
                    const name = el('span', (files.map(f => f.display_name || f.original_name || f.title).filter(Boolean).join(', ') || 'Nahrávka ' + r.id) + ' · ' + files.length + ' souborů');
                    watches.push(D.markLocal(name, files));
                    label.append(box, name);
                    choices.append(label);
                }
                void showEstimate();
            }
            function showQueue() {
                queue.replaceChildren();
                const labels = { queued: 'Čeká', checking: 'Ověřuji místní kopii', downloading: 'Stahuji', saving: 'Ukládám', complete: 'Uloženo', failed: 'Chyba', cancelled: 'Zrušeno', interrupted: 'Přerušeno' };
                const files = permittedFiles();
                for (const t of D.snapshot()) {
                    const file = files.get(t.key);
                    if (!file) continue;
                    const row = el('div'); row.className = 'download-task';
                    row.append(el('span', (file.original_name || 'Audio ' + file.id) + ' · ' + labels[t.state] + (t.state === 'downloading' && t.progress != null ? ' ' + t.progress + ' %' : '') + (t.error ? ' · ' + t.error : '')));
                    if (['queued', 'checking', 'downloading', 'saving'].includes(t.state)) row.append(button('Zrušit', () => D.cancel(t.key)));
                    if (['failed', 'cancelled', 'interrupted'].includes(t.state)) row.append(button('Opakovat', () => { const current = permittedFiles().get(t.key); if (current) void D.enqueue(current); }));
                    queue.append(row);
                }
                if (!queue.childElementCount) queue.append(el('p', 'Fronta je prázdná.'));
                const fingerprint = D.snapshot().filter(t => ['complete', 'failed', 'cancelled'].includes(t.state)).map(t => t.key + t.state).join('|');
                if (fingerprint !== lastInventory) { lastInventory = fingerprint; void showStored(); void showEstimate(); }
            }
            async function showStored() {
                const serial = ++renderSerial;
                try {
                    stored.replaceChildren();
                    usage.textContent = '';
                    const inventory = await D.inventory(permittedFiles());
                    if (serial !== renderSerial) return;
                    const files = permittedFiles();
                    const rows = inventory.filter(r => matches(files.get(r.key), r.size));
                    usage.textContent = rows.length + ' souborů · audio ' + size(rows.reduce((n, r) => n + r.size, 0));
                    for (const r of rows) {
                        const row = el('div'); row.className = 'download-task';
                        row.append(el('span', r.name + ' · ' + size(r.size)), button('Odebrat místní kopii', async () => {
                            if (!confirm('Odebrat pouze místní kopii „' + r.name + '“?')) return;
                            await D.removeKey(r.key); await showStored(); await showEstimate();
                        }), button('Uložit soubor do počítače', async () => {
                            const blob = matches(permittedFiles().get(r.key), r.size) && await D.storedBlob(r.key);
                            if (!(blob instanceof Blob) || !matches(permittedFiles().get(r.key), blob.size)) throw Error('Místní kopie již není dostupná.');
                            const url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
                        }));
                        stored.append(row);
                    }
                } catch (e) { report('Místní úložiště nelze načíst: ' + e.message); }
            }
            filter.onchange = () => { selected.clear(); showChoices(); };
            D.subscribe(showQueue);
            function refresh() {
                showChoices(); showQueue(); void showStored();
            }
            return { refresh, open() {
                filter.replaceChildren(new Option('Všechny zkoušky a skladby', ''));
                (getCatalog()?.collections || []).forEach(c => filter.add(new Option(c.title, String(c.id))));
                selected.clear(); refresh();
            } };
        }
    };
})(window);
