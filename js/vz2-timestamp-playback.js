/* A transport adapter supplies canPlay/currentTimeMs/playRange/pause. */
(function (root) {
    'use strict';
    let active = null, pendingOwner = null, serial = 0;
    const notify = () => document.dispatchEvent(new Event('vz2:timestamp-playback'));
    function bounds(adapter, item) {
        const duration = adapter.durationMs?.();
        if (duration != null && item.start_ms >= duration) throw Error('Značka je mimo délku nahrávky.');
        return item.end_ms === null ? null : duration == null ? item.end_ms : Math.min(item.end_ms, duration);
    }
    const api = root.Vz2TimestampPlayback = {
        state: () => active,
        clear(owner) {
            if (owner) owner.loop = null;
            if (owner && (active?.owner === owner || pendingOwner === owner)) api.stop();
            else notify();
        },
        // Detach a live edit from its stored timestamp. Keep the existing transport,
        // playback ticket and EOF callback (which closes over the state object).
        adjustLoop(owner, range) {
            if (!owner?.loop || owner.dead) return;
            const item = { recording_id:owner.loop.recording_id, sharedRange:true,
                start_ms:range.start, end_ms:range.end };
            owner.loop = item;
            if (active?.owner === owner && active.repeat) active.item = item;
            const at = owner.adapter.currentTimeMs();
            if (owner.adapter.isPlaying() && (at < range.start || at >= range.end)) owner.adapter.seek(range.start);
            notify();
        },
        resume(owner) {
            const item = owner?.loop;
            if (!item || owner.dead) return false;
            const adapter = owner.adapter, at = adapter.currentTimeMs();
            void api.play(adapter, item, { owner, repeat:true, onError:owner.error,
                position: at >= item.start_ms && at < item.end_ms ? at : item.start_ms }).catch(e => owner.error(e.message));
            return true;
        },
        stop() { serial++; active = null; pendingOwner = null; notify(); },
        async play(adapter, item, { repeat = false, owner = null, onError = () => {}, ticket = null, position = item.start_ms } = {}) {
            if (repeat && item.end_ms === null) throw Error('Nejprve doplňte konec úseku.');
            api.stop(); const token = serial;
            if (!adapter.privateSelection && !item.sharedRange) root.Vz2TimestampStore.select({ recording_id: item.recording_id, item_id: item.id });
            const end = bounds(adapter, item);
            const originalLoop = owner?.loop;
            pendingOwner = owner;
            try {
                const start = adapter.playRange(position, end, ticket);
                ticket = ticket || root.Vz2Playback?.current();
                await start;
            } finally {
                if (token === serial) pendingOwner = null;
            }
            if (ticket && !ticket.current()) return;
            if (token !== serial || owner?.dead) return;
            // A correction may arrive while resuming a paused loop.
            if (repeat && originalLoop === item && owner?.loop?.sharedRange) item = owner.loop;
            if (owner?.editorHost) owner.loop = repeat ? item : null;
            const state = active = { adapter, item, owner, repeat, onError, ticket };
            // EOF can arrive before the next range timer tick.
            if (ticket) root.Vz2Playback.continueAtEnd(ticket, () => {
                if (active !== state || !state.repeat) return false;
                void repeatRange(state);
                return true;
            });
            notify();
        }
    };
    root.Vz2TimestampStore.subscribe(list => {
        if (!active || active.item.sharedRange || Number(list.recording_id) !== Number(active.item.recording_id)) return;
        const next = root.Vz2TimestampModel.items(list).find(i => i.id === active.item.id);
        if (!next || active.repeat && next.end_ms === null) api.stop();
        else active.item = next;
    });
    async function repeatRange(state) {
        if (state.busy || state.ticket && !state.ticket.current()) return;
        state.busy = true;
        try { await state.adapter.playRange(state.item.start_ms, bounds(state.adapter, state.item), state.ticket); }
        catch (e) {
            if (active === state && (!state.ticket || state.ticket.current())) {
                state.adapter.pause?.();
                api.stop();
                state.onError(e.message);
            }
        } finally { state.busy = false; }
    }
    setInterval(async () => {
        const state = active;
        if (state?.ticket && !state.ticket.current()) { api.stop(); return; }
        if (!state || state.busy || state.adapter.isLoading?.()) return;
        if (!state.adapter.canPlay()) { api.stop(); return; }
        let end;
        try { end = bounds(state.adapter, state.item); }
        catch (e) { api.stop(); state.onError(e.message); return; }
        if (end === null || state.adapter.currentTimeMs() < end) return;
        if (!state.repeat) { state.adapter.pause?.(); api.stop(); return; }
        await repeatRange(state);
    }, 25);
})(window);
