/* View-independent timestamp state. The server remains authoritative. */
(function (root) {
    'use strict';
    const lists = new Map(), pending = new Map(), listeners = new Set();
    let selection = null;
    const selections = new Map();
    function accept(value, confirmedWrite = null) {
        const id = Number(value.recording_id), old = lists.get(id);
        if (old && Number(old.timestamps_revision) > Number(value.timestamps_revision)) return old;
        if (old === value) return old;
        lists.set(id, value);
        const oldSelection = selections.get(id);
        if (oldSelection && !root.Vz2TimestampModel.items(value).some(i => i.id === oldSelection.item_id)) {
            selections.delete(id);
            if (selection === oldSelection) select(null);
        }
        listeners.forEach(fn => fn(value, confirmedWrite));
        root.document.dispatchEvent(new CustomEvent('vz2:timestamps-updated', { detail: value }));
        return value;
    }
    const writes = new Map();
    async function request(id, fields) {
        if (!fields) return send(id);
        id = Number(id);
        const requests = writes.get(id) || new Set();
        writes.set(id, requests);
        const result = send(id, fields);
        requests.add(result);
        root.document.dispatchEvent(new CustomEvent('vz2:timestamp-saving'));
        try { return await result; }
        finally {
            requests.delete(result);
            if (!requests.size) writes.delete(id);
            root.document.dispatchEvent(new CustomEvent('vz2:timestamp-saving'));
        }
    }
    async function send(id, fields) {
        const r = await fetch('php/ajax/vz2_timestamps.php' + (fields ? '' : '?recording_id=' + encodeURIComponent(id)), {
            method: fields ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
            headers: fields ? { 'Content-Type': 'application/json', 'X-CSRF-Token': root.VZ2.csrf } : {},
            body: fields ? JSON.stringify({ ...fields, recording_id: Number(id) }) : undefined
        });
        if (r.status === 401) root.document.dispatchEvent(new Event('vz2:session-revoked'));
        let value;
        try { value = await r.json(); } catch (_) { throw Error('Odpověď nelze načíst. Ověřte připojení a přihlášení.'); }
        if (!r.ok || !value.ok) { const e = Error(value.error || 'Značky nelze načíst.'); e.status = r.status; e.reason = value.reason; throw e; }
        const result = accept(value, fields);
        if (fields) root.document.dispatchEvent(new CustomEvent('vz2:timestamps-saved', { detail:result }));
        return result;
    }
    function load(id) {
        id = Number(id);
        if (!pending.has(id)) pending.set(id, request(id).finally(() => pending.delete(id)));
        return pending.get(id);
    }
    function select(value) {
        selection = value ? { recording_id: Number(value.recording_id), item_id: String(value.item_id) } : null;
        if (selection) selections.set(selection.recording_id, selection);
        root.document.dispatchEvent(new CustomEvent('vz2:timestamp-selected', { detail: selection }));
    }
    // Serialize taps per physical recording. Only retry a confirmed revision conflict.
    const chains = new Map();
    function enqueue(id, action) {
        id = Number(id);
        const run = async () => {
            try { return await action(lists.get(id) || await load(id)); }
            catch (e) {
                if (e.status !== 409) throw e;
                return action(await load(id));
            }
        };
        const job = (chains.get(id) || Promise.resolve()).then(run, run);
        chains.set(id, job);
        return job.finally(() => {
            if (chains.get(id) !== job) return;
            chains.delete(id);
            root.document.dispatchEvent(new CustomEvent('vz2:timestamp-saving'));
        });
    }
    const api = root.Vz2TimestampStore = {
        settle: id => Promise.all([...(writes.get(Number(id)) || []), ...(chains.has(Number(id)) ? [chains.get(Number(id))] : [])]),
        saving: id => id == null ? writes.size + chains.size > 0 : writes.has(Number(id)) || chains.has(Number(id)),
        peek: id => lists.get(Number(id)), load, reload: load, accept,
        save: (id, fields) => request(id, fields),
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        select, selection: id => id == null ? selection : selections.get(Number(id)),
        items: id => lists.has(Number(id)) ? root.Vz2TimestampModel.items(lists.get(Number(id))) : [],
        remove(id, item, revision, removeHistoryLinks = false) {
            return request(id, { action: ['take', 'passage'].includes(item.kind) ? 'delete_interval' : 'delete',
                id: item.timestamp_id, revision: item.source.revision, timestamps_revision: revision,
                ...(removeHistoryLinks ? { remove_history_links: true } : {}) });
        },
        async removeWithHistory(id, item, revision) {
            try { return await api.remove(id, item, revision); }
            catch (error) {
                if (error.reason !== 'timestamp_history_linked') throw error;
                if (!root.confirm('Časové značky jsou propojené se skladbou v matici. Odebrat tuto vazbu a smazat značky začátku a konce? Nahrávka se nesmaže. Případný výstřižek zůstane v matici samostatně.')) return null;
                return api.remove(id, item, revision, true);
            }
        },
        addQuickNote(id, symbol, timeMs) {
            return enqueue(id, list => {
                if (!['👍', '👎'].includes(symbol)) throw Error('Neplatné hodnocení.');
                if (!list.can_create) throw Error('K této nahrávce nelze přidat poznámku.');
                return api.saveNote(id, { timestamps_revision:list.timestamps_revision, time_ms:Math.max(0, Math.round(timeMs)), body:symbol });
            });
        },
        removeRating(id, row) {
            return enqueue(id, list => {
                if (!row.can_delete) throw Error('Hodnocení nelze smazat.');
                return api.remove(id, {timestamp_id:row.id, source:row}, list.timestamps_revision);
            });
        },
        saveInterval(id, fields) { return request(id, { ...fields, action: 'save_interval' }); },
        saveNote(id, fields) { return request(id, { ...fields, kind: 'note', action: fields.id ? 'update' : 'create' }); }
    };
})(window);
