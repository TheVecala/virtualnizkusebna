(function (root) {
    'use strict';
    const model = root.Vz2PlaysModel;
    const context = 'segments';
    const revoked = new Set(), revokedFiles = new Set();
    let sessionRefused = false;
    const fileVersion = file => file ? [file.id, file.sha256, file.byte_size, file.url].join(':') : '';
    function session(data, status) {
        if (status === 401 || data && data.userId !== root.VZ2.userId) {
            sessionRefused = true;
            document.dispatchEvent(new Event('vz2:session-revoked'));
        }
        if (sessionRefused) throw Error('Přihlášení vypršelo. Obnovte stránku.');
    }
    async function read(id, signal) {
        const response = await fetch('php/ajax/vz2_plays.php?' + new URLSearchParams({ context, id }), { signal });
        if (!response.ok) {
            session(null, response.status);
            const message = {
                401:'Přihlášení vypršelo. Obnovte stránku a přihlaste se.',
                403:'K nahrávce nemáte přístup.',
                404:'Nahrávka už není dostupná. Obnovte seznam.'
            }[response.status];
            throw Object.assign(Error(message || 'Dostupnost nahrávky nelze ověřit. Zkuste to znovu.'),
                { refused:!!message });
        }
        const data = await response.json();
        if (data.version !== 1 || data.context !== context || data.item?.id !== id) throw Error('Server nevrátil platný zdroj.');
        session(data);
        return data;
    }

    const key = payload => payload.id + ':' + fileVersion(payload.file);
    const isRevoked = payload => sessionRefused || revoked.has(key(payload)) || revokedFiles.has(fileVersion(payload.file));
    function recordRefusal(payload, data) {
        revoked.add(key(payload));
        const source = data.item.sources[payload.rule.source];
        if (source && (fileVersion(data.files[source.file_id]) !== fileVersion(payload.file)
            || !source.available && source.state !== 'out_of_range')) revokedFiles.add(fileVersion(payload.file));
    }
    function recordApproval(payload) {
        root.Vz2Downloads.allow(payload.file);
        revoked.delete(key(payload));
        revokedFiles.delete(fileVersion(payload.file));
    }
    async function canUseLocal(payload, signal, error) {
        return !signal.aborted && error instanceof TypeError && !isRevoked(payload)
            && !!await root.Vz2Downloads.local(payload.file).catch(() => null);
    }

    async function resolve(payload, signal, reuseOffline) {
        let data;
        try { data = await read(payload.id, signal); }
        catch (error) {
            if (error.refused) revoked.add(key(payload));
            if (reuseOffline && await canUseLocal(payload, signal, error)) return payload;
            throw error;
        }
        const choice = model.main(data, data.item, context);
        if (!choice?.file?.url || key(choice) !== key(payload)) recordRefusal(payload, data);
        if (!choice?.file?.url) throw Error('Audio už není dostupné. Obnovte seznam.');
        recordApproval(choice);
        return choice;
    }

    async function validate(payload, signal) {
        let data;
        try { data = await read(payload.id, signal); }
        catch (error) {
            if (error.refused) revoked.add(key(payload));
            if (await canUseLocal(payload, signal, error)) return;
            throw error;
        }
        const action = model.action(data, data.item, payload.name);
        if (action?.rule.source !== payload.rule.source || !action.source?.available || key(action) !== key(payload)) {
            recordRefusal(payload, data);
            throw Error('Zdroj audia se změnil nebo už není dostupný. Vyberte nahrávku znovu.');
        }
        recordApproval(payload);
    }

    async function checkPhysical(file, recordingId, signal) {
        let response;
        try { response = await fetch('php/ajax/vz2.php?action=catalog', {signal, cache:'no-store'}); }
        catch (e) {
            if (!signal.aborted && !sessionRefused && e instanceof TypeError && await root.Vz2Downloads.local(file)) return;
            throw e;
        }
        session(null, response.status);
        if (!response.ok && ![403,404].includes(response.status)) throw Error('Nelze ověřit dostupnost audia.');
        const data = response.ok ? await response.json() : null;
        session(data);
        signal.throwIfAborted();
        const row = data?.recordings.find(r => String(r.id) === String(recordingId) && r.lifecycle === 'active');
        if (!row?.files.some(f => f.url && fileVersion(f) === fileVersion(file))) {
            document.dispatchEvent(new CustomEvent('vz2:audio-denied', {detail:file}));
            throw Error('Nahrávka již není dostupná.');
        }
        root.Vz2Downloads.allow(file);
    }

    function mount(host, open, onAddGroup) {
        const picker = root.Vz2PlaysList.create(host, { context, initialView:'rehearsal', onAction:open, onAddGroup,
            onData(data) {
                session(data);
                for (const f of Object.values(data.files)) if (f.url && f.state === 'available') root.Vz2Downloads.allow(f);
            }
        });
        let timer;
        return {
            reload() { clearTimeout(timer); return picker.reload(); },
            changed() {
                clearTimeout(timer);
                timer = setTimeout(() => { void picker.reload(); }, 120);
            },
            destroy() { clearTimeout(timer); picker.destroy(); }
        };
    }

    root.Vz2SegmentsSource = { mount, checkPhysical, session, resolve, validate, fileVersion, isRevoked };
})(window);
